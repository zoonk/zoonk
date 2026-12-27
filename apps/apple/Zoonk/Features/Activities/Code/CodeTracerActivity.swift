import SwiftUI

extension ActivityRenderer {
  static let codeTracer = ActivityRenderer(
    template: "codeTracer", continuesAfterCheck: true,
    expected: { .assignment($0.expectedPairs) },
    canvas: { context, fields in
      CodeTracerCanvas(context: context, fields: fields)
    }
  )
}

/// A program run one line at a time. Each press runs the next line and shows what it changed; where
/// the lesson asks what a line will do, the learner says it and then sees it happen.
private struct CodeTracerCanvas: View {
  let context: ActivityCanvasContext
  let fields: CodeTracerFields

  @ActivityState private var step: Int
  @ActivityState private var predictions: [String: String]
  @State private var missed: String?
  @State private var misses = 0

  init(context: ActivityCanvasContext, fields: CodeTracerFields) {
    self.context = context
    self.fields = fields
    // A checked trace opened again shows how it ended.
    _step = ActivityState(
      wrappedValue: context.phase.isChecked ? fields.trace.count - 1 : fields.firstStep, "step")
    _predictions = ActivityState(wrappedValue: context.answer?.pairs ?? [:], "predictions")
  }

  private var isAtEnd: Bool { step >= fields.trace.count - 1 }

  /// The pause the next line waits at.
  private var asked: Int? {
    context.phase == .answering ? fields.blockingPause(after: step, predictions: predictions) : nil
  }

  /// A question is about the line that comes next, so that's the one lit.
  private var line: Int? {
    let shown = asked.map { fields.pauses[$0].step } ?? step
    return fields.trace.indices.contains(shown) ? fields.trace[shown].line : nil
  }

  var body: some View {
    let asked = asked

    VStack(alignment: .leading, spacing: 12) {
      VStack(alignment: .leading, spacing: 0) {
        CodeListing(code: fields.code, language: fields.language, current: line)
          .padding(.horizontal, 14)
          .padding(.vertical, 12)
        Divider()
        variables
          .padding(12)
      }
      .activityBox()

      if !fields.inputLines.isEmpty {
        ProgramInputLines(lines: fields.inputLines, readNow: fields.inputRead(at: step))
      }

      if let asked {
        prediction(index: asked)
      }

      if context.phase == .explore {
        Button {
          goTo(isAtEnd ? fields.firstStep : step + 1)
        } label: {
          if isAtEnd {
            Text("Start over", tableName: "ActivitiesCode")
          } else {
            Text(Self.nextLine)
          }
        }
        .buttonStyle(.outline)
        .buttonSizing(.flexible)
        .controlSize(.large)
      }
    }
    .practiceProgress(predictions.count, failed: misses > 0)
    .toolAction(
      context.phase == .answering && asked == nil && !isAtEnd
        ? .init(title: Self.nextLine, plays: true) : nil
    ) { runNext(predictions) }
    .toolSaid(said)
  }

  private var said: ToolInBar.Said? {
    guard asked != nil, missed != nil else { return nil }
    var said = ToolInBar.Said(text: context.lastHint)
    said.attempt = misses
    return said
  }

  private static let nextLine = LocalizedStringResource(
    "Next line", table: "ActivitiesCode",
    comment: "Runs the next line of a program the learner follows one line at a time.")

  /// What the program holds in memory, under its lines: a value the last line changed is lit.
  private var variables: some View {
    FlowLayout(spacing: 6, alignment: .top) {
      ForEach(fields.watch, id: \.self) { name in
        let value = fields.value(of: name, at: step)
        let previous = step < 1 ? nil : fields.value(of: name, at: step - 1)
        let shape = RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
        let changed = previous != nil && value != previous

        VStack(alignment: .leading, spacing: 0) {
          Text(verbatim: name)
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
          Text(verbatim: value ?? "\u{200B}")
            .typeStyle(.section.monospaced())
            .accessibilityLabel(
              value.map { Text(verbatim: $0) } ?? Text("not set", tableName: "ActivitiesCode"))
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .frame(minWidth: 80, alignment: .leading)
        .background(changed ? Color.vizHighlightSoft : .clear, in: shape)
        .overlay {
          shape.strokeBorder(
            changed ? Color.vizHighlight : Color(.border),
            style: StrokeStyle(lineWidth: 1, dash: value == nil ? [4, 3] : []))
        }
        .accessibilityElement(children: .combine)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text("Variables", tableName: "ActivitiesCode"))
  }

  /// What a line will do, asked before it runs: the right value runs it, and another says so.
  private func prediction(index: Int) -> some View {
    let pause = fields.pauses[index]
    let columns =
      pause.options.contains { $0.text.count > 8 } ? 1 : pause.options.count == 3 ? 3 : 2

    return VStack(alignment: .leading, spacing: 8) {
      LessonRichText(pause.question)
        .activityCheckQuestion()

      LazyVGrid(
        columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: columns), spacing: 8
      ) {
        ForEach(Array(pause.options.enumerated()), id: \.element.id) { position, option in
          let mark: ActivityTileMark = missed == option.id ? .wrong : .plain

          Button {
            predict(option.id, at: index)
          } label: {
            Text(verbatim: option.text)
              .typeStyle(.code)
          }
          .buttonStyle(ActivityTileStyle(mark: mark, isCompact: columns > 1, isGridChoice: true))
          .modifier(PickKey(index: position))
          .accessibilityValue(mark.verdict ?? Text(verbatim: ""))
        }
      }
    }
  }

  private func predict(_ optionId: String, at index: Int) {
    guard optionId == fields.rightOption(fields.pauses[index])?.id else {
      missed = optionId
      misses += 1
      return
    }

    missed = nil
    var next = predictions
    next[String(index)] = optionId
    predictions = next

    if fields.blockingPause(after: step, predictions: next) == nil { runNext(next) }
  }

  /// Runs the next line. The program goes to its end, so its last values are seen before
  /// anything’s judged.
  private func runNext(_ made: [String: String]) {
    let next = step + 1
    goTo(next)
    if next >= fields.trace.count - 1, fields.pauses.indices.allSatisfy({ made[String($0)] != nil })
    {
      context.complete(.assignment(made))
    }
  }

  private func goTo(_ next: Int) {
    step = next
    let ran =
      fields.trace.indices.contains(next)
      ? String(
        localized: "Line \(fields.trace[next].line) ran.", table: "ActivitiesCode",
        locale: .appLanguage, comment: "VoiceOver: the line of a program that just ran")
      : String(localized: "Before the first line", table: "ActivitiesCode")
    let values = fields.watch.compactMap { name in
      fields.value(of: name, at: next).map {
        String(
          localized: "\(name) is \($0)", table: "ActivitiesCode",
          comment: "VoiceOver: a variable of a program and its value now")
      }
    }
    announcePolitely([ran, values.joined(separator: ", ")].joined(separator: " "))
  }
}
