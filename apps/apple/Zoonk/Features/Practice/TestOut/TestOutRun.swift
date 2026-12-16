import SwiftUI

/// A test-out's questions, one at a time with no verdict. Each answer is saved as it's given while
/// the next question shows, so leaving and coming back goes on from the next one, and ✕ can end
/// the test with the answers given. A save that fails holds the test until Try again.
struct TestOutRun: View {
  /// "Test: Photosynthesis", "Test: Spanish B2".
  let title: String
  let sittingID: String
  let questions: [PracticeQuestion]
  let labels: PracticeTrueFalseLabels
  /// Lessons ahead a pass takes off the plan; 0 hides the line that counts them.
  let lessonsAhead: Int
  /// Answers given, saved or on their way: the next question is `questions[given]`.
  let given: Int
  /// The last answer's or the finish's save is on its way.
  let isPending: Bool
  let failures: Int
  let onReport: () -> Void
  let onAnswer: (PracticeChoiceAnswer) -> Void
  let onRetry: () -> Void
  let onStop: () -> Void

  @State private var draft: PracticeAnswer?
  @State private var sentBy: AnswerSender?
  @State private var shownAt = Date.now

  var body: some View {
    let total = questions.count
    let shown = min(given, max(total - 1, 0))
    let question = questions.indices.contains(shown) ? questions[shown] : nil
    let ended = given >= total
    let locked = isPending || failures > 0 || ended
    let saving: PracticeFocus = ended && sentBy == .notSure ? .notSure : .check

    PracticeTaskLayout {
      if let question {
        HStack(alignment: .firstTextBaseline) {
          if shown == 0, lessonsAhead > 0 {
            Text(
              "100% right skips \(lessonsAhead) lessons", tableName: "Practice",
              comment:
                "Over a test's first question: getting every answer right takes this many lessons off the learner's plan."
            )
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
          }
          Spacer()
          Text("\(shown + 1) of \(total)", tableName: "Practice")
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
        }

        asked(question, isLocked: locked).stimulus
      }
    } response: {
      if let question {
        asked(question, isLocked: locked).response
      }
    } actions: {
      if failures > 0, !isPending {
        PracticeSaveError(failures: failures, onReport: onReport, retry: onRetry)
      }

      if let question {
        let picked = question.answerToSubmit(draft)
        PracticeActionRow {
          QuestionDontKnowButton(
            title: LocalizedStringResource("I don't know yet", table: "Practice"),
            isBusy: isPending && saving == .notSure,
            isDisabled: locked
          ) { answer(.dontKnow, to: question, by: .notSure) }
          .practiceFocus(.notSure)

          PracticeMainButton(
            title: shown + 1 >= total
              ? LocalizedStringResource(
                "Finish", table: "Practice",
                comment: "[finish-button] Sends a test's answers to be graded.")
              : LocalizedStringResource(
                "Next", table: "Practice",
                comment: "[navigation-action] Moves to a test's next question."),
            isBusy: isPending && saving == .check,
            isDisabled: picked == nil || locked
          ) {
            if let picked { answer(picked, to: question, by: .check) }
          }
          .practiceFocus(.check)
        }
      }
    }
    .id(question?.itemId)
    .practiceFlow(isPending ? saving : failures > 0 ? .retry : .answer, question: question)
    .testTop(
      .question(
        TestQuestionTop(
          title: title, answered: shown, total: total,
          stop: given > 0 && !ended
            ? TestStop(id: question?.itemId ?? "", waits: isPending, action: onStop) : nil))
    )
    .trackQuestionTime($shownAt)
  }

  private func asked(_ question: PracticeQuestion, isLocked: Bool) -> PracticeQuestionView {
    PracticeQuestionView(
      question: question, labels: labels, isLocked: isLocked,
      askedIn: "\(sittingID):\(question.itemId)", draft: $draft)
  }

  private func answer(
    _ choice: PracticeAnswer, to question: PracticeQuestion, by sender: AnswerSender
  ) {
    sentBy = sender
    onAnswer(
      PracticeChoiceAnswer(
        answer: choice, durationMs: Int(Date.now.timeIntervalSince(shownAt) * 1000),
        itemId: question.itemId))
    draft = sender == .notSure || given + 1 < questions.count ? nil : choice
    shownAt = .now
  }
}

/// One tap asks for the questions: AI work only ever starts here.
struct PracticeQuestionsPreparingView: View {
  /// What the test covers: a chapter's name, or a language and its level.
  let topic: String
  let isStarting: Bool
  let isWriting: Bool
  var failure: (any Error)?
  let start: () -> Void
  @AccessibilityFocusState private var focus: Focus?

  private enum Focus { case notice, start, title }
  private var failed: Bool { failure != nil && limit == nil }

  var body: some View {
    PracticeTaskLayout {
      VStack(alignment: .leading, spacing: 12) {
        if failed {
          GenerationFailureNotice(failure: .generation, standalone: true, act: nil)
            .accessibilityFocused($focus, equals: .title)
        } else {
          Text(
            isWriting
              ? LocalizedStringResource("Getting your test ready", table: "Practice")
              : LocalizedStringResource("Already know this?", table: "Practice")
          )
          .typeStyle(.section)
          .accessibilityFocused($focus, equals: .title)
          if isWriting {
            QuestionWritingMeter(
              title: Text("Getting your test ready", tableName: "Practice"), seconds: 20)
          } else {
            Text(
              "Questions on \(topic). Your plan skips what you already know.",
              tableName: "Practice",
              comment:
                "Before a test-out starts. The topic is a chapter's name or a language and its level, such as \"Spanish B2\"."
            )
            .foregroundStyle(.mutedForeground)
          }

        }
      }
    } actions: {
      // The gate takes Start's place until its day has come, then Start takes it back.
      OpeningClock(availableAt: limit?.availableAt) { now in
        if let limit, !limit.isOpen(at: now) {
          LimitNotice(limit: limit)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .combine)
            .accessibilityFocused($focus, equals: .notice)
        }

        if !isWriting, limit?.letsTry(at: now) ?? true {
          PracticeMainButton(
            title: failed
              ? LocalizedStringResource("Try again", table: "Onboarding")
              : LocalizedStringResource("Start the test", table: "Practice"),
            isBusy: isStarting, action: start
          )
          .accessibilityFocused($focus, equals: .start)
        }
      }
    }
    // Only the learner's tap starts the wait or sets a failure, so focus never moves on opening.
    .onChange(of: isWriting) { _, isWriting in
      if isWriting {
        focus = .title
      }
    }
    .onChange(of: failure as? PracticeAPIError) { _, refusal in
      guard refusal != nil else { return }

      // A failure line reads itself out beside the Start that comes back. A notice doesn't: beside
      // Start (a short break) it's read out; in Start's place (a limit) it takes focus.
      if let limit, limit.isShortBreak {
        announcePolitely(limit.words().said)
      } else if limit != nil {
        focus = .notice
      }
    }
  }

  private var limit: HelpLimit? {
    (failure as? PracticeAPIError)?.helpLimit
  }
}
