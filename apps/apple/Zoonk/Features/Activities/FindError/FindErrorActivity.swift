import SwiftUI

extension ActivityRenderer {
  static let findError = ActivityRenderer(
    template: "findError",
    expected: { .selection([$0.errorStepId]) },
    explain: { (checked: ActivityChecked, fields: FindErrorFields) in
      AnyView(FindErrorExplain(fields: fields, isCorrect: checked.isCorrect))
    },
    canvas: { context, fields in
      FindErrorCanvas(fields: fields, context: context)
    }
  )
}

struct FindErrorFields: Decodable, Hashable, Sendable {
  struct Step: Decodable, Hashable, Sendable, Identifiable {
    let id: String
    let text: String
  }

  /// "ai" when the worked answer is an AI assistant's reply, to check for its mistake.
  let author: String?
  let correction: String
  let errorStepId: String
  let problem: String
  let steps: [Step]
  let why: String
}

private struct FindErrorCanvas: View {
  let fields: FindErrorFields
  let context: ActivityCanvasContext

  private var pickedId: String? {
    context.answer?.ids?.first
  }

  private var isAIAnswer: Bool {
    fields.author == "ai"
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if !context.isPractice {
        LessonRichText(fields.problem)
      }

      if isAIAnswer {
        Label {
          Text("The AI assistant’s answer", tableName: "Activities")
        } icon: {
          Image(systemName: "sparkles")
        }
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
      }

      VStack(spacing: 8) {
        ForEach(Array(fields.steps.enumerated()), id: \.element.id) { index, step in
          stepButton(step, index: index)
        }
      }
      .overlay {
        if context.phase == .answering, pickedId == nil {
          GeometryReader { box in
            // Down the steps, so none stands out.
            ToolHand(through: [CGPoint(x: 0, y: 56), CGPoint(x: 0, y: 108)], isChoice: true)
              .offset(x: box.size.width / 2, y: 28)
          }
        }
      }
    }
  }

  private func stepButton(_ step: FindErrorFields.Step, index: Int) -> some View {
    let mark = mark(for: step)

    return Button {
      if context.answersOnTouch {
        context.complete(.selection([step.id]))
      } else {
        context.setAnswer(step.id == pickedId ? nil : .selection([step.id]))
      }
    } label: {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        Text(index + 1, format: .number)
          .typeStyle(.note.weight(.semibold).monospaced())
          .foregroundStyle(.mutedForeground)

        // The wrong step is struck through in its row; what it should say is in Explain.
        LessonRichText(step.text)
          .strikethrough(mark == .right)
      }
    }
    .buttonStyle(ActivityTileStyle(mark: mark))
    .background(.boxBackground, in: .rect(cornerRadius: Radius.xl, style: .continuous))
    .disabled(context.phase.isChecked)
    .modifier(PickKey(index: index))
    .accessibilityLabel(
      Text(
        "Step \(index + 1): \(LessonRichText.spoken(step.text))", tableName: "Activities")
    )
    .accessibilityAddTraits(step.id == pickedId ? .isSelected : [])
    .accessibilityValue(verdict(mark))
  }

  private func mark(for step: FindErrorFields.Step) -> ActivityTileMark {
    if context.phase.isChecked {
      if step.id == fields.errorStepId {
        return .right
      }

      return step.id == pickedId ? .wrong : .dimmed
    }

    guard step.id == pickedId else { return .plain }
    return context.missed ? .wrong : .selected
  }

  private func verdict(_ mark: ActivityTileMark) -> Text {
    switch mark {
    case .right:
      Text(
        "The wrong step", tableName: "Activities",
        comment: "VoiceOver after the check: the step of a worked answer that was wrong")
    case .wrong:
      Text(
        "Your pick", tableName: "Activities",
        comment: "VoiceOver after the check: the step the learner picked")
    default:
      Text(verbatim: "")
    }
  }
}

private struct FindErrorExplain: View {
  let fields: FindErrorFields
  let isCorrect: Bool

  var body: some View {
    let errorIndex = fields.steps.firstIndex { $0.id == fields.errorStepId }

    VStack(alignment: .leading, spacing: 8) {
      if !isCorrect, let errorIndex {
        Text(
          "The wrong step is step \(errorIndex + 1).", tableName: "Activities")
      }

      if let errorIndex {
        VStack(alignment: .leading, spacing: 2) {
          LessonRichText(fields.steps[errorIndex].text)
            .strikethrough()
            .foregroundStyle(.mutedForeground)
          LessonRichText(fields.correction)
            .typeWeight(.medium)
            .foregroundStyle(.successText)
            .accessibilityLabel(
              Text(
                "Corrected: \(LessonRichText.spoken(fields.correction))", tableName: "Activities",
                comment: "VoiceOver in Explain: what the wrong step of a worked answer should say"))
        }
      }

      LessonRichText(fields.why)
        .foregroundStyle(.mutedForeground)
    }
    .typeStyle(.body)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
