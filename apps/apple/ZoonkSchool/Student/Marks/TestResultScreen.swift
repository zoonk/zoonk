import SwiftUI
import ZoonkSchoolsAPI

/// A test after its results are out.
struct TestResultPage: SchoolPage {
  let assignmentID: String
  let title: String

  var failureScreen: FailureScreen { .marks }
  var screen: some View { TestResultScreen(page: self) }
}

/// How many, then each question with the right answer and why, once it's their last try.
private struct TestResultScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  /// What they opened or closed; the rest open where something went wrong.
  @State private var opened: [String: Bool] = [:]

  let page: TestResultPage

  var body: some View {
    OwnPage(page.title, dependencies.student.testResult[page.assignmentID]) { test in
      Section {
        BigQuantity(pointsText(test.points, of: test.outOf))
          .listBlock()

        if let reply = test.reply {
          Text(verbatim: reply)
            .typeStyle(.reading)
            .listBlock()
        }
      }

      if test.mayTryAgain {
        Section {
          Text("You’ll see the right answers after your last try", tableName: "Study")
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .listBlock()

          Button {
            router.open(OwnTestPage(assignmentID: page.assignmentID))
          } label: {
            Text(
              "Try again", tableName: "Study",
              comment: "Takes a test they already handed in once more.")
          }
          .buttonStyle(.outline)
          .controlSize(.large)
          .listBlock()
        }
      } else {
        Section {
          ForEach(test.questions, id: \.id) { AnsweredQuestion(one: $0, isOpen: isOpen($0)) }
        }
      }
    }
  }

  private func isOpen(_ one: OwnTestResult.QuestionsPayloadPayload) -> Binding<Bool> {
    Binding {
      opened[one.id] ?? (one.went == .wrong || one.went == .partly)
    } set: {
      opened[one.id] = $0
    }
  }
}

private struct AnsweredQuestion: View {
  private static let labels = PracticeTrueFalseLabels.trueFalse

  @Environment(\.stacksContent) private var isStacked

  let one: OwnTestResult.QuestionsPayloadPayload
  @Binding var isOpen: Bool

  private var isRight: Bool { one.went == .right }

  var body: some View {
    Button {
      isOpen.toggle()
    } label: {
      HStack(spacing: MarkColumnMetrics.gap) {
        ListRow(
          Text(LessonRichText.typeset(one.asked.question).text), titleStyle: .body,
          description: nil, valuePart: .declared
        ) {
          Image(systemName: symbol)
            .foregroundStyle(color)
            .accessibilityLabel(Text(words))
        } trailing: {
          if one.outOf != 1 {
            Text(verbatim: "\(schoolNumber(one.points))/\(schoolNumber(one.outOf))")
          }
        }
        // Two lines of the largest words end before a question says what it asks.
        .lineLimit(isOpen || isStacked ? nil : 2)

        DisclosureChevron(foldIsOpen: isOpen)
      }
      .contentShape(.rect)
    }
    .tint(.primary)
    .accessibilityValue(
      isOpen
        ? Text("Expanded", tableName: "DesignSystem", comment: "VoiceOver: a fold that is open")
        : Text("Collapsed", tableName: "DesignSystem", comment: "VoiceOver: a fold that is closed")
    )

    if isOpen {
      why
        .rowInsets(.top, 4)
        .listRowSeparator(.hidden, edges: .top)
    }
  }

  private var why: some View {
    VStack(alignment: .leading, spacing: 12) {
      // What a build can't draw leaves the words.
      if let question = try? PracticeQuestion(school: one.asked) {
        if let set = question.set { ItemSetStimulusView(set: set) }
        ItemSupportView(
          context: question.context, image: question.image, visual: question.visual, isMuted: true)
      }

      // A right answer shows once, as the student gave it.
      if !isRight, let yours = line(one.yours) { MistakeAnswerRow(answer: yours, isRight: false) }
      if let right = line(isRight ? one.yours ?? one.right : one.right) {
        MistakeAnswerRow(answer: right, isRight: true)
      }
      if one.everyoneGot {
        Text("Everyone got the point", tableName: "Study")
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
      if !one.steps.isEmpty { WorkedStepsView(steps: one.steps) }
      if let why = one.why {
        LessonTextBlocks(why)
          .typeStyle(.passage)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func line(_ answer: String?) -> RichInline? {
    TrueFalseWords.savedAnswer(answer, format: one.asked.format.rawValue, labels: Self.labels)
      .map { LessonRichText.typeset($0) }
  }

  private var color: Color {
    switch one.went {
    case .right: Color(.success)
    case .wrong: .destructiveText
    default: .mutedForeground
    }
  }

  private var symbol: String {
    switch one.went {
    case .right: "checkmark"
    case .wrong: "xmark"
    case .partly: "circle.lefthalf.filled"
    case .dropped: "minus"
    case .waiting: "clock"
    case .blank, .unrecognized: "circle"
    }
  }

  private var words: LocalizedStringResource {
    switch one.went {
    case .right:
      LocalizedStringResource(
        "Right", table: "Study", comment: "[answer-status] A question answered right.")
    case .wrong:
      LocalizedStringResource(
        "Wrong", table: "Study", comment: "[answer-status] A question answered wrong.")
    case .partly:
      LocalizedStringResource(
        "Partly right", table: "Study", comment: "[answer-status] Some of the points.")
    case .dropped:
      LocalizedStringResource(
        "This question had a mistake", table: "Study",
        comment: "[answer-status] A question that turned out to have no right answer.")
    case .waiting:
      LocalizedStringResource(
        "Your teacher is still reading it", table: "Study",
        comment: "[answer-status] The teacher hasn't read this answer yet.")
    case .blank, .unrecognized:
      LocalizedStringResource(
        "Blank", table: "Study", comment: "[answer-status] A question left with no answer.")
    }
  }
}
