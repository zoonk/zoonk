import SwiftUI

/// Main's `CheckedQuestion`: a checked bank question, as a session's block, a pattern's drill and
/// the notebook's practice hold it.
struct CheckedQuestion {
  let answer: PracticeAnswer
  let question: PracticeQuestion
  let labels: PracticeTrueFalseLabels
  let isCorrect: Bool
  var blank = false
  let correctAnswer: PracticeAnswer?
  let explanation: String?
  /// Worked steps are for a miss: a right answer already took them.
  var workedSteps: [String] = []

  private static let language = Locale.appLanguage.language.languageCode?.identifier

  var verdict: PracticeVerdict {
    PracticeVerdict(isCorrect: isCorrect, blank: blank, notSure: answer.isDontKnow)
  }

  /// The right answer after a miss. A board checked pair by pair lays out its own pairs, so it has
  /// none.
  private var rightAnswer: PracticeAnswer? {
    isCorrect || question.key != nil ? nil : correctAnswer
  }

  /// An order or a set of pairs is a list, which Explain shows whole while the bar keeps its one
  /// line for an option, a number or a word.
  private var isListed: Bool {
    switch rightAnswer {
    case .order, .matches: true
    default: false
    }
  }

  private func line(_ answer: PracticeAnswer?) -> RichInline? {
    guard let answer,
      let line = PracticeAnswerText.text(for: answer, question: question, labels: labels),
      !line.text.characters.isEmpty
    else { return nil }

    return line
  }

  var barAnswer: RichInline? {
    isListed ? nil : line(rightAnswer)
  }

  var listedAnswer: RichInline? {
    isListed ? line(rightAnswer) : nil
  }

  var reason: (reason: String?, more: Bool) {
    VerdictReason.of(explanation, language: Self.language)
  }

  @MainActor
  var misses: MatchMisses? {
    PracticeAnswerText.misses(for: answer, question: question)
  }

  /// Main's `useQuestionExplains`: whether Explain has anything the bar doesn't already say.
  /// `notes` is what the screen adds to it, such as a drill's trap.
  @MainActor
  func explains(notes: Bool = false) -> Bool {
    [
      reason.more,
      listedAnswer != nil,
      misses?.said != nil,
      !workedSteps.isEmpty,
      question.citation != nil,
      notes,
    ].contains(true)
  }

  /// What VoiceOver reads as the verdict arrives: the bar whole, once.
  @MainActor
  var announcement: String {
    let answer = barAnswer.map {
      String(localized: "Right answer: \($0.said)", table: "DesignSystem")
    }
    let reason = reason.reason.map { LessonRichText.spoken($0) }

    return [String(localized: verdict.label), answer, reason].compactMap { $0 }.joinedSentences()
  }
}

/// Main's `QuestionVerdict`: a checked bank question's verdict for the bar's band, the small label
/// with `end` closing its line (a streak, the notebook's mark), the right answer on a miss as its
/// heaviest line, one reason, and the row that opens everything else (`explain`).
struct PracticeBarVerdict<End: View>: View {
  let checked: CheckedQuestion
  var explain: (() -> Void)?
  @ViewBuilder var end: End

  init(
    checked: CheckedQuestion, explain: (() -> Void)?,
    @ViewBuilder end: () -> End = { EmptyView() }
  ) {
    self.checked = checked
    self.explain = explain
    self.end = end()
  }

  var body: some View {
    VerdictBar(tone: checked.verdict.tone) {
      VerdictBarHeader(Text(checked.verdict.label)) { end }

      if let line = checked.barAnswer {
        VerdictBarAnswer(text: line.text, spoken: line.said)
      }

      if let reason = checked.reason.reason {
        VerdictBarReason { LessonRichText(reason) }
      }

      if let explain {
        VerdictExplainRow(action: explain)
      }
    }
  }
}

extension BarBand {
  /// A checked bank question's band, arriving as the answer is checked.
  @MainActor
  init<End: View>(
    _ checked: CheckedQuestion, explain: (() -> Void)?, @ViewBuilder end: () -> End
  ) {
    let end = end()
    self.init(tone: checked.verdict.tone, arrives: true) {
      PracticeBarVerdict(checked: checked, explain: explain) { end }
    }
  }
}

/// Main's `QuestionExplain`: everything a question's verdict leaves out of the bar, for Explain: a
/// listed answer, the pairs first confused, the whole explanation, the worked steps, the source,
/// and what the screen adds (`notes`).
struct PracticeExplainView<Notes: View>: View {
  let checked: CheckedQuestion
  @ViewBuilder var notes: Notes

  @Environment(\.legibilityWeight) private var legibility

  init(checked: CheckedQuestion, @ViewBuilder notes: () -> Notes = { EmptyView() }) {
    self.checked = checked
    self.notes = notes()
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      if let listed = checked.listedAnswer {
        VStack(alignment: .leading, spacing: 4) {
          Text("Right answer:", tableName: "Practice")
            .typeStyle(.meta.weight(.medium))
            .foregroundStyle(.mutedForeground)
          Text(listed, legibility: legibility)
            .typeStyle(.reading)
        }
        .accessibilityElement(children: .combine)
      }

      checked.misses

      if let explanation = checked.explanation {
        LessonTextBlocks(explanation)
          .typeStyle(.reading)
      }

      if !checked.workedSteps.isEmpty {
        WorkedStepsView(steps: checked.workedSteps)
      }

      if let citation = checked.question.citation {
        CitationNote(citation: citation)
      }

      notes
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Explain over a practice task, which shows one sheet at a time: the buddy's button in its foot
/// closes Explain and opens the buddy once Explain has gone.
struct PracticeExplainSheet<Content: View, Bar: View>: View {
  let close: () -> Void
  @ViewBuilder let content: Content
  @ViewBuilder let bar: Bar

  @Environment(AppRouter.self) private var router
  @State private var next: AppSheet?

  var body: some View {
    VerdictExplainSheet(close: close) {
      content
    } bar: {
      bar.environment(
        \.opensTutor,
        OpenTutorAction { sheet in
          next = sheet
          close()
        })
    }
    .onDisappear {
      if let next {
        router.present(next)
      }
    }
  }
}
