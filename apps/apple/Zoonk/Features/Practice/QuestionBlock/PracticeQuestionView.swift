import SwiftUI

extension PracticeQuestion {
  var hasPassage: Bool {
    context?.contains { !$0.isWhitespace } == true
      || (set?.listening == nil && set?.text?.contains { !$0.isWhitespace } == true)
  }
}

/// A spread draws it in two parts: `stimulus` on the leading page and `response` on the trailing
/// one. In one column `stimulus` draws the question whole and `response` draws nothing.
struct PracticeQuestionView: View {
  enum Part {
    case whole
    case stimulus
    case response
  }

  let question: PracticeQuestion
  @Environment(\.passageBeside) private var passageBeside
  let translation: String
  let labels: PracticeTrueFalseLabels
  let allowsBlank: Bool
  let blankDetail: String?
  let result: PracticeItemResult?
  let isLocked: Bool
  /// The question before it shared its text, so a long one folds.
  let continuesSet: Bool
  let askedIn: String?
  let recordingQuestions: (prompts: [String], current: Int)?
  let transcript: [PracticeTranscriptLine]?
  let served: ServedPlays?
  @Binding var draft: PracticeAnswer?
  let onSubmit: (PracticeAnswer) -> Void
  private var part = Part.whole

  @Environment(\.isPaneSplit) private var isPaneSplit

  init(
    question: PracticeQuestion, translation: String = "", labels: PracticeTrueFalseLabels,
    allowsBlank: Bool = false, blankDetail: String? = nil, result: PracticeItemResult? = nil,
    isLocked: Bool = false,
    continuesSet: Bool = false, askedIn: String? = nil,
    recordingQuestions: (prompts: [String], current: Int)? = nil,
    transcript: [PracticeTranscriptLine]? = nil, served: ServedPlays? = nil,
    draft: Binding<PracticeAnswer?>, onSubmit: @escaping (PracticeAnswer) -> Void = { _ in }
  ) {
    self.question = question
    self.translation = translation
    self.labels = labels
    self.allowsBlank = allowsBlank
    self.blankDetail = blankDetail
    self.result = result
    self.isLocked = isLocked
    self.continuesSet = continuesSet
    self.askedIn = askedIn
    self.recordingQuestions = recordingQuestions
    self.transcript = transcript
    self.served = served
    _draft = draft
    self.onSubmit = onSubmit
  }

  var stimulus: Self { drawing(.stimulus) }

  var response: Self { drawing(.response) }

  var body: some View {
    switch drawn {
    case .whole:
      VStack(alignment: .leading, spacing: 16) {
        stimulusContent
        responseContent
      }
    case .stimulus:
      // Wrapped only when there's something to read, so an empty part takes no spacing.
      if hasStimulus {
        VStack(alignment: .leading, spacing: 16) {
          stimulusContent
        }
      }
    case .response:
      if passageBeside { title }
      responseContent
    case nil:
      EmptyView()
    }
  }

  private var drawn: Part? {
    switch part {
    case .whole: .whole
    case .stimulus: isPaneSplit ? .stimulus : .whole
    case .response: isPaneSplit ? .response : nil
    }
  }

  private var showsTitle: Bool {
    question.format != .trueFalse
  }

  private var statementLeads: Bool {
    !passageBeside && drawn != .whole && question.format == .trueFalse
  }

  private var showsStatementCard: Bool {
    drawn == .stimulus && statementLeads
  }

  private var hasStimulus: Bool {
    (question.quoted && question.citation != nil) || question.set != nil
      || question.context != nil || question.image != nil || question.visual != nil || showsTitle
      || showsStatementCard
  }

  @ViewBuilder private var stimulusContent: some View {
    if question.quoted, let citation = question.citation {
      QuestionNote(systemImage: "scroll") {
        Text(
          "Past exam question · \(citation.text)", tableName: "Practice")
      }
    }

    if let set = question.set {
      ItemSetStimulusView(
        set: set, continued: continuesSet, askedIn: askedIn,
        recordingQuestions: recordingQuestions, transcript: transcript, served: served)
    }

    ItemSupportView(context: question.context, image: question.image, visual: question.visual)

    if !passageBeside || drawn == .whole { title }

    if showsStatementCard {
      TrueFalseStatementCard(
        statement: question.question, result: result, isLocked: isLocked || result != nil,
        draft: $draft
      )
      .id(question.id)
    }
  }

  @ViewBuilder private var title: some View {
    if showsTitle {
      VStack(alignment: .leading, spacing: 4) {
        QuestionTitle(text: question.question, isMuted: result != nil)
        if !translation.isEmpty {
          Text(translation).foregroundStyle(.mutedForeground)
        }
      }
    }
  }

  private var responseContent: some View {
    PracticeItemView(
      question: question, labels: labels, allowsBlank: allowsBlank, blankDetail: blankDetail,
      result: result,
      isLocked: isLocked, showsStatement: !statementLeads, draft: $draft, onSubmit: onSubmit
    )
    .id(question.id)
  }

  private func drawing(_ part: Part) -> Self {
    var copy = self
    copy.part = part
    return copy
  }
}

struct QuestionTitle: View {
  @Environment(\.passageBeside) private var passageBeside
  let text: String
  var isMuted = false
  /// False where the question is a sentence in a list, not the screen's heading.
  var isHeading = true

  var body: some View {
    LessonTextBlocks(text, wordTraits: isHeading ? .isHeader : [])
      .typeStyle(passageBeside ? .reading.weight(.semibold) : .section)
      .foregroundStyle(isMuted ? .mutedForeground : Color(.foreground))
  }
}

struct QuestionNote<Content: View>: View {
  let systemImage: String
  @ViewBuilder let content: () -> Content

  var body: some View {
    Label {
      content()
    } icon: {
      Image(systemName: systemImage)
    }
    .typeStyle(.note.weight(.medium))
    .foregroundStyle(.mutedForeground)
  }
}

struct PracticeCallout<Content: View>: View {
  let systemImage: String
  @ViewBuilder let content: () -> Content

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 10) {
      Image(systemName: systemImage)
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 4) {
        content()
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .typeStyle(.note)
    .foregroundStyle(.mutedForeground)
  }
}

/// A blank where a wrong answer costs a point is neither, never pink; the learner's own "I don't know
/// yet" is never called "Not quite".
enum PracticeVerdict: Equatable {
  case blank
  case notSure
  case right
  case wrong

  init(isCorrect: Bool, blank: Bool = false, notSure: Bool = false) {
    if isCorrect {
      self = .right
    } else if blank {
      self = .blank
    } else if notSure {
      self = .notSure
    } else {
      self = .wrong
    }
  }

  var label: LocalizedStringResource {
    switch self {
    case .right:
      LocalizedStringResource(
        "Correct!", table: "Practice")
    case .wrong:
      LocalizedStringResource(
        "Not quite", table: "Practice",
        comment:
          "Verdict on a wrong answer, said gently: not “almost right”, which is a separate verdict, and not “not this time”.\nMarks the learner's answer as wrong."
      )
    case .blank:
      LocalizedStringResource(
        "Left blank", table: "Practice")
    case .notSure:
      LocalizedStringResource("Here's a good answer", table: "Player")
    }
  }

  var tone: VerdictTone {
    switch self {
    case .right: .right
    case .wrong: .wrong
    case .blank, .notSure: .neutral
    }
  }

  /// A lesson's "I don't know yet" plays none either.
  var sound: SoundCue? {
    switch self {
    case .right: .right
    case .wrong: .miss
    case .blank, .notSure: nil
    }
  }
}

struct WorkedStepsView: View {
  let steps: [String]

  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(steps.enumerated()), id: \.offset) { index, step in
        let result = index == steps.count - 1
        HStack(alignment: .firstTextBaseline, spacing: 4) {
          if result { Text(verbatim: "✓").accessibilityHidden(true) }
          Text(LessonRichText.typeset(step), legibility: legibilityWeight)
        }
        .typeStyle(.meta.monospacedDigit())
        .foregroundStyle(result ? Color.successText : .mutedForeground)
        .padding(.horizontal, 12)
        .padding(.top, index == 0 ? 5 : 2)
        .padding(.bottom, result ? 5 : 2)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(result ? Color.success.opacity(0.12) : .clear)
      }
    }
    .clipShape(.rect(cornerRadius: Radius.lg))
    .overlay {
      RoundedRectangle(cornerRadius: Radius.lg).strokeBorder(Color.border)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text("How to solve it", tableName: "Practice"))
  }
}

/// Choice and true-or-false questions mark the right option instead, and a learning match lays its
/// answer out on the board, so they need no line.
enum PracticeAnswerText {
  static func pair(_ left: String, _ right: String) -> RichInline {
    joined([LessonRichText.typeset(left), LessonRichText.typeset(right)], separator: " → ")
  }

  static func rightAnswerLine(_ answer: RichInline) -> RichInline {
    RichInline(
      text: AttributedString(
        localized: "Right answer: \(answer.text)", table: "Practice",
        comment: "The right answer in words, under a wrong answer's verdict."),
      spoken: answer.spoken.map {
        String(
          localized: "Right answer: \($0)", table: "Practice",
          comment: "The right answer in words, under a wrong answer's verdict.")
      })
  }

  /// The pairs the learner first mixed up on a match checked pair by pair, so the reason that
  /// follows has something to explain.
  @MainActor
  static func misses(for answer: PracticeAnswer, question: PracticeQuestion) -> MatchMisses? {
    guard question.checksEachPair, case .matches(_, let misses?) = answer else { return nil }

    return MatchMisses(misses) { card in
      let cards = card.side == .left ? question.left : question.right
      return cards.indices.contains(card.index) ? LessonRichText.typeset(cards[card.index]) : nil
    }
  }

  static func text(
    for answer: PracticeAnswer, question: PracticeQuestion, labels: PracticeTrueFalseLabels
  )
    -> RichInline?
  {
    func option(_ index: Int) -> RichInline {
      LessonRichText.typeset(
        question.options.indices.contains(index) ? question.options[index] : "")
    }

    switch answer {
    case .choice(let index):
      return question.options.indices.contains(index) ? option(index) : nil
    case .choices(let indexes):
      return joined(indexes.map(option), separator: "; ")
    case .order(let indexes):
      return joined(indexes.map(option), separator: " → ")
    case .text(let text):
      return plain(text)
    case .trueFalse(let isTrue):
      return plain(String(localized: TrueFalseWords.label(isTrue: isTrue, labels: labels)))
    case .matches(let matches, _):
      let pairs = question.left.enumerated().map { index, entry in
        let match =
          matches.indices.contains(index) && question.right.indices.contains(matches[index])
          ? question.right[matches[index]] : ""
        return pair(entry, match)
      }
      return joined(pairs, separator: "; ")
    case .number(let number):
      return plain(
        ActivityNumberFormat.format(
          number, unit: question.unit?.symbol, digits: 15,
          locale: question.entry?.numberLocale ?? .appLanguage))
    case .dontKnow, .partial, .pairing, .typing:
      return nil
    }
  }

  private static func plain(_ text: String) -> RichInline {
    RichInline(text: AttributedString(text))
  }

  private static func joined(_ parts: [RichInline], separator: String) -> RichInline {
    parts.dropFirst().reduce(parts.first ?? plain("")) { $0 + plain(separator) + $1 }
  }
}
