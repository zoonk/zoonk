import SwiftUI

struct ShownVerdict: Equatable {
  let step: LessonStep
  let answer: LessonAnswer?
  let result: LessonStepResult?
  let fixing: Bool
  /// What the learner sent on this conversation's turns, by the lesson's sentence for each.
  var sentReplies: [String: SentReply] = [:]

  init?(_ state: LessonPlayerState) {
    guard let step = state.currentStep else { return nil }

    if state.phase == .playing, state.isSelfCorrecting {
      self.init(step: step, answer: state.currentAnswer, result: nil, fixing: true)
    } else if state.phase == .feedback, let result = state.currentResult {
      if case .activity(let content) = step.content, content.practice != nil, !result.checked {
        return nil
      }
      if state.currentAnswer == .said { return nil }
      self.init(step: step, answer: state.currentAnswer, result: result, fixing: false)
    } else {
      return nil
    }
    sentReplies = state.sentReplies(in: step)
  }

  init(step: LessonStep, answer: LessonAnswer?, result: LessonStepResult?, fixing: Bool = false) {
    self.step = step
    self.answer = answer
    self.result = result
    self.fixing = fixing
  }

  var isSolution: Bool {
    if case .activity(let answer) = answer { return answer.kind == "revealed" }
    return false
  }

  var tone: VerdictTone { isSolution ? .neutral : verdict.tone }

  var verdict: LessonVerdict {
    result.map { .of($0, step: step) } ?? .notQuite
  }
}

enum BarAnswer: Equatable {
  case diff([VerdictDiff.Part])
  case text(String)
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
  static let answerLength = 120

  private static let sentenceKinds: Set<LessonStepKind> = [
    .fillBlank, .listening, .reading, .reply, .spokenAnswer, .typedAnswer,
  ]

  var correctAnswer: String? {
    if let correct = result?.correctAnswer { return correct }
    if case .typedAnswer(let content) = step.content { return content.sampleAnswer }
    return nil
  }

  /// How the right answer sounds, for a learner who can't read its script yet.
  var answerRomanization: String? {
    guard let correct = result?.correctAnswer, let exercise = builtExercise else { return nil }

    if let option = exercise.content.options?.first(where: { $0.text == correct }) {
      return option.romanization
    }

    if let sentence = exercise.sentence, sentence.sentence == correct {
      return sentence.romanization
    }

    if let word = exercise.word, word.word == correct { return word.romanization }
    return exercise.content.romanizations?[correct]
  }

  /// The exercise whose right answer is in the language, a covered line built from tiles included.
  private var builtExercise: LanguageExercise? {
    switch (step.content, answer) {
    case (.language(let exercise, _), _): exercise.kind == .listening ? nil : exercise
    case (.spokenAnswer(_, let line), .reading): line
    default: nil
    }
  }

  var explainSampleAnswer: String? {
    guard let result, !result.checked || result.isSampleAnswer else { return nil }
    return result.correctAnswer
  }

  private var written: String? {
    guard Self.sentenceKinds.contains(step.kind) else { return nil }

    if case .language(let exercise, _) = step.content, exercise.kind == .fillBlank,
      case .fillBlank(let answers) = answer
    {
      return LessonGrading.fillBlankSentence(exercise.content.template ?? "", answers: answers)
    }

    return result?.answerText
  }

  private var placedCorrections: [AnswerDiff.Part]? {
    guard let result, let written, !result.corrections.isEmpty else { return nil }
    return AnswerDiff.place(corrections: result.corrections, in: written)
  }

  /// The corrections the answer doesn't already show in the learner's own sentence.
  @MainActor
  func unplacedCorrections(answersOnCanvas: Bool) -> [LessonStepResult.Correction] {
    guard let result else { return [] }
    if case .diff = barAnswer(answersOnCanvas: answersOnCanvas), placedCorrections != nil {
      return []
    }
    return result.corrections
  }

  /// A line to say is on the screen itself, with what went wrong marked in it.
  var isLineOnScreen: Bool {
    guard case .spokenAnswer = step.content else { return false }
    if case .reading = answer { return false }
    if case .listening = answer { return false }
    return true
  }

  @MainActor
  func barAnswer(answersOnCanvas: Bool) -> BarAnswer? {
    guard let result, !fixing, !isSolution, !step.checksEachPair, !answersOnCanvas else {
      return nil
    }

    if result.isSampleAnswer || !result.checked {
      return correctAnswer.flatMap { $0.count <= Self.answerLength ? .text($0) : nil }
    }

    if result.isCorrect {
      return result.spelling.map { .text($0) }
    }

    if let placed = placedCorrections {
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

  var firstTry: LocalizedStringResource? {
    let label = LocalizedStringResource(
      "First try", table: "Player",
      comment: "Label beside the fraction of pairs or steps correct before any corrections.")
    guard case .activity(let content) = step.content else { return nil }
    return content.renderer?.firstTryCount != nil ? label : nil
  }

  var count: VerdictCount? {
    guard !fixing, let result, result.checked, !result.isCorrect else { return nil }
    if case .activity(let content) = step.content, case .activity(let answer) = answer {
      if let count = content.renderer?.firstTryCount { return count(content, answer) }
    }
    guard let points = result.keyPoints else { return nil }
    let right = points.filter(\.met).count
    return points.count > 1 && right < points.count ? (right, points.count) : nil
  }

  private typealias Choice = (id: String, text: String, reason: String, isCorrect: Bool)

  private var choices: [Choice] {
    switch step.content {
    case .check(let content):
      return content.options.map { ($0.id, $0.text, $0.reason, $0.isCorrect) }
    case .activity(let content):
      guard case .choice(_, let options, _, _) = content.check else { return [] }
      return options.map { ($0.id, $0.text, $0.reason, $0.isCorrect) }
    case .language(let exercise, _) where exercise.kind == .multipleChoice:
      return (exercise.content.options ?? []).map {
        ($0.id, $0.text, $0.feedback.trimmingCharacters(in: .whitespacesAndNewlines), $0.isCorrect)
      }
    default:
      return []
    }
  }

  private var picked: Choice? {
    let id: String? =
      switch answer {
      case .check(let optionId): optionId
      case .activity(let answer): answer.optionId
      case .multipleChoice(let selectedOptionId): selectedOptionId
      default: nil
      }
    return choices.first { $0.id == id }
  }

  var pickedText: String? { result?.answerText ?? picked?.text }

  /// A miss's feedback is about the learner's pick, so under the right answer it would read as false.
  var rightReason: String? {
    guard let result, result.checked, !result.isCorrect, picked != nil,
      let right = choices.first(where: \.isCorrect), right.text == result.correctAnswer,
      !right.reason.isEmpty, right.reason != result.feedback
    else { return nil }

    return right.reason
  }

  var keyPoints: [LessonStepResult.KeyPoint]? {
    guard let result, let points = result.keyPoints, !points.isEmpty else { return nil }
    guard result.feedback != nil, result.corrections.isEmpty else { return points }
    return points.allSatisfy(\.met) == result.isCorrect ? points : nil
  }

  var wordHints: WordHints? {
    guard case .language(_, let hints?) = step.content else { return nil }
    return hints
  }

  var canAskWhy: Bool {
    guard let result, case .typedAnswer = step.content else { return false }
    return result.checked && !result.isCorrect && !result.isSampleAnswer && result.answerText != nil
  }

  private var isBuiltLine: Bool {
    switch answer {
    case .reading, .reply, .listening: true
    default: false
    }
  }

  var alsoCorrect: String? {
    guard let result, result.isCorrect, result.checked, isBuiltLine else { return nil }
    return result.correctAnswer
  }

  /// Why an answer wasn't checked: a question checked a few times today, or a screen a fix changed
  /// after the learner started, which has no answer to show since they may still see the old one.
  /// A line built from tiles shows the right one alone: the learner just goes on.
  var uncheckedReason: LocalizedStringResource? {
    guard let result, !result.checked, !result.isSampleAnswer, !result.isDisputed,
      !result.waitsForTeacher, !isBuiltLine || result.correctAnswer == nil
    else {
      return nil
    }

    if result.correctAnswer == nil {
      return LocalizedStringResource(
        "This question was updated after you started, so this answer doesn’t count.",
        table: "Player",
        comment:
          "Under “Not checked this time”: we corrected this lesson question while the learner was in the lesson, so their answer isn't graded either way."
      )
    }

    return LocalizedStringResource(
      "This question was already checked a few times today, so this answer doesn’t count.",
      table: "Player",
      comment:
        "Under “Not checked this time”, over a sample answer the learner can compare theirs with.")
  }

  func reason(language: String?) -> (reason: String?, more: Bool) {
    if isSolution { return (result?.feedback, false) }
    guard let result, !fixing, result.checked || result.isSampleAnswer else { return (nil, false) }
    if result.isGuess { return (result.feedback, false) }
    // The note says what the learner just showed they know, or argues with another right line.
    if result.isCorrect, step.isLanguageStep || step.kind == .spokenAnswer { return (nil, false) }
    if result.checked, !result.isCorrect, case .activity(let content) = step.content,
      case .activity(let answer) = answer,
      let reason = content.renderer?.mistakeReason?(content, answer, result)
    {
      if content.template == "categorize" {
        return (reason, false)
      }
      return VerdictReason.of(reason, language: language)
    }
    if result.checked, case .activity(let content) = step.content,
      content.template == "formulaModel", content.practice != nil
    {
      return (result.feedback, false)
    }
    return VerdictReason.of(rightReason ?? result.feedback, language: language)
  }

  func reveals(_ answer: BarAnswer, language: String?) -> Bool {
    guard case .hook = step.content, case .text(let text) = answer,
      let reason = reason(language: language).reason, reason.hasPrefix(text)
    else { return false }
    let rest = reason.dropFirst(text.count)
    guard let first = rest.first else { return true }
    return ".!?。！？".contains(first)
      && (rest.count == 1 || rest.dropFirst().first?.isWhitespace == true)
  }
}

struct LessonBarVerdict: View {
  @Environment(\.activityRenderers) private var activityRenderers

  let shown: ShownVerdict
  let language: String?
  var visibleAnswer: String?
  var save: VerdictSave?
  var listenAgain = false
  var streak: Int?
  /// A wrong spoken take "I said it right" can take back.
  var dispute: SpokenTakeDispute?
  var explain: (() -> Void)?

  var body: some View {
    if let dispute, dispute.isDisputed || shown.result?.isDisputed == true {
      SpokenDisputedVerdict(dispute: dispute)
    } else {
      verdictBar
    }
  }

  private var verdictBar: some View {
    let count = shown.count
    let answer = shown.barAnswer(answersOnCanvas: answersOnCanvas)
    let revealed = answer.map { shown.reveals($0, language: language) } ?? false

    return VerdictBar(tone: shown.tone) {
      if !shown.isSolution {
        VerdictBarHeader(Text(shown.verdict.title)) {
          if let count {
            VerdictBarCount(right: count.right, total: count.total, spokenPrefix: shown.firstTry)
          }

          if let save {
            VerdictBarSave(save: save)
          } else if count == nil, let streak {
            VerdictBarStreak(count: streak)
          }
        } action: {
          if let dispute, shown.result?.isCorrect == false {
            SpokenDisputeAction(dispute: dispute)
          }
        }

      }

      if let answer, !revealed, !shown.isLineOnScreen,
        shown.result?.checked != true || answer != visibleAnswer.map(BarAnswer.text)
      {
        let line = answer.line
        VerdictBarAnswer(text: line.text, spoken: line.spoken, missing: answer.isMissing)

        if let romanization = shown.answerRomanization {
          Text(romanization)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .accessibilityHidden(true)
        }
      }

      if listenAgain {
        VerdictBarReason { Text(Self.listenAgainTitle) }
      } else if let unchecked = shown.uncheckedReason {
        VerdictBarReason { Text(unchecked) }
      } else if let reason = shown.reason(language: language).reason {
        VerdictBarReason(keepsAnswer: shown.isSolution || revealed) { LessonRichText(reason) }
      }

      if let explain {
        VerdictExplainRow(action: explain)
      }
    }
  }

  private var answersOnCanvas: Bool {
    shown.answersOnCanvas(activityRenderers)
  }

  private static var listenAgainTitle: LocalizedStringResource {
    LocalizedStringResource(
      "Listen again", table: "Player",
      comment: "Hint on the first miss while arranging words by ear")
  }

  @MainActor
  static func announcement(
    _ shown: ShownVerdict, language: String?, listenAgain: Bool = false, answersOnCanvas: Bool,
    comesBack: Bool
  ) -> String {
    let answer = shown.barAnswer(answersOnCanvas: answersOnCanvas).map {
      VerdictBarAnswer.spoken($0.line.spoken, missing: $0.isMissing)
    }
    let reason =
      shown.uncheckedReason.map { String(localized: $0) }
      ?? shown.reason(language: language).reason.map { LessonRichText.spoken($0) }
    let back =
      comesBack
      ? String(
        localized: "This question comes back at the end of the lesson", table: "Player") : nil

    let count = shown.count.map {
      [shown.firstTry, VerdictBarCount.label($0)].compactMap { $0.map { String(localized: $0) } }
        .joined(separator: " ")
    }
    let hint = listenAgain ? String(localized: listenAgainTitle) : nil
    return [
      shown.isSolution ? nil : String(localized: shown.verdict.title), count, hint, answer, reason,
      back,
    ].compactMap {
      $0
    }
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
  @MainActor
  func answersOnCanvas(_ renderers: ActivityRendererRegistry) -> Bool {
    guard case .activity(let content) = step.content else { return false }
    return renderers.renderer(for: content.template)?.answersOnCanvas == true
  }

  @MainActor
  func explains(
    language: String?, answersOnCanvas: Bool, boardMisses: Bool, hasRecap: Bool,
    canExplainAnswer: Bool
  ) -> Bool {
    guard let result, !fixing else { return false }

    let answer = barAnswer(answersOnCanvas: answersOnCanvas)
    let inlineSample = step.kind == .typedAnswer && result.isSampleAnswer
    let isLong =
      result.correctAnswer != nil && !result.isCorrect && !inlineSample
      && (answer == nil || answer?.isMissing == true)

    return [
      step.kind == .reply,
      reason(language: language).more,
      isLong,
      alsoCorrect != nil,
      !unplacedCorrections(answersOnCanvas: answersOnCanvas).isEmpty,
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
      boardMisses: LessonExplainView.boardSays(shown, renderers: renderers, work: work),
      hasRecap: state?.recap != nil, canExplainAnswer: services.help.contains(.explanations))
  }
}

struct LessonExplainView: View {
  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(ActivityWork.self) private var work: ActivityWork?

  let shown: ShownVerdict
  let store: LessonPlayerStore?
  let recap: LessonRecap?
  var notes: AnyView?

  private static let titleLength = 40

  private static func answerStyle(length: Int, titled: Bool) -> TypeStyle {
    if titled, length <= titleLength {
      return .pageTitle
    }

    return length <= ShownVerdict.answerLength ? .verdictAnswer : .passage
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      head

      if let spelling = shown.result?.spelling {
        FeedbackLine(
          message: LocalizedStringResource("Spelled: \(placeholder: .object)", table: "Player"),
          value: LessonRichText.typeset(spelling)
        )
        .typeStyle(.passage)
      }

      let corrections = shown.unplacedCorrections(answersOnCanvas: answersOnCanvas)
      if !corrections.isEmpty {
        DiffLines(
          lines: corrections.flatMap {
            [DiffLines.Line(.removed, $0.wrong), DiffLines.Line(.added, $0.right)]
          },
          added: Text("Correct answer", tableName: "Player"),
          removed: Text("Your answer", tableName: "Player"))
      }

      if let keyPoints = shown.keyPoints {
        LessonKeyPointsView(keyPoints: keyPoints)
      }

      let rightReason = shown.rightReason
      if let rightReason {
        LessonTextBlocks(rightReason)
          .typeStyle(.passage)
      }

      if let result = shown.result, result.checked || result.isSampleAnswer,
        let feedback = result.feedback,
        !feedback.isEmpty
      {
        if rightReason != nil, let picked = shown.pickedText {
          PickedAnswer(text: picked, reason: feedback)
        } else {
          LessonTextBlocks(feedback)
            .typeStyle(.passage)
        }
      }

      if case .language(let exercise, _) = shown.step.content, exercise.kind == .reply {
        ReplyExplanation(exercise: exercise, sent: shown.sentReplies)
      }

      boardMisses

      if let board = Self.board(shown, renderers: activityRenderers, work: work) {
        board
      }

      if let hints = shown.wordHints {
        LessonWordHints(hints: hints)
      }

      if shown.canAskWhy, let store, store.services.help.contains(.explanations) {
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

    if case .diff(let parts) = answer, let line = answer?.line {
      let style = Self.answerStyle(
        length: parts.reduce(0) { $0 + $1.text.utf16.count }, titled: false)
      AnswerDiffText(text: line.text)
        .typeStyle(style)
        .wholeWords(of: line.text, in: style)
        .accessibilityLabel(
          Text(
            verbatim: ([VerdictBarAnswer.spoken(line.spoken)]
              + VerdictBarAnswer.spokenChanges(line.text))
              .joined(separator: ". ")))
    } else if let result = shown.result, result.checked, !result.isCorrect,
      !result.isSampleAnswer, let right = shown.correctAnswer
    {
      LessonRichText(right)
        .typeStyle(Self.answerStyle(length: right.count, titled: true))
        .accessibilityLabel(Text(verbatim: VerdictBarAnswer.spoken(LessonRichText.spoken(right))))
    }

    if let alsoCorrect = shown.alsoCorrect {
      FeedbackLine.alsoCorrect(alsoCorrect)
        .typeStyle(.passage)
    }

    if let correct = shown.explainSampleAnswer {
      LessonTextBlocks(correct)
        .typeStyle(.passage)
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

  private var boardMisses: MatchMisses? {
    Self.boardMisses(shown, work: work)
  }

  /// Whether the board has words for Explain: a match board's misses, or what an activity's
  /// renderer says about its check.
  @MainActor
  static func boardSays(
    _ shown: ShownVerdict, renderers: ActivityRendererRegistry, work: ActivityWork?
  ) -> Bool {
    boardMisses(shown, work: work) != nil || board(shown, renderers: renderers, work: work) != nil
  }

  @MainActor
  static func board(
    _ shown: ShownVerdict, renderers: ActivityRendererRegistry, work: ActivityWork?
  ) -> AnyView? {
    guard case .activity(let content) = shown.step.content, let result = shown.result,
      result.checked, let renderer = renderers.renderer(for: content.template)
    else {
      return nil
    }

    let answer: ActivityAnswer? =
      if case .activity(let answer) = shown.answer { answer } else { nil }

    return renderer.explain(
      ActivityChecked(
        content: content, answer: answer, isCorrect: result.isCorrect, result: result, work: work))
  }

  @MainActor
  static func boardMisses(_ shown: ShownVerdict, work: ActivityWork?) -> MatchMisses? {
    switch shown.step.content {
    case .language(let exercise, _) where exercise.kind == .matchColumns:
      MatchColumnsMisses.view(exercise, work: work)
    case .activity(let content):
      content.renderer?.misses?(content, shown.answer)
    default:
      nil
    }
  }
}

private struct PickedAnswer: View {
  let text: String
  let reason: String

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("Your answer", tableName: "Player")
        .typeStyle(.body.weight(.medium))
        .foregroundStyle(.mutedForeground)
      LessonRichText(text)
        .typeStyle(.passage)
      LessonTextBlocks(reason)
        .typeStyle(.passage)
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
        .typeStyle(.body)
        .accessibilityLabel(Text(verbatim: Self.spoken(point)))
      }
    }
  }

  private static func spoken(_ point: LessonStepResult.KeyPoint) -> String {
    let text = LessonRichText.spoken(point.text)
    return point.met
      ? String(localized: "Stated: \(text)", table: "Player")
      : VerdictBarAnswer.spoken(text, missing: true)
  }
}

/// Written only on the learner's tap. After a failure or a refusal the button stays, so the learner
/// can ask again, as on main.
private struct LessonExplainAnswerView: View {
  @Environment(\.helpLimitWords) private var limitWords

  let step: LessonStep
  let store: LessonPlayerStore

  var body: some View {
    let state = store.explanations[step.id]

    if case .explained(let explanation) = state {
      VStack(alignment: .leading, spacing: 4) {
        Text(
          "Why that answer misses", tableName: "Player"
        )
        .typeStyle(.body.weight(.medium))
        .foregroundStyle(.mutedForeground)
        LessonTextBlocks(explanation)
          .typeStyle(.lessonContext)
      }
    } else {
      VStack(alignment: .leading, spacing: 8) {
        BusyButton(isBusy: state == .loading, icon: .explain) {
          Task { await store.explainAnswer() }
        } label: {
          Text(
            "Explain my answer", tableName: "Player")
        }
        .buttonStyle(.outline)

        switch state {
        case .failed:
          Text(Self.failedLine)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        case .refused(let refusal):
          if let limit = refusal.limit {
            HelpLimitNotice(limit: limit, kind: .explanations)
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
    case .refused(let refusal): refusal.limit.flatMap { limitWords?.said($0, .explanations) }
    default: nil
    }
  }

  private static var failedLine: String {
    String(
      localized: "We couldn’t explain it right now. Try again in a moment.", table: "Player")
  }
}

/// What a checked answer was. A hook's guess is never wrong.
struct LessonVerdict {
  let title: LocalizedStringResource
  let tone: VerdictTone
  let name: String
}

extension LessonVerdict {
  static let correct = LessonVerdict(
    title: LocalizedStringResource(
      "Correct!", table: "Player"), tone: .right,
    name: "correct")
  static let almost = LessonVerdict(
    title: LocalizedStringResource(
      "Almost there", table: "Player",
      comment: "[answer-verdict] Verdict on an answer that is almost right."
    ),
    tone: .almost, name: "almost")

  static let notQuite = LessonVerdict(
    title: LocalizedStringResource(
      "Not quite", table: "Player",
      comment:
        "Verdict on a wrong answer, said gently: not “almost right”, which is a separate verdict, and not “not this time”.\nMarks the learner's answer as wrong."
    ),
    tone: .wrong, name: "incorrect")

  static func guess(isRight: Bool) -> LessonVerdict {
    isRight
      ? LessonVerdict(
        title: LocalizedStringResource(
          "Good guess!", table: "Player"),
        tone: .right, name: "guessRight")
      : LessonVerdict(
        title: LocalizedStringResource(
          "Here’s the answer", table: "Player"),
        tone: .neutral, name: "guess")
  }

  static func of(_ result: LessonStepResult, step: LessonStep) -> LessonVerdict {
    if result.isSampleAnswer {
      return LessonVerdict(
        title: LocalizedStringResource(
          "Here’s a good answer", table: "Player"),
        tone: .neutral, name: "sampleAnswer")
    }

    if step.kind == .hook || (result.isGuess && !result.isCorrect) {
      return .guess(isRight: result.isCorrect)
    }

    if result.isDisputed {
      return LessonVerdict(title: SpokenTakeDispute.notCounted, tone: .neutral, name: "notCounted")
    }

    if result.waitsForTeacher, let waiting = LessonAppViews.waitingVerdict {
      return waiting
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
        ? .correct
        : LessonVerdict(
          title: LocalizedStringResource(
            "Right, watch the spelling", table: "Player"),
          tone: .right, name: "typo")
    }

    if let score = result.score, score > 0 {
      return .almost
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

struct PracticeAssessment {
  let verdict: LessonVerdict
  let points: [String]

  init?(sketch: ActivityAnswer?) {
    guard
      let note = try? sketch?.value["assessment"]?.decode(
        as: Components.Schemas.SketchAssessment.self)
    else { return nil }
    verdict = note.right ? .correct : .almost
    switch note.subject {
    case .drawing, .unrecognized: points = note.points
    case .blank: points = [String(localized: "The page looks blank.", table: "Player")]
    case .unreadable:
      points = [
        String(localized: "The drawing is hard to see. Try a clearer photo.", table: "Player")
      ]
    case .unrelated:
      points = [
        String(localized: "This doesn’t look like the drawing in the task.", table: "Player")
      ]
    }
  }

  @MainActor func band(
    content: ActivityStepContent, arrives: Bool = true, next: @escaping () -> Void
  ) -> BarBand {
    BarBand(tone: verdict.tone, arrives: arrives) {
      PracticeVerdictView(assessment: self, content: content, next: next)
    }
  }
}

private struct PracticeVerdictView: View {
  let assessment: PracticeAssessment
  let content: ActivityStepContent
  let next: () -> Void
  @State private var explaining = false

  var body: some View {
    VerdictBar(tone: assessment.verdict.tone) {
      VerdictBarHeader(Text(assessment.verdict.title))
      ForEach(assessment.points.indices, id: \.self) { index in
        VerdictBarReason { Text(verbatim: assessment.points[index]) }
      }
      VerdictExplainRow { explaining = true }
    }
    .presentsSheet(isPresented: $explaining) {
      VerdictExplainSheet(close: { explaining = false }) {
        LessonQuestionText(text: content.prompt)
        ForEach(assessment.points.indices, id: \.self) { index in
          Text(verbatim: assessment.points[index]).typeStyle(.reading)
        }
        if let explanation = content.check.explanation {
          LessonRichText(explanation).typeStyle(.lessonText)
        }
      } bar: {
        StepBackButton(label: Text("Previous screen", tableName: "Player")) { explaining = false }
        Button {
          explaining = false
          next()
        } label: {
          Text("Continue", tableName: "Player")
        }
        .keyboardShortcut(.defaultAction).buttonStyle(.mainAction).barMainAction()
      }
    }
  }
}
