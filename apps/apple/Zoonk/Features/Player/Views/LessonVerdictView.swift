import SwiftUI

/// Main's `ShownVerdict`: a check's verdict on the screen in view. `fixing` is a first miss the
/// learner fixes themselves: the verdict alone, with the answer still hidden.
struct ShownVerdict: Equatable {
  let step: LessonStep
  let answer: LessonAnswer?
  let result: LessonStepResult?
  let fixing: Bool

  /// A challenge ends on its own debrief, so it has no verdict in the bar.
  init?(_ state: LessonPlayerState) {
    guard let step = state.currentStep, !step.showsOwnResult else { return nil }

    if state.phase == .playing, state.notice == .selfCorrect {
      self.init(step: step, answer: state.currentAnswer, result: nil, fixing: true)
    } else if state.phase == .feedback, let result = state.currentResult {
      self.init(step: step, answer: state.currentAnswer, result: result, fixing: false)
    } else {
      return nil
    }
  }

  init(step: LessonStep, answer: LessonAnswer?, result: LessonStepResult?, fixing: Bool = false) {
    self.step = step
    self.answer = answer
    self.result = result
    self.fixing = fixing
  }

  var verdict: LessonVerdict {
    result.map { .of($0, step: step) } ?? .notQuite
  }
}

/// What the bar's heaviest line says.
enum BarAnswer: Equatable {
  case diff([VerdictDiff.Part])
  case text(String)
  /// The point a part-right written answer left out.
  case missing(String)

  var line: (text: AttributedString, spoken: String) {
    switch self {
    case .diff(let parts):
      (VerdictDiff.text(parts), VerdictDiff.spoken(parts))
    case .text(let text), .missing(let text):
      LessonRichText.typeset(text).line
    }
  }
}

extension RichInline {
  fileprivate var line: (text: AttributedString, spoken: String) { (text, said) }
}

extension ShownVerdict {
  /// Past this, a right answer is a passage to read in Explain, not the bar's one line.
  static let answerLength = 120

  private static let sentenceKinds: Set<LessonStepKind> = [
    .fillBlank, .listening, .reading, .spokenAnswer, .typedAnswer,
  ]

  /// The right answer the server or the device gave, or a written question's own good answer.
  var correctAnswer: String? {
    if let correct = result?.correctAnswer { return correct }
    if case .typedAnswer(let content) = step.content { return content.sampleAnswer }
    return nil
  }

  /// The sentence as the learner left it: a filled blank's words alone say nothing of where they
  /// went.
  private var written: String? {
    guard Self.sentenceKinds.contains(step.kind) else { return nil }

    if case .language(let exercise, _) = step.content, exercise.kind == .fillBlank,
      case .fillBlank(let answers) = answer
    {
      let segments = (exercise.content.template ?? "").components(separatedBy: "[BLANK]")
      return segments.enumerated().map { index, segment in
        segment + (answers.indices.contains(index) ? answers[index] : "")
      }.joined()
    }

    return result?.answerText
  }

  /// Main's `getBarAnswer`: on a miss the right answer, with the learner's slip struck in it where
  /// they wrote the sentence. A match board marks each pair itself, and a canvas that takes the
  /// number shows the real value beside the guess, so they have none.
  @MainActor
  func barAnswer(answersOnCanvas: Bool) -> BarAnswer? {
    guard let result, !fixing, !step.checksEachPair, !answersOnCanvas else { return nil }

    if result.isSampleAnswer || !result.checked {
      return correctAnswer.flatMap { $0.count <= Self.answerLength ? .text($0) : nil }
    }

    if result.isCorrect {
      return result.spelling.map { .text($0) }
    }

    if let written, !result.corrections.isEmpty,
      let placed = AnswerDiff.place(corrections: result.corrections, in: written)
    {
      return .diff(placed)
    }

    if let correct = correctAnswer, correct.count <= Self.answerLength {
      if let written, let parts = AnswerDiff.diff(answer: written, correct: correct) {
        return .diff(parts)
      }

      return .text(correct)
    }

    return result.keyPoints?.first { !$0.met }.map { .missing($0.text) }
  }

  /// How many parts of a missed written answer were right. None when every part was right and the
  /// miss is in its form.
  var count: (right: Int, total: Int)? {
    guard !fixing, let result, !result.isCorrect, let points = result.keyPoints else { return nil }
    let right = points.filter(\.met).count
    return points.count > 1 && right < points.count ? (right, points.count) : nil
  }

  /// The right option's own reason, which a wrong pick's feedback doesn't give.
  var rightReason: String? {
    guard let result, !result.isCorrect, case .activity(let content) = step.content,
      case .choice(_, let options, _, _) = content.check,
      let reason = options.first(where: \.isCorrect)?.reason, !reason.isEmpty,
      reason != result.feedback
    else { return nil }

    return reason
  }

  /// Main's `getKeyPoints`: a written answer's points, unless the feedback already says what they
  /// would.
  var keyPoints: [LessonStepResult.KeyPoint]? {
    guard let result, let points = result.keyPoints, !points.isEmpty else { return nil }
    guard result.feedback != nil, result.corrections.isEmpty else { return points }
    return points.allSatisfy(\.met) == result.isCorrect ? points : nil
  }

  var wordHints: WordHints? {
    guard case .language(_, let hints?) = step.content else { return nil }
    return hints
  }

  /// A written answer that missed can ask why.
  var canAskWhy: Bool {
    guard let result, case .typedAnswer = step.content else { return false }
    return result.checked && !result.isCorrect && !result.isSampleAnswer && result.answerText != nil
  }

  /// A word-bank answer right in another order shows the lesson's own order in Explain.
  var alsoCorrect: String? {
    guard let result, result.isCorrect, result.checked else { return nil }

    switch answer {
    case .reading, .listening: return result.correctAnswer
    default: return nil
    }
  }

  /// Why an answer wasn't checked: a question checked a few times today, or a screen a fix changed
  /// after the learner started, which has no answer to show since they may still see the old one.
  var uncheckedReason: LocalizedStringResource? {
    guard let result, !result.checked, !result.isSampleAnswer else { return nil }

    if result.correctAnswer == nil {
      return LocalizedStringResource(
        "This question was updated after you started, so this answer doesn't count.",
        table: "Player",
        comment:
          "Under “Not checked this time”: we corrected this lesson question while the learner was in the lesson, so their answer isn't graded either way."
      )
    }

    return LocalizedStringResource(
      "This question was already checked a few times today, so this answer doesn't count.",
      table: "Player",
      comment:
        "Under “Not checked this time”, over a sample answer the learner can compare theirs with.")
  }

  func reason(language: String?) -> (reason: String?, more: Bool) {
    guard let result, !fixing, result.checked else { return (nil, false) }
    return VerdictReason.of(result.feedback, language: language)
  }
}

/// The lesson's verdict for the bottom bar's band: the small label, the right answer on a miss as
/// its heaviest line, one reason, and the row that opens everything else (`explain`).
struct LessonBarVerdict: View {
  @Environment(\.activityRenderers) private var activityRenderers

  let shown: ShownVerdict
  let language: String?
  var save: VerdictSave?
  var streak: Int?
  /// The screen's own reason, such as the trap a drill's miss fell for, in the feedback's place.
  var reason: Text?
  var explain: (() -> Void)?

  var body: some View {
    let verdict = shown.verdict

    VerdictBar(tone: verdict.tone) {
      VerdictBarHeader(Text(verdict.title)) {
        if let count = shown.count {
          VerdictBarCount(right: count.right, total: count.total)
        }

        if let save {
          VerdictBarSave(save: save)
        } else if shown.count == nil, let streak {
          VerdictBarStreak(count: streak)
        }
      }

      if let answer = shown.barAnswer(answersOnCanvas: answersOnCanvas) {
        let line = answer.line
        VerdictBarAnswer(text: line.text, spoken: line.spoken, missing: answer.isMissing)
      }

      if let reason {
        VerdictBarReason { reason }
      } else if let unchecked = shown.uncheckedReason {
        VerdictBarReason { Text(unchecked) }
      } else if let reason = shown.reason(language: language).reason {
        VerdictBarReason { LessonRichText(reason) }
      }

      if let explain {
        VerdictExplainRow(action: explain)
      }
    }
  }

  private var answersOnCanvas: Bool {
    shown.answersOnCanvas(activityRenderers)
  }

  /// What VoiceOver reads as the verdict arrives: the bar whole, once.
  @MainActor
  static func announcement(
    _ shown: ShownVerdict, language: String?, answersOnCanvas: Bool, comesBack: Bool
  ) -> String {
    let answer = shown.barAnswer(answersOnCanvas: answersOnCanvas).map { answer in
      let spoken = answer.line.spoken
      return answer.isMissing
        ? String(localized: "Missing: \(spoken)", table: "DesignSystem")
        : String(localized: "Right answer: \(spoken)", table: "DesignSystem")
    }
    let reason =
      shown.uncheckedReason.map { String(localized: $0) }
      ?? shown.reason(language: language).reason.map { LessonRichText.spoken($0) }
    let back =
      comesBack
      ? String(
        localized: "This question comes back at the end of the lesson", table: "Player",
        comment: "A missed question returns at the end of the lesson") : nil

    return [String(localized: shown.verdict.title), answer, reason, back].compactMap { $0 }
      .joinedSentences()
  }
}

extension BarAnswer {
  var isMissing: Bool {
    if case .missing = self { return true }
    return false
  }
}

extension ShownVerdict {
  /// A canvas that takes the number itself shows the real value beside the guess.
  @MainActor
  func answersOnCanvas(_ renderers: ActivityRendererRegistry) -> Bool {
    guard case .activity(let content) = step.content else { return false }
    return renderers.renderer(for: content.template)?.answersOnCanvas == true
  }

  /// Main's `useExplains`: whether Explain has anything the bar doesn't already say.
  @MainActor
  func explains(
    language: String?, answersOnCanvas: Bool, boardMisses: Bool, hasRecap: Bool,
    canExplainAnswer: Bool
  ) -> Bool {
    guard let result, !fixing else { return false }

    let answer = barAnswer(answersOnCanvas: answersOnCanvas)
    let isLong =
      correctAnswer != nil && result.checked && !result.isCorrect && answer == nil
      && !answersOnCanvas && !step.checksEachPair

    return [
      reason(language: language).more,
      isLong,
      alsoCorrect != nil,
      !result.corrections.isEmpty,
      keyPoints != nil,
      rightReason != nil,
      wordHints != nil,
      canAskWhy && canExplainAnswer,
      boardMisses,
      hasRecap,
      !step.isLanguageStep && step.citation != nil,
    ].contains(true)
  }
}

extension LessonPlayerStore {
  func explains(
    _ shown: ShownVerdict, renderers: ActivityRendererRegistry, work: ActivityWork
  ) -> Bool {
    shown.explains(
      language: lesson?.language, answersOnCanvas: shown.answersOnCanvas(renderers),
      boardMisses: LessonExplainView.boardMisses(shown, work: work) != nil,
      hasRecap: state?.recap != nil, canExplainAnswer: true)
  }
}

/// Main's `LessonExplain`: everything a verdict leaves out of the bar, for Explain's panel: the
/// question, the answer in full, the whole reason, the points a written answer made and missed, the
/// pairs first confused, the word's hints, why this answer misses, the lesson's own screen and its
/// source. The buddy's ask stays the bar's.
struct LessonExplainView: View {
  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(\.legibilityWeight) private var legibility
  @Environment(ActivityWork.self) private var work: ActivityWork?

  let shown: ShownVerdict
  /// Nil where a written answer can't ask why it misses.
  let store: LessonPlayerStore?
  let recap: LessonRecap?
  /// The screen's own lines about this answer, such as a drill's.
  var notes: AnyView?

  /// A word or a number is Explain's title, a sentence reads at the bar's own answer size, and a
  /// passage is text to read: the answer is never larger than a title, and never a wall of bold.
  private static let titleLength = 40

  private static func answerStyle(length: Int, titled: Bool) -> TypeStyle {
    if titled, length <= titleLength {
      return .pageTitle
    }

    return length <= ShownVerdict.answerLength ? .verdictAnswer : .reading
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      head

      if let spelling = shown.result?.spelling {
        LabeledText(
          label: Text(
            "Spelled:", tableName: "Player", comment: "Before the right spelling of a typed answer"),
          text: spelling)
      }

      if let corrections = shown.result?.corrections, !corrections.isEmpty {
        VStack(alignment: .leading, spacing: 6) {
          ForEach(corrections, id: \.self) { correction in
            Text(
              "\(Text(correction.wrong).strikethrough().foregroundStyle(Color.destructiveText)) → \(Text(correction.right).typeWeight(.semibold, legibility: legibility).foregroundStyle(Color.successText))"
            )
          }
        }
        .typeStyle(.reading)
      }

      if let keyPoints = shown.keyPoints {
        LessonKeyPointsView(keyPoints: keyPoints)
      }

      if let result = shown.result, result.checked, let feedback = result.feedback,
        !feedback.isEmpty
      {
        LessonTextBlocks(feedback)
          .typeStyle(.reading)
      }

      if let rightReason = shown.rightReason {
        LessonTextBlocks(rightReason)
          .typeStyle(.reading)
      }

      boardMisses

      if let hints = shown.wordHints {
        LessonWordHints(hints: hints)
          .typeStyle(.reading)
      }

      if shown.canAskWhy, let store {
        LessonExplainAnswerView(step: shown.step, store: store)
      }

      notes

      if let recap {
        LessonRecapSection(recap: recap)
      }

      if !shown.step.isLanguageStep, let citation = shown.step.citation {
        LessonCitationView(citation: citation)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder
  private var head: some View {
    if let question {
      LessonRichText(question)
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
    }

    let answer = shown.barAnswer(answersOnCanvas: answersOnCanvas)

    if case .diff = answer, let line = answer?.line {
      Text(line.text)
        .typeStyle(Self.answerStyle(length: line.spoken.count, titled: false))
        .accessibilityLabel(Text("Right answer: \(line.spoken)", tableName: "DesignSystem"))
    } else if let result = shown.result, result.checked, !result.isCorrect,
      !result.isSampleAnswer, let right = shown.correctAnswer
    {
      LessonRichText(right)
        .typeStyle(Self.answerStyle(length: right.count, titled: true))
        .accessibilityLabel(
          Text("Right answer: \(LessonRichText.spoken(right))", tableName: "DesignSystem"))
    }

    if let alsoCorrect = shown.alsoCorrect {
      LabeledText(
        label: Text(
          "Also correct:", tableName: "Player",
          comment:
            "After a right answer whose words came in another order, before the lesson's own version of the sentence, which is right too."
        ),
        text: alsoCorrect)
    }

    if let result = shown.result, !result.checked || result.isSampleAnswer,
      let correct = result.correctAnswer
    {
      LessonTextBlocks(correct)
        .typeStyle(.reading)
    }
  }

  private var question: String? {
    switch shown.step.content {
    case .activity(let content): content.prompt
    case .check(let content): LessonQuestionParts(content.question).question
    case .typedAnswer(let content): LessonQuestionParts(content.question).question
    case .hook(let hook) where hook.variant == .guess: hook.question
    default: nil
    }
  }

  private var answersOnCanvas: Bool {
    shown.answersOnCanvas(activityRenderers)
  }

  /// Main's `boardMisses` and `MatchPairsMisses`: a solved match board shows every pair right, so
  /// Explain names the ones first put together wrong.
  private var boardMisses: MatchMisses? {
    Self.boardMisses(shown, work: work)
  }

  @MainActor
  static func boardMisses(_ shown: ShownVerdict, work: ActivityWork?) -> MatchMisses? {
    switch shown.step.content {
    case .language(let exercise, _) where exercise.kind == .matchColumns:
      MatchColumnsMisses.view(exercise, work: work)
    case .activity(let content) where content.template == ActivityRenderer.matchPairs.template:
      MatchPairs.misses(content, answer: shown.answer)
    default:
      nil
    }
  }
}

private struct LabeledText: View {
  let label: Text
  let text: String

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      label
        .typeStyle(.body.weight(.medium))
        .foregroundStyle(.mutedForeground)
      LessonRichText(text)
        .typeStyle(.reading)
    }
  }
}

private struct LessonKeyPointsView: View {
  let keyPoints: [LessonStepResult.KeyPoint]

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(
        "\(keyPoints.filter(\.met).count) of \(keyPoints.count) key points", tableName: "Player",
        comment: "How many key points a typed answer stated"
      )
      .typeStyle(.body.weight(.medium))
      .foregroundStyle(.mutedForeground)

      ForEach(keyPoints, id: \.self) { point in
        Label {
          LessonRichText(point.text)
            .foregroundStyle(point.met ? Color(.foreground) : .mutedForeground)
        } icon: {
          Image(systemName: point.met ? "checkmark" : "minus")
            .foregroundStyle(point.met ? .success : .mutedForeground)
        }
        .typeStyle(.reading)
        .accessibilityLabel(
          point.met
            ? Text(
              "Stated: \(LessonRichText.spoken(point.text))", tableName: "Player",
              comment: "A key point the answer stated")
            : Text(
              "Missing: \(LessonRichText.spoken(point.text))", tableName: "Player",
              comment: "A key point the answer missed"))
      }
    }
  }
}

/// Written only on the learner's tap. After a failure or a refusal the button stays, so the learner
/// can ask again, as on main.
private struct LessonExplainAnswerView: View {
  let step: LessonStep
  let store: LessonPlayerStore

  var body: some View {
    let state = store.explanations[step.id]

    if case .explained(let explanation) = state {
      VStack(alignment: .leading, spacing: 4) {
        Text(
          "Why that answer misses", tableName: "Player",
          comment: "Title above why a typed answer is wrong"
        )
        .typeStyle(.body.weight(.medium))
        .foregroundStyle(.mutedForeground)
        LessonTextBlocks(explanation)
          .typeStyle(.reading)
      }
    } else {
      VStack(alignment: .leading, spacing: 8) {
        BusyButton(isBusy: state == .loading, icon: .explain) {
          Task { await store.explainAnswer() }
        } label: {
          Text(
            "Explain my answer", tableName: "Player",
            comment: "Asks why a typed answer is wrong")
        }
        .buttonStyle(.outline)

        switch state {
        case .failed:
          Text(Self.failedLine)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        case .refused(let refusal):
          if let limit = refusal.limit {
            LimitNotice(limit: limit, kind: .explanations)
          }
        default:
          EmptyView()
        }
      }
      .announcesStatus(statusLine)
    }
  }

  private var statusLine: String? {
    switch store.explanations[step.id] {
    case .failed: Self.failedLine
    case .refused(let refusal): refusal.limit?.words(.explanations).said
    default: nil
    }
  }

  private static var failedLine: String {
    String(
      localized: "We couldn't explain it right now. Try again in a moment.", table: "Player",
      comment: "The explanation of a typed answer failed")
  }
}

/// What a checked answer was. A hook's guess is never wrong.
struct LessonVerdict {
  let title: LocalizedStringResource
  let tone: VerdictTone
  /// Main's verdict name, which analytics reads.
  let name: String
}

extension LessonVerdict {
  static let notQuite = LessonVerdict(
    title: LocalizedStringResource(
      "Not quite", table: "Player",
      comment: "Gentle verdict after a wrong answer, without saying it was almost right"),
    tone: .wrong, name: "incorrect")

  static func guess(isRight: Bool) -> LessonVerdict {
    isRight
      ? LessonVerdict(
        title: LocalizedStringResource(
          "Good guess!", table: "Player", comment: "A hook's guess was right"),
        tone: .right, name: "guessRight")
      : LessonVerdict(
        title: LocalizedStringResource(
          "Here's the answer", table: "Player", comment: "A hook's guess missed"),
        tone: .neutral, name: "guess")
  }

  static func of(_ result: LessonStepResult, step: LessonStep) -> LessonVerdict {
    if result.isSampleAnswer {
      return LessonVerdict(
        title: LocalizedStringResource(
          "Here's a good answer", table: "Player",
          comment: "\"I don't know yet\" shows a good answer"),
        tone: .neutral, name: "sampleAnswer")
    }

    if step.kind == .hook {
      return .guess(isRight: result.isCorrect)
    }

    // Counted neither way, so never read as wrong: main's `unchecked`.
    if !result.checked {
      return LessonVerdict(
        title: LocalizedStringResource(
          "Not checked this time", table: "Player",
          comment: "Verdict when the learner's answer wasn't checked this time."),
        tone: .neutral, name: "unchecked")
    }

    if result.isCorrect {
      return result.spelling == nil
        ? LessonVerdict(
          title: LocalizedStringResource(
            "Correct!", table: "Player", comment: "The answer was right"), tone: .right,
          name: "correct")
        : LessonVerdict(
          title: LocalizedStringResource(
            "Right, watch the spelling", table: "Player",
            comment: "A right typed answer with a typo"),
          tone: .right, name: "typo")
    }

    if let score = result.score, score > 0 {
      return LessonVerdict(
        title: LocalizedStringResource(
          "Almost there", table: "Player", comment: "A typed or spoken answer that was partly right"
        ),
        tone: .almost, name: "almost")
    }

    return .notQuite
  }
}

extension LessonStep {
  var isLanguageStep: Bool {
    if case .language = content { return true }
    return false
  }
}
