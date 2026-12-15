import SwiftUI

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

  var count: VerdictCount? {
    guard question.isBankQuestion, isCorrect, let key = question.key, key.count > 1,
      case .matches(_, let misses?) = answer, misses.count == 1
    else { return nil }
    return (key.count - 1, key.count)
  }

  var verdict: PracticeVerdict {
    PracticeVerdict(isCorrect: isCorrect, blank: blank, notSure: answer.isDontKnow)
  }

  /// The right answer after a miss. A board checked pair by pair lays out its own pairs, so it has
  /// none.
  private var rightAnswer: PracticeAnswer? {
    isCorrect || question.key != nil ? nil : correctAnswer
  }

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

  @MainActor
  func explains(notes: Bool = false) -> Bool {
    [
      reason.more,
      listedAnswer != nil,
      question.isBankQuestion && misses?.said != nil,
      !workedSteps.isEmpty,
      question.citation != nil,
      notes,
    ].contains(true)
  }

  @MainActor
  var announcement: String {
    let answer = barAnswer.map { VerdictBarAnswer.spoken($0.said) }
    let reason = reason.reason.map { LessonRichText.spoken($0) }

    let count = count.map { String(localized: VerdictBarCount.label($0)) }
    return [String(localized: verdict.label), count, answer, reason].compactMap { $0 }
      .joinedSentences()
  }
}

struct PracticeBarVerdict<End: View>: View {
  let checked: CheckedQuestion
  var explain: (() -> Void)?
  /// A drill's explanation is one sentence: it shows whole, with no Explain row.
  var wholeReason = false
  @ViewBuilder var end: End

  init(
    checked: CheckedQuestion, explain: (() -> Void)?, wholeReason: Bool = false,
    @ViewBuilder end: () -> End = { EmptyView() }
  ) {
    self.checked = checked
    self.explain = explain
    self.wholeReason = wholeReason
    self.end = end()
  }

  private var reason: String? {
    guard wholeReason else { return checked.reason.reason }
    return checked.explanation.flatMap { $0.isEmpty ? nil : $0 }
  }

  var body: some View {
    VerdictBar(tone: checked.verdict.tone) {
      VerdictBarHeader(Text(checked.verdict.label)) {
        if let count = checked.count {
          VerdictBarCount(right: count.right, total: count.total)
        }
        end
      }

      if let line = checked.barAnswer {
        VerdictBarAnswer(text: line.text, spoken: line.said)
      }

      if let reason {
        VerdictBarReason { LessonRichText(reason) }
      }

      if let explain {
        VerdictExplainRow(action: explain)
      }
    }
  }
}

extension BarBand {
  @MainActor
  init<End: View>(
    _ checked: CheckedQuestion, explain: (() -> Void)?, wholeReason: Bool = false,
    @ViewBuilder end: () -> End
  ) {
    let end = end()
    self.init(tone: checked.verdict.tone, arrives: true) {
      PracticeBarVerdict(checked: checked, explain: explain, wholeReason: wholeReason) { end }
    }
  }
}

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
