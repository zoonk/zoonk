import SwiftUI

struct ShownVerdict: Equatable {
  let step: LessonStep
  let answer: LessonAnswer?
  let result: LessonStepResult?
  let fixing: Bool
  /// What the learner sent on this conversation's turns, by the lesson's sentence for each.
  var sentReplies: [String: String] = [:]

  init?(_ state: LessonPlayerState, team: [String] = []) {
    guard let step = state.currentStep else { return nil }

    if case .challenge(let content) = step.content {
      guard case .result(let choice, _) = state.challengeProgress else { return nil }
      var result = LessonStepResult(
        isCorrect: choice.verdict == .right, answerText: content.named(choice.text, names: team),
        correctAnswer: choice.note.example.map { content.named($0, names: team) },
        feedback: content.named(choice.note.text, names: team))
      if choice.verdict == .almost { result.score = 0.5 }
      self.init(step: step, answer: state.currentAnswer, result: result)
      return
    }

    if state.phase == .playing, state.isSelfCorrecting {
      self.init(step: step, answer: state.currentAnswer, result: nil, fixing: true)
    } else if state.phase == .feedback, let result = state.currentResult {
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

    if let correct = correctAnswer, step.kind == .challenge || correct.count <= Self.answerLength {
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
    return [ActivityRenderer.matchPairs.template, ActivityRenderer.stepSolver.template]
      .contains(content.template) ? label : nil
  }

  var count: VerdictCount? {
    guard !fixing, let result, result.checked, !result.isCorrect else { return nil }
    if case .activity(let content) = step.content, case .activity(let answer) = answer {
      if content.template == ActivityRenderer.matchPairs.template {
        return MatchPairs.firstTryCount(content, answer: answer)
      }
      if content.template == ActivityRenderer.stepSolver.template,
        let fields = try? content.fields(as: StepSolverFields.self),
        let picks = answer.pairs, fields.steps.allSatisfy({ picks[$0.id] != nil })
      {
        let right = fields.steps.count { picks[$0.id] == $0.correct?.id }
        let total = fields.steps.count
        return total > 1 && right < total ? (right, total) : nil
      }
    }
    if case .activity(let content) = step.content,
      content.template == ActivityRenderer.timeline.template,
      case .activity(let answer) = answer, answer.kind == "timeline" || answer.kind == "order",
      let fields = try? content.fields(as: TimelineFields.self)
    {
      let events = fields.trackEvents(placements: [], answer: answer, isChecked: true)
      return (events.filter { $0.isRight == true }.count, events.count)
    }
    guard let points = result.keyPoints else { return nil }
    let right = points.filter(\.met).count
    return points.count > 1 && right < points.count ? (right, points.count) : nil
  }

  var pickedText: String? {
    if let text = result?.answerText { return text }
    guard case .activity(let content) = step.content, case .activity(let answer) = answer,
      case .choice(_, let options, _, _) = content.check
    else { return nil }
    return options.first { $0.id == answer.optionId }?.text
  }

  var rightReason: String? {
    guard let result, result.checked, !result.isCorrect, case .activity(let content) = step.content,
      case .choice(_, let options, _, _) = content.check,
      let right = options.first(where: \.isCorrect), right.text == result.correctAnswer,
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

  var alsoCorrect: String? {
    guard let result, result.isCorrect, result.checked else { return nil }

    switch answer {
    case .reading, .reply, .listening: return result.correctAnswer
    default: return nil
    }
  }

  /// Why an answer wasn't checked: a question checked a few times today, or a screen a fix changed
  /// after the learner started, which has no answer to show since they may still see the old one.
  /// A reply shows its right reply alone: the learner just goes on.
  var uncheckedReason: LocalizedStringResource? {
    guard let result, !result.checked, !result.isSampleAnswer, !result.isDisputed,
      step.kind != .reply || result.correctAnswer == nil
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
    if step.kind == .challenge { return (result.feedback, false) }
    // The lesson's reason explains its own reply; beside another right one it reads in Explain.
    if step.kind == .reply, result.isCorrect, result.correctAnswer != nil { return (nil, false) }
    if result.checked, !result.isCorrect, case .activity(let content) = step.content,
      content.template == ActivityRenderer.categorize.template,
      let fields = try? content.fields(as: CategorizeFields.self),
      case .assignment(let expected) = fields.expected, case .activity(let answer) = answer,
      let pairs = answer.pairs,
      let missed = fields.items.first(where: { pairs[$0.id] != expected[$0.id] })
    {
      return VerdictReason.of(missed.why, language: language)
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
    } else if let outcome = shown.situationOutcome {
      SituationOutcomeBar(outcome: outcome)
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

      if let answer, !revealed,
        shown.result?.checked != true || answer != visibleAnswer.map(BarAnswer.text)
      {
        let line = answer.line
        VerdictBarAnswer(text: line.text, spoken: line.spoken, missing: answer.isMissing)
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
    if let outcome = shown.situationOutcome {
      return outcome.spoken
    }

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
    guard let result, !fixing, !step.isSituation else { return false }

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
      hasRecap: state?.recap != nil, canExplainAnswer: true)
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

      if let rightReason = shown.rightReason {
        LessonTextBlocks(rightReason)
          .typeStyle(.passage)
        if let picked = shown.pickedText {
          LabeledText(label: Text("Your answer", tableName: "Player"), text: picked)
        }
      }

      if let result = shown.result, result.checked || result.isSampleAnswer,
        let feedback = result.feedback,
        !feedback.isEmpty
      {
        LessonTextBlocks(feedback)
          .typeStyle(.passage)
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
      FeedbackLine(
        message: LocalizedStringResource(
          "Also correct: \(placeholder: .object)", table: "Player",
          comment: "The lesson's version of a sentence the learner got right in another order."),
        value: LessonRichText.typeset(alsoCorrect)
      )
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
      ActivityChecked(content: content, answer: answer, isCorrect: result.isCorrect, work: work))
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

    // A situation's move is never right or wrong, as main's `guess` verdict for it.
    if step.isSituation {
      return .guess(isRight: false)
    }

    if step.kind == .hook {
      return .guess(isRight: result.isCorrect)
    }

    if result.isDisputed {
      return LessonVerdict(title: SpokenTakeDispute.notCounted, tone: .neutral, name: "notCounted")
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
            "Correct!", table: "Player"), tone: .right,
          name: "correct")
        : LessonVerdict(
          title: LocalizedStringResource(
            "Right, watch the spelling", table: "Player"),
          tone: .right, name: "typo")
    }

    if let score = result.score, score > 0 {
      return LessonVerdict(
        title: LocalizedStringResource(
          "Almost there", table: "Player",
          comment: "[answer-verdict] Verdict on an answer that is almost right."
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

/// Main's `SituationOutcome`: a situation's move has no verdict. The band says what the move
/// causes, and a quoted consequence shows the lesson's sentence with its source and what it decides.
/// A picked option stays marked on the screen above, so only a move made with another control is
/// named again here.
struct SituationOutcome: Equatable {
  let echo: String?
  let text: String?
  let quote: HookContent.Consequence.Quote?

  @MainActor
  var spoken: String {
    [
      echo.map { LessonRichText.spoken($0) }, text.map { LessonRichText.spoken($0) },
      quote.map { SourcedQuote.spoken(text: $0.text, source: $0.source, limit: $0.limit) },
    ]
    .compactMap(\.self).joinedSentences()
  }
}

extension ShownVerdict {
  var situationOutcome: SituationOutcome? {
    guard step.isSituation, let result, !fixing else { return nil }

    let consequence: HookContent.Consequence? =
      if case .hook(let hook) = step.content, case .hookGuess(let optionId) = answer {
        hook.options?.first { $0.id == optionId }?.consequence
      } else {
        nil
      }

    let picked =
      switch answer {
      case .hookGuess: true
      case .activity(let move): move.optionId != nil
      default: false
      }

    return SituationOutcome(
      echo: picked ? nil : result.answerText, text: consequence?.text ?? result.feedback,
      quote: consequence?.quote)
  }
}

private struct SituationOutcomeBar: View {
  let outcome: SituationOutcome

  var body: some View {
    VerdictBar(tone: .neutral) {
      if let echo = outcome.echo {
        LessonRichText(echo)
          .typeStyle(.verdictWord)
          .foregroundStyle(VerdictTone.neutral.words)
      }

      if let text = outcome.text {
        VerdictBarReason { LessonRichText(text) }
      }

      if let quote = outcome.quote {
        SourcedQuote(text: quote.text, source: quote.source, limit: quote.limit)
          .padding(.top, 12)
      }
    }
  }
}
