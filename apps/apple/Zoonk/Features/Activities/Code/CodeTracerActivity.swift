import SwiftUI

extension ActivityRenderer {
  static let codeTracer = ActivityRenderer(
    template: "codeTracer", badge: .always(.stepThrough),
    grade: ActivityExpectedAnswer.grader(CodeTracerFields.self) { .assignment($0.expectedPairs) },
    explain: { (checked: ActivityChecked, fields: CodeTracerFields) in
      checked.isCorrect
        ? nil
        : AnyView(
          CodeTracerPredictions(
            fields: fields, predictions: checked.answer?.pairs ?? [:],
            indices: Array(fields.pauses.indices)))
    },
    canvas: { context, fields in
      CodeTracerCanvas(context: context, fields: fields)
    }
  )
}

struct CodeTracerFields: Decodable, Sendable {
  struct Value: Decodable, Sendable {
    let name: String
    let value: JSONValue
  }

  struct Step: Decodable, Sendable {
    let line: Int
    let values: [Value]
  }

  struct Option: Decodable, Sendable, Identifiable {
    let id: String
    let text: String
  }

  struct Pause: Decodable, Sendable {
    let options: [Option]
    let question: String
    let step: Int
    let variable: String
  }

  let code: String
  private let input: [String]?
  let language: String
  let pauses: [Pause]
  let trace: [Step]
  let watch: [String]

  /// The lines the program reads, one per typed line; most programs read none.
  var inputLines: [String] { input ?? [] }

  /// The input lines the step's own line reads, after the ones read before it.
  func inputRead(at step: Int) -> Range<Int> {
    guard step >= 0, trace.indices.contains(step) else {
      return 0..<0
    }

    let reads = ProgramInput.readByStep(
      code: code, language: language, lines: trace.prefix(step + 1).map(\.line))
    let count = inputLines.count
    let before = min(step > 0 ? reads[step - 1] : 0, count)
    return before..<max(before, min(reads[step], count))
  }

  /// Where stepping starts: before the first line when that line asks a question or reads input,
  /// so the learner sees it run.
  var firstStep: Int {
    pauses.contains { $0.step == 0 } || !inputRead(at: 0).isEmpty ? -1 : 0
  }

  /// Pause position to the option equal to the traced value, as core's `expected`.
  var expectedPairs: [String: String] {
    Dictionary(
      uniqueKeysWithValues: pauses.enumerated().map {
        (String($0.offset), rightOption($0.element)?.id ?? "")
      })
  }

  /// The option that reads the traced value: the trace marks the answer, not the options.
  func rightOption(_ pause: Pause) -> Option? {
    let traced = tracedText(pause)
    return pause.options.first { $0.text.trimmingCharacters(in: .whitespacesAndNewlines) == traced }
  }

  func tracedText(_ pause: Pause) -> String? {
    guard trace.indices.contains(pause.step) else {
      return nil
    }

    return trace[pause.step].values.first { $0.name == pause.variable }.map { Self.text($0.value) }
  }

  /// A watched variable at a step: a step lists only the values it shows, so a variable keeps its
  /// last known value until a step changes it.
  func value(of name: String, at step: Int) -> String? {
    guard step >= 0 else {
      return nil
    }

    return trace.prefix(step + 1).flatMap(\.values).last { $0.name == name }.map {
      Self.text($0.value)
    }
  }

  /// The pause the next step asks: the first still without a prediction, then the step's first.
  func upcomingPause(after step: Int, predictions: [String: String]) -> Int? {
    let next = pauses.indices.filter { pauses[$0].step == step + 1 }
    return next.first { predictions[String($0)] == nil } ?? next.first
  }

  /// A traced value as JavaScript's `String(value)` writes it, which is what core compares.
  static func text(_ value: JSONValue) -> String {
    switch value {
    case .string(let text): text
    case .bool(let flag): flag ? "true" : "false"
    case .number(let number):
      number.rounded() == number && abs(number) < 1e18 ? String(Int64(number)) : String(number)
    default: ""
    }
  }
}

/// The learner's predictions at each pause are the answer.
private struct CodeTracerCanvas: View {
  let context: ActivityCanvasContext
  let fields: CodeTracerFields

  @ActivityState private var step: Int
  @ActivityState private var furthest: Int
  @ActivityState private var predictions: [String: String]

  init(context: ActivityCanvasContext, fields: CodeTracerFields) {
    self.context = context
    self.fields = fields
    // A checked trace opened again shows how it ended.
    let isChecked = if case .checked = context.phase { true } else { false }
    let opening = isChecked ? fields.trace.count - 1 : fields.firstStep
    _step = ActivityState(wrappedValue: opening, "step")
    _furthest = ActivityState(wrappedValue: opening, "furthest")
    _predictions = ActivityState(wrappedValue: context.answer?.pairs ?? [:], "predictions")
  }

  private var start: Int {
    fields.firstStep
  }

  private var lastStep: Int {
    fields.trace.count - 1
  }

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  private var asksNothing: Bool {
    context.phase != .answering
  }

  /// The prediction the learner is on. A check marks it in place, so it stays.
  private var upcoming: Int? {
    guard context.phase != .explore,
      let index = fields.upcomingPause(after: step, predictions: predictions),
      furthest < fields.pauses[index].step
    else {
      return nil
    }

    return index
  }

  private var isBlocked: Bool {
    !asksNothing
      && fields.pauses.indices.contains {
        fields.pauses[$0].step == step + 1 && predictions[String($0)] == nil
      }
  }

  private var position: Text {
    step < 0
      ? Text(
        "Before the first line", tableName: "ActivitiesCode")
      : Text(
        "Step \(step + 1) of \(lastStep + 1)", tableName: "ActivitiesCode")
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      variables

      GroupBox {
        CodeListing(
          code: fields.code, language: fields.language,
          current: step >= 0 && fields.trace.indices.contains(step) ? fields.trace[step].line : nil)
      } label: {
        controls
      }

      if !fields.inputLines.isEmpty {
        ProgramInputLines(lines: fields.inputLines, readNow: fields.inputRead(at: step))
      }

      if let upcoming {
        prediction(index: upcoming)
      } else if let hint {
        ActivityCaption(hint)
          .opacity(isChecked ? 0 : 1)
          .accessibilityHidden(isChecked)
      }

      predictionLog
    }
  }

  private var variables: some View {
    FlowLayout(spacing: 4, alignment: .top) {
      variableCells
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, -8)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "Variables", tableName: "ActivitiesCode"))
  }

  private var variableCells: some View {
    ForEach(fields.watch, id: \.self) { name in
      let value = fields.value(of: name, at: step)
      let previous = step < 1 ? nil : fields.value(of: name, at: step - 1)
      let changed = previous != nil && value != previous

      VStack(alignment: .leading, spacing: 2) {
        Text(verbatim: name)
          .typeStyle(.data)
          .foregroundStyle(
            changed ? AnyShapeStyle(.vizHighlightText) : AnyShapeStyle(.mutedForeground))

        FlowLayout(spacing: 4, alignment: .firstTextBaseline) {
          if changed, let previous {
            Text(
              "\(previous) →", tableName: "ActivitiesCode",
              comment: "A variable's value before it changed"
            )
            .typeStyle(.data)
            .foregroundStyle(.vizHighlightText)
          }

          if let value {
            Text(verbatim: value)
              .typeStyle(.body.weight(.semibold).monospaced())
          } else {
            Text(
              "not set", tableName: "ActivitiesCode"
            )
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
          }
        }
      }
      .padding(.horizontal, 8)
      .padding(.vertical, 6)
      .background(
        changed ? Color.vizHighlightSoft : .clear,
        in: .rect(cornerRadius: Radius.xl)
      )
      .accessibilityElement(children: .combine)
    }
  }

  private var controls: some View {
    HStack {
      position
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)

      Spacer()

      Button {
        goTo(step - 1)
      } label: {
        Label {
          Text(
            "Step back", tableName: "ActivitiesCode")
        } icon: {
          Image(systemName: "backward.frame")
        }
      }
      .disabled(step <= start)

      Button {
        goTo(step + 1)
      } label: {
        Label {
          Text(
            "Step forward", tableName: "ActivitiesCode")
        } icon: {
          Image(systemName: "forward.frame")
        }
      }
      .disabled(step >= lastStep || isBlocked)
    }
    .labelStyle(.iconOnly)
    .buttonStyle(.outline)
  }

  /// Main's `RunHint`: before the end, only a reminder that predictions are still ahead.
  private var hint: Text? {
    if step < lastStep {
      asksNothing || fields.pauses.indices.allSatisfy({ predictions[String($0)] != nil })
        ? nil
        : Text("We'll stop for you to predict a value.", tableName: "ActivitiesCode")
    } else if context.phase == .explore {
      Text(
        "That's the whole run.", tableName: "ActivitiesCode")
    } else {
      Text(
        "That's the whole run. Check your predictions when you're ready.",
        tableName: "ActivitiesCode")
    }
  }

  private func prediction(index: Int) -> some View {
    let pause = fields.pauses[index]
    let key = String(index)
    let columns =
      pause.options.contains { $0.text.count > 8 } ? 1 : pause.options.count == 3 ? 3 : 2

    return VStack(alignment: .leading, spacing: 8) {
      LessonRichText(pause.question)
        .typeStyle(.body.weight(.medium))

      LazyVGrid(
        columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: columns), spacing: 8
      ) {
        ForEach(Array(pause.options.enumerated()), id: \.element.id) { position, option in
          let isSelected = predictions[key] == option.id
          let mark: ActivityTileMark =
            if isChecked {
              option.id == fields.rightOption(pause)?.id
                ? .right : isSelected ? .wrong : .dimmed
            } else {
              isSelected ? .selected : .plain
            }

          Button {
            predictions[key] = option.id
            let pairs = fields.pauses.indices.map(String.init)
            context.setAnswer(
              pairs.allSatisfy { predictions[$0] != nil } ? .assignment(predictions) : nil)
          } label: {
            Text(verbatim: option.text)
              .typeStyle(.code)
          }
          .buttonStyle(ActivityTileStyle(mark: mark, isCompact: columns > 1, isGridChoice: true))
          .disabled(isChecked)
          .modifier(PickKey(index: position))
          .accessibilityAddTraits(isSelected ? .isSelected : [])
          .accessibilityValue(mark.verdict ?? Text(verbatim: ""))
        }
      }

      ActivityCaption(
        predictions[key] == nil
          ? Text(
            "Predict first. Then step forward to see what happens.", tableName: "ActivitiesCode")
          : Text(
            "Step forward to see if you're right.", tableName: "ActivitiesCode")
      )
      .opacity(isChecked ? 0 : 1)
      .accessibilityHidden(isChecked)
    }
  }

  /// The predictions the run has stepped past; the rest show as the learner steps on, or in
  /// Explain after a miss.
  private var predictionLog: some View {
    CodeTracerPredictions(
      fields: fields, predictions: predictions,
      indices: fields.pauses.indices.filter { index in
        predictions[String(index)] != nil && furthest >= fields.pauses[index].step
      })
  }

  private func goTo(_ next: Int) {
    step = next
    furthest = max(furthest, next)
    let line = fields.trace.indices.contains(next) ? fields.trace[next].line : nil
    let position =
      line.map {
        String(
          localized: "Step \(next + 1) of \(lastStep + 1). Line \($0) ran.",
          table: "ActivitiesCode",
          locale: .appLanguage, comment: "VoiceOver: where a code trace is after a step")
      }
      ?? String(
        localized: "Before the first line", table: "ActivitiesCode")
    let input = fields.inputLines.count
    let read =
      input == 0
      ? nil
      : String(
        localized: "\(fields.inputRead(at: next).upperBound) of \(input) input lines read.",
        table: "ActivitiesCode", locale: .appLanguage,
        comment: "VoiceOver: how many of its input lines a traced program has read so far")
    announcePolitely([position, read].compactMap { $0 }.joined(separator: " "))
  }
}

/// Each prediction with what the run gave: under a trace as it's stepped through, and every one in
/// Explain after a miss.
private struct CodeTracerPredictions: View {
  let fields: CodeTracerFields
  let predictions: [String: String]
  let indices: [Int]

  var body: some View {
    if !indices.isEmpty {
      VStack(alignment: .leading, spacing: 8) {
        ForEach(indices, id: \.self) { index in
          let pause = fields.pauses[index]
          let guessId = predictions[String(index)]
          let guess = pause.options.first { $0.id == guessId }?.text ?? ""
          let isRight = guessId == fields.rightOption(pause)?.id

          Label {
            VStack(alignment: .leading, spacing: 2) {
              LessonRichText(pause.question)
                .foregroundStyle(.mutedForeground)

              Group {
                if isRight {
                  Text(
                    "You said \(guess), and it was.", tableName: "ActivitiesCode")
                } else {
                  Text(
                    "You said \(guess); it was \(fields.tracedText(pause) ?? "").",
                    tableName: "ActivitiesCode")
                }
              }
              .typeWeight(.medium)
            }
          } icon: {
            Image(systemName: isRight ? "checkmark" : "xmark")
              .fontWeight(.semibold)
              .foregroundStyle(isRight ? Color.success : .destructive)
          }
          .typeStyle(.body)
          .accessibilityElement(children: .combine)
        }
      }
    }
  }
}
