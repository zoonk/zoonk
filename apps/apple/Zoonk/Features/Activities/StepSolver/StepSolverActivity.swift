import SwiftUI

extension ActivityRenderer {
  static let stepSolver = ActivityRenderer(
    template: "stepSolver", badge: .always(.stepByStep), firstTry: true,
    count: { content, answer in
      guard let fields = try? content.fields(as: StepSolverFields.self),
        let picks = answer.pairs, fields.steps.allSatisfy({ picks[$0.id] != nil })
      else { return nil }
      let right = fields.steps.count { picks[$0.id] == $0.correct?.id }
      let total = fields.steps.count
      return total > 1 && right < total ? (right, total) : nil
    },
    numeric: { value, work in StepSolver.numeric(value, picks: work.value("picks")) },
    expected: { $0.expected },
    canvas: { (context: ActivityCanvasContext, fields: StepSolverFields) in
      if context.preview {
        LessonRichText(fields.problem)
      } else {
        StepSolverCanvas(fields: fields, context: context)
      }
    })
}

struct StepSolverFields: Decodable, Hashable, Sendable {
  struct Choice: Decodable, Hashable, Sendable, Identifiable {
    let id: String
    let isCorrect: Bool
    let reason: String
    let text: String
  }

  struct Step: Decodable, Hashable, Sendable, Identifiable {
    let choices: [Choice]
    let id: String
    let math: String
    let prompt: String
    let unit: String?
    /// What the step's expression gives; the validator checks it before publishing.
    let value: Double

    var correct: Choice? {
      choices.first(where: \.isCorrect)
    }
  }

  let problem: String
  let steps: [Step]

  var expected: ActivityExpectedAnswer {
    .assignment(
      Dictionary(
        steps.map { ($0.id, $0.correct?.id ?? "") }, uniquingKeysWith: { first, _ in first }))
  }
}

/// Mirrors main's `step-solver-progress`: the first pick per step counts.
enum StepSolver {
  typealias Picks = [String: [String]]

  static func currentIndex(_ steps: [StepSolverFields.Step], picks: Picks) -> Int {
    steps.firstIndex { step in
      guard let correct = step.correct?.id else { return true }
      return !(picks[step.id] ?? []).contains(correct)
    } ?? steps.count
  }

  /// The answer once every step is solved: each step's first pick, so finding the right move after
  /// a wrong one still teaches but doesn't count as knowing it.
  static func firstPicks(_ steps: [StepSolverFields.Step], picks: Picks) -> [String: String]? {
    guard currentIndex(steps, picks: picks) == steps.count else {
      return nil
    }

    return Dictionary(
      steps.map { ($0.id, picks[$0.id]?.first ?? "") }, uniquingKeysWith: { first, _ in first })
  }

  /// A saved answer keeps only each step's first pick. A wrong one was followed by the right one,
  /// since there's no answer until every step is solved.
  static func picks(_ steps: [StepSolverFields.Step], answer: ActivityAnswer?) -> Picks {
    if answer?.kind == "numeric" {
      return (try? answer?.value["operations"]?.decode(as: Picks.self)) ?? [:]
    }
    let pairs = answer?.pairs ?? [:]

    return steps.reduce(into: Picks()) { picks, step in
      guard let first = pairs[step.id] else {
        return
      }

      picks = adding(picks, stepId: step.id, choiceId: first)

      if let correct = step.correct?.id {
        picks = adding(picks, stepId: step.id, choiceId: correct)
      }
    }
  }

  static func numeric(_ value: Double, picks: Picks?) -> ActivityAnswer {
    guard let picks, !picks.isEmpty else { return .numeric(value) }
    return ActivityAnswer(
      value: .object([
        "kind": .string("numeric"), "value": .number(value),
        "operations": .object(picks.mapValues { .array($0.map(JSONValue.string)) }),
      ]))
  }

  static func adding(_ picks: Picks, stepId: String, choiceId: String) -> Picks {
    var next = picks

    if !(next[stepId] ?? []).contains(choiceId) {
      next[stepId, default: []].append(choiceId)
    }

    return next
  }
}

private struct StepSolverCanvas: View {
  let fields: StepSolverFields
  let context: ActivityCanvasContext

  @ActivityState private var picks: StepSolver.Picks

  @Environment(\.locale) private var locale

  init(fields: StepSolverFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context
    _picks = ActivityState(
      wrappedValue: StepSolver.picks(fields.steps, answer: context.answer), "picks")
  }

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  private var target: String? {
    guard case .numeric(_, _, _, _, _, _, let output) = context.check else { return nil }
    return output ?? fields.steps.last?.id
  }

  var body: some View {
    let current = StepSolver.currentIndex(fields.steps, picks: picks)
    let maxValue = fields.steps.map { abs($0.value) }.max() ?? 0

    VStack(alignment: .leading, spacing: 16) {
      LessonRichText(fields.problem)
        .typeWeight(.medium)
        .practiceProgress(
          current,
          failed: current < fields.steps.count && !(picks[fields.steps[current].id] ?? []).isEmpty)

      ForEach(Array(fields.steps.enumerated()), id: \.element.id) { index, step in
        stepView(step, index: index, current: current, maxValue: maxValue)
      }
    }
  }

  @ViewBuilder
  private func stepView(_ step: StepSolverFields.Step, index: Int, current: Int, maxValue: Double)
    -> some View
  {
    let stepPicks = picks[step.id] ?? []
    let isDone = index < current
    let isCurrent = index == current
    let isFirstPickWrong = stepPicks.first.map { $0 != step.correct?.id } ?? false
    let lastWrong = step.choices.first { $0.id == stepPicks.last && !$0.isCorrect }

    HStack(alignment: .firstTextBaseline, spacing: 12) {
      StepSolverMarker(
        number: index + 1, isDone: isDone, isCurrent: isCurrent)

      VStack(alignment: .leading, spacing: 10) {
        LessonRichText(step.prompt)
          .typeStyle(isDone || isCurrent ? .body.weight(.semibold) : .body)
          .foregroundStyle(isDone || isCurrent ? Color(.foreground) : .mutedForeground)

        if isCurrent, !isChecked {
          VStack(spacing: 8) {
            ForEach(Array(step.choices.enumerated()), id: \.element.id) { choiceIndex, choice in
              let isPicked = stepPicks.contains(choice.id)

              Button {
                pick(choice.id, on: step)
              } label: {
                LessonRichText(choice.text)
              }
              .buttonStyle(ActivityTileStyle(mark: isPicked ? .wrong : .plain))
              .disabled(isPicked)
              .modifier(PickKey(index: choiceIndex))
            }
          }

        }
        if isCurrent, let lastWrong {
          FeedbackLine.notQuite(lastWrong.reason).typeStyle(.body)
        }

        if isDone, let correct = step.correct {
          LessonRichText(correct.text).typeStyle(.note.weight(.medium))
          if isChecked || step.id != target {
            StepSolverWork(step: step, maxValue: maxValue)
          }
          FeedbackLine(
            message: LocalizedStringResource("Right: \(placeholder: .object)", table: "Activities"),
            value: LessonRichText.typeset(correct.reason), color: .successText,
            labelStyle: .body.weight(.semibold)
          )
          .typeStyle(.body)
        }

        // As soon as the step is done, so the check adds nothing under it.
        if isDone, isFirstPickWrong,
          let first = step.choices.first(where: { $0.id == stepPicks.first })
        {
          let line = RichInline(
            localized: LocalizedStringResource(
              "Your first pick: \(placeholder: .object)", table: "Activities", locale: locale,
              comment:
                "Under a solved step: the move the learner first picked on it, which was wrong"),
            inserting: [LessonRichText.typeset(first.text)])

          HStack(alignment: .firstTextBaseline, spacing: 6) {
            Image(systemName: "xmark").accessibilityHidden(true)
            RichInlineText(line)
          }
          .typeStyle(.body.weight(.medium))
          .foregroundStyle(.destructiveText)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(Text(verbatim: line.said))
        }
      }
    }
  }

  private func pick(_ choiceId: String, on step: StepSolverFields.Step) {
    let next = StepSolver.adding(picks, stepId: step.id, choiceId: choiceId)
    picks = next

    if let choice = step.choices.first(where: { $0.id == choiceId }) {
      let showMath = choice.isCorrect && step.id != target
      announcePolitely(LessonRichText.spoken(showMath ? step.math : choice.reason))
    }

    if case .numeric = context.check {
      if let value = context.answer?.number {
        context.setAnswer(StepSolver.numeric(value, picks: next))
      }
      return
    }
    context.setAnswer(
      StepSolver.firstPicks(fields.steps, picks: next).map(ActivityAnswer.assignment))
  }
}

private struct StepSolverMarker: View {
  let number: Int
  let isDone: Bool
  let isCurrent: Bool

  @ScaledMetric(relativeTo: .subheadline) private var size = 30.0

  var body: some View {
    Group {
      if isDone {
        Image(systemName: "checkmark")
          .fontWeight(.bold)
          .foregroundStyle(Color(.background))
          .frame(width: size, height: size)
          .background(Color.success, in: .circle)
      } else {
        Text(number, format: .number)
          .typeStyle(.note.weight(.semibold).monospaced())
          .foregroundStyle(isCurrent ? Color(.background) : .mutedForeground)
          .frame(width: size, height: size)
          .background(isCurrent ? Color.primary : .clear, in: .circle)
          .overlay {
            if !isCurrent {
              Circle().strokeBorder(
                Color.border, style: StrokeStyle(lineWidth: 2, dash: [3, 3]))
            }
          }
      }
    }
    .accessibilityHidden(true)
  }
}

private struct StepSolverWork: View {
  let step: StepSolverFields.Step
  let maxValue: Double

  @ScaledMetric(relativeTo: .caption) private var barHeight = 10.0

  var body: some View {
    let share = maxValue == 0 ? 0.04 : max(abs(step.value) / maxValue, 0.04)

    VStack(alignment: .leading, spacing: 4) {
      ShareRow(share: 0.6 * share) {
        Capsule()
          .fill(Color.vizAccent)
          .frame(height: barHeight)

        Text(ActivityNumberFormat.format(step.value, unit: step.unit))
          .typeStyle(.body.weight(.semibold).monospaced())
      }
      .accessibilityHidden(true)

      LessonRichText(step.math)
        .typeStyle(.body.monospaced())
    }
  }
}
