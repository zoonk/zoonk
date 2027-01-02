import Foundation

/// Network work happens outside and reports back through its methods.
public struct LessonPlayerEngine<CompletionSummary: Equatable & Sendable>: Equatable, Sendable {
  public enum Phase: Hashable, Sendable {
    case playing
    case checking
    case feedback
    /// Nothing is left to play: the lesson map shows before the lesson is saved.
    case map
    case completed
  }

  public enum Run: Hashable, Sendable {
    case idle
    case started(runId: String)
    case refused(LessonRunRefusal)
  }

  public enum Notice: Hashable, Sendable {
    /// An answer never reached the server, so the lesson came back to its screen.
    case answerNotSaved
    /// A question left out because its picture never came is back, since the picture came.
    case pictureReady
    /// "Skip writing questions today" left the lesson's writing out; "Turn back on" puts it back.
    case writingSkipped
    /// "I can't talk now" left out the spoken screens nobody can listen to instead; "Turn back on"
    /// puts them back.
    case speakingSkipped
  }

  public struct Completion: Equatable, Sendable {
    public enum Status: Hashable, Sendable {
      /// Every screen was answered in an earlier sitting: Finish saves it.
      case ready
      case saving
      case saved
      case failed
    }

    public var status: Status
    public var saveFailures = 0
    public var summary: CompletionSummary?
    /// "I already know this" passed every check and skipped the rest.
    public var testedOut = false
  }

  public struct QuickCheck: Hashable, Sendable {
    public var missed = false
    public let returnPosition: Int
    public let returnQueue: [String]
  }

  public struct Miss: Hashable, Sendable {
    public let stepId: String
    public let skillId: String?
  }

  /// Where the learner was before a skip with a notice, and the screens it left out.
  public struct SkipRestore: Hashable, Sendable {
    public let notice: Notice
    public let position: Int
    public let queue: [String]
    public let leftOut: [String]
  }

  public struct PendingCheck: Hashable, Sendable {
    public let stepId: String
    public let answer: LessonAnswer
    public let attemptId: String
  }

  public struct Attempt: Hashable, Sendable {
    public let answer: LessonAnswer?
    public var result: LessonStepResult
    public let round: Int
  }

  public let lessonId: String
  public private(set) var steps: [String: LessonStep]
  public let lessonOrder: [String]
  /// The screens of earlier lessons this one opens with. The learner plays them like any other, and
  /// they count for nothing here: no score, streak, place or progress.
  public private(set) var openerIds: [String]
  public let hasMap: Bool
  /// Nil outside a language lesson, whose missed lines come back at its end.
  public let targetLanguage: String?
  public private(set) var queue: [String]
  public private(set) var position = 0
  public private(set) var phase: Phase
  public private(set) var run = Run.idle
  public private(set) var answers: [String: LessonAnswer] = [:]
  /// Moves on wherever a screen starts over (a checked attempt coming back, the lesson loading
  /// again), so what the learner did on its canvas (`ActivityWork`) lasts exactly as long as the
  /// answer; moving between screens never clears either.
  public private(set) var rounds: [String: Int] = [:]
  public private(set) var results: [String: LessonStepResult] = [:]
  /// The first verdict on each answerable screen, which is what the lesson counts.
  public private(set) var firstVerdicts: [String: Bool] = [:]
  private var firstVerdictAttemptIds: [String: String] = [:]
  public private(set) var answerOrder: [String] = []
  /// Questions already sent to the end of the lesson once.
  public private(set) var retried: Set<String> = []
  /// A question's attempt from before its retry started over, which its earlier copy still shows.
  private var firstAttempts: [String: Attempt] = [:]
  /// The lesson's screens before the furthest one shown, which stay finished when Previous goes
  /// back over them.
  private var passed: Set<String> = []
  /// Language answers that already had their one chance to self-correct, until their screen starts
  /// over.
  public private(set) var selfCorrected: Set<String> = []
  /// How many parts of a worked example are shown.
  public private(set) var revealed: [String: Int] = [:]
  /// Screens that can't be played after all (a question about a picture that never came, a spoken
  /// screen nobody can say or listen to now). Never sent: the server doesn't need them.
  public private(set) var unavailableStepIds: [String] = []
  /// Writing left out of this run, without a verdict ("I don't know yet", "Skip writing questions
  /// today").
  public private(set) var skippedWritingStepIds: [String] = []
  /// The writing left out that the lesson's completion names.
  public var skippedOwnWritingStepIds: [String] {
    skippedWritingStepIds.filter { !openerIds.contains($0) }
  }
  /// Screens this build can't play, which the learner passes with Continue. Sent with the lesson's
  /// completion, so the server finishes it without them.
  public var unplayableStepIds: [String] {
    lessonOrder.filter { steps[$0]?.kind == .unsupported }
  }
  public private(set) var skipRestore: SkipRestore?
  /// Questions answered after "Explain first" or a hint, so memory rates them as helped.
  public private(set) var helped: Set<String> = []
  public private(set) var misses: [Miss] = []
  public private(set) var quickCheck: QuickCheck?
  /// Hyperdrive never carries over from another day.
  public private(set) var hyperdriveStart = LessonHyperdriveStart.none
  public private(set) var carriedStepIds: Set<String> = []
  /// A line about the screen in view; it lasts as long as the screen, through its verdict.
  public private(set) var notice: Notice?
  /// A wrong language answer the learner built stays for one more try, while its verdict shows. A
  /// try on a tool that didn't work stays too, as often as it takes, and never counts.
  public private(set) var missedTry: LessonStepResult?
  public var isSelfCorrecting: Bool { missedTry != nil }
  /// After a finish the server refused: each screen it's missing, with why, until it's answered.
  /// Nil otherwise.
  private var recovery: [String: Notice]?
  /// A server-graded answer sent without a verdict keeps its attempt id while it's unchanged, so
  /// sending it again after a lost reply replays the saved verdict instead of grading it twice.
  private var pendingCheck: PendingCheck?
  public private(set) var checkFailed = false
  /// Back on an answered screen with Previous: it shows its result again.
  public private(set) var reviewing = false
  public private(set) var completion: Completion?
  /// Grows each time the screens' words change alphabet, so the open screen is drawn anew.
  public private(set) var wordsVersion = 0
  public private(set) var stepStartedAt: Date

  public init(
    lessonId: String, steps lessonSteps: [LessonStep], openers: [LessonStep] = [],
    hasMap: Bool = false, targetLanguage: String? = nil, now: Date = .now
  ) {
    self.lessonId = lessonId
    self.targetLanguage = targetLanguage
    steps = Dictionary(
      (lessonSteps + openers).map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
    lessonOrder = lessonSteps.map(\.id)
    openerIds = openers.map(\.id)
    self.hasMap = hasMap
    queue = openerIds + lessonOrder
    phase = lessonOrder.isEmpty ? .completed : .playing
    completion = lessonOrder.isEmpty ? Completion(status: .ready) : nil
    stepStartedAt = now
  }

  private var enteredPractice: Set<String> = []
  public private(set) var drafts: [String: PracticeDraft] = [:]
  public private(set) var practicingAgain = false
  /// Explanations whose drawing or tool already did its thing.
  private var played: Set<String> = []
  private var retry: LessonPlace.Retry?
  /// Where the learner left a screen half done, until they're back on it.
  private var halfDone: LessonPlace?

  public mutating func keepRetry(from place: LessonPlace) {
    if let saved = place.retry, saved.revision > (retry?.revision ?? 0) { retry = saved }
  }

  public var practiceView: LessonPlace.PracticeView? {
    guard let step = currentStep, step.practice != nil else { return nil }
    if phase == .feedback { return .debrief }
    return practicingAgain || isSecondTry || enteredPractice.contains(step.id)
      || !showsPracticeFirst(step) ? .exercise : .bridge
  }

  /// The view a place keeps: a drawn lesson's endings keep what was tapped, as a practice does.
  private var keptView: LessonPlace.PracticeView? {
    guard let step = currentStep, step.drawnBoard != nil else { return practiceView }
    return results[step.id] == nil ? .exercise : nil
  }

  public func hasPlayed(_ stepId: String) -> Bool {
    played.contains(stepId) || passed.contains(stepId)
  }

  public mutating func play(_ stepId: String) {
    guard !played.contains(stepId) else { return }
    played.insert(stepId)
    misses = []
  }

  /// It counts against nobody's score: it only says when the learner could use help.
  public mutating func missTry(_ stepId: String) {
    misses.append(Miss(stepId: stepId, skillId: steps[stepId]?.skillId))
  }

  /// Whether a practice has something to watch or read before the work.
  private func showsPracticeFirst(_ step: LessonStep) -> Bool {
    if case .activity(let content) = step.content {
      content.isShownFirst(in: steps.values)
    } else {
      false
    }
  }

  public mutating func startPractice(draft: PracticeDraft? = nil, now: Date = .now) {
    guard let step = currentStep, step.practice != nil || step.drawnBoard != nil,
      phase == .playing
    else { return }
    enteredPractice.insert(step.id)
    stepStartedAt = now
    if let draft {
      drafts[step.id] = draft
      answers[step.id] =
        step.handsOn?.answersOnTouch == true ? nil : draft.answer.map(LessonAnswer.activity)
      revealed[step.id] = min(step.practice?.hints.count ?? 0, draft.shown)
      if draft.shown > 0 { usedHint(on: step.id) }
    }
  }

  public mutating func repeatPractice(round: Int) {
    guard let id = currentStep?.id, practiceView == .debrief else { return }
    var initial: ActivityAnswer?
    if case .activity(let content) = currentStep?.content,
      case .activity(let previous) = showingAttemptInView().currentAnswer
    {
      initial = content.tool?.retry(previous)
    }
    practicingAgain = true
    rounds[id] = round
    answers[id] = initial.map(LessonAnswer.activity)
    results[id] = nil
    revealed[id] = nil
    phase = .playing
    reviewing = true
    drafts[id] = nil
    let saved = retry?.stepId == id && retry?.round == (isSecondTry ? 1 : 0)
    startPractice(draft: saved ? retry?.draft : nil)
  }

  public mutating func replacePracticeResult(
    _ answer: LessonAnswer, result: LessonStepResult, round: Int
  ) {
    guard let step = currentStep, step.practice != nil, phase == .feedback else { return }
    let id = step.id
    retry = .init(
      draft: nil, revision: (retry?.revision ?? 0) + 1, round: isSecondTry ? 1 : 0, stepId: id)
    if firstAttempts[id] != nil, isEarlierCopy(position) {
      firstAttempts[id] = Attempt(answer: answer, result: result, round: round)
    } else {
      if result.isCorrect, let later = queue.lastIndex(of: id), later > position {
        queue.remove(at: later)
      }
      rounds[id] = round
      answers[id] = answer
      results[id] = result
    }
  }

  public mutating func nextHint() {
    guard let step = currentStep, let practice = step.practice, practiceView == .exercise,
      phase == .playing, revealed[step.id, default: 0] < practice.hints.count
    else { return }
    revealed[step.id, default: 0] += 1
    usedHint(on: step.id)
    editPractice()
  }

  public mutating func editPractice(work: [String: String]? = nil) {
    guard keptView == .exercise, phase == .playing, let id = currentStep?.id
    else { return }
    let prior = drafts[id]
    let answer: ActivityAnswer? = if case .activity(let value) = answers[id] { value } else { nil }
    guard answer?.kind != "revealed",
      let draft = PracticeDraft(
        answer: answer, revision: (prior?.revision ?? 0) + 1,
        shown: revealed[id] ?? 0, work: work ?? prior?.work ?? [:])
    else { return }
    drafts[id] = draft
    if practicingAgain {
      retry = .init(
        draft: draft, revision: (retry?.revision ?? 0) + 1, round: isSecondTry ? 1 : 0,
        stepId: id)
    }
  }

  public var currentStep: LessonStep? {
    position < queue.count ? steps[queue[position]] : nil
  }

  public var currentAnswer: LessonAnswer? {
    currentStep.flatMap { answers[$0.id] }
  }

  public var currentResult: LessonStepResult? {
    currentStep.flatMap { results[$0.id] }
  }

  /// Mirrors main's tutor context: a checked answer is what a question is about once its result
  /// shows. A hook's guess only reveals the answer.
  public var answerInView: LessonAnswer? {
    guard phase == .feedback, currentResult != nil, let answer = currentAnswer else {
      return nil
    }

    if case .hookGuess = answer {
      return nil
    }

    return answer
  }

  /// What the learner sent on the turns of `step`'s conversation this device saw them get right,
  /// keyed by the lesson's sentence for each turn, so the chat shows their own reply instead.
  public func sentReplies(in step: LessonStep) -> [String: SentReply] {
    guard case .language(let current, _) = step.content, current.kind == .reply,
      let partner = current.content.partner
    else { return [:] }

    var sent: [String: SentReply] = [:]
    for (id, turn) in steps {
      guard results[id]?.isCorrect == true, let answer = answers[id],
        case .language(let exercise, _) = turn.content, exercise.content.partner == partner,
        let sentence = exercise.sentence,
        let reply = LessonGrading.sentReply(exercise, answer: answer)
      else { continue }
      sent[sentence.sentence] = reply
    }

    return sent
  }

  public var runId: String? {
    if case .started(let runId) = run {
      return runId
    }

    return nil
  }

  private var isRefused: Bool {
    if case .refused = run {
      return true
    }

    return false
  }

  /// Previous is on every screen after the first, its result and the map included, not during
  /// "I know this". An earlier copy of a question with no attempt to show would ask it again, which
  /// its retry does, so Previous never returns to one.
  public var canGoBack: Bool {
    guard phase == .playing || phase == .feedback || phase == .map,
      quickCheck == nil, !isRefused
    else {
      return false
    }

    if practicingAgain
      || (practiceView == .exercise && !isSecondTry && currentStep.map(showsPracticeFirst) == true)
    {
      return true
    }
    return position > 0 && (hasAttempt(at: position - 1) || !isEarlierCopy(position - 1))
  }

  /// A screen's verdict when it counts: a hook's guess is never wrong, and "I don't know yet" and an
  /// answer that wasn't checked have none.
  public func countedVerdict(_ stepId: String) -> Bool? {
    guard let result = results[stepId], steps[stepId]?.kind != .hook, !result.isSampleAnswer,
      result.checked
    else {
      return nil
    }

    return result.isCorrect
  }

  /// The opening guess with nothing picked: its main button is "I don't know yet", which reveals the
  /// answer; a pick makes it "See answer".
  public var revealsWithoutGuess: Bool {
    guard phase == .playing, let step = currentStep, case .hook(let hook) = step.content,
      hook.asksGuess
    else {
      return false
    }

    return answers[step.id] == nil
  }

  /// "I already know this" ends on the result: a learner who passed every check skips the map.
  private var endsWithMap: Bool {
    hasMap && quickCheck == nil
  }

  public var progress: Double {
    guard !queue.isEmpty else {
      return 1
    }

    let done = segments.filter { ![.ahead, .current, .returns].contains($0) }.count
    return Double(done) / Double(segments.count)
  }

  /// Main's `getSegments`: each screen shows what the run has, wherever the learner is: a first
  /// copy its first verdict, a later copy its own. The position only marks the screen in view.
  public var segments: [TaskSegment] {
    let screens: [TaskSegment] = queue.indices.map { index in
      if index == position, phase == .playing || phase == .checking {
        return .current
      }

      let id = queue[index]
      let isFirstCopy = queue.firstIndex(of: id) == index

      if index > position, phase != .completed, !hasRunAnswer(index), !wasPassed(index),
        continueStopsAt(index)
      {
        return isFirstCopy ? .ahead : .returns
      }

      let verdict = isFirstCopy ? firstVerdicts[id] : results[id]?.isCorrect
      let shown = isFirstCopy ? (firstAttempts[id]?.result ?? results[id]) : results[id]

      let answer = isFirstCopy ? firstAttempts[id]?.answer ?? answers[id] : answers[id]
      if case .activity(let activity) = answer, activity.kind == "revealed" { return .done }
      if shown?.checked == false { return .done }

      return switch verdict {
      case true?: .right
      case false?: (shown?.score ?? 0) > 0 ? .almost : .wrong
      case nil: .done
      }
    }

    let expanded = screens.enumerated().flatMap { index, segment -> [TaskSegment] in
      let id = queue[index]
      if let situations = situationSegments(id, segment) { return situations }
      guard steps[id]?.practice != nil, queue.firstIndex(of: id) == index else { return [segment] }
      let exercise = exerciseSegments(id, segment)
      guard steps[id].map(showsPracticeFirst) == true else { return exercise }
      switch segment {
      case .ahead: return [.ahead] + exercise
      case .current where practiceView == .bridge: return [.current] + exercise.map { _ in .ahead }
      default: return [.done] + exercise
      }
    }
    return endsWithMap ? expanded + [mapSegment] : expanded
  }

  /// Each situation of a drawn lesson's last question is a question of its own, so it has a segment
  /// of its own, judged by its first tap. Nil on any other screen.
  private func situationSegments(_ id: String, _ segment: TaskSegment) -> [TaskSegment]? {
    guard case .activity(let content) = steps[id]?.content, let board = content.drawn,
      let fields = try? content.fields(as: CategorizeFields.self)
    else { return nil }

    let placing = DrawnPlacing(
      board, fields: fields, saved: drafts[id]?.work[DrawnPlacing.draftKey])
    let sent = sentTaps(on: id)
    let isCurrent = segment == .current
    let taps = sent ?? (isCurrent ? placing.firstTaps : [:])
    let landed = sent == nil ? placing.landed : placing.situations.count

    return placing.situations.enumerated().map { index, situation in
      if segment != .ahead, index < landed, let tap = taps[situation.id] {
        return tap == situation.groupId ? .right : .wrong
      }
      return isCurrent && index > landed ? .ahead : segment
    }
  }

  /// The work is one segment and its result lands on it, and a set played on an instrument one for
  /// each of its parts.
  private func exerciseSegments(_ id: String, _ segment: TaskSegment) -> [TaskSegment] {
    guard case .activity(let content) = steps[id]?.content, let score = content.score else {
      return [segment]
    }

    guard segment == .current else { return score.parts.map { _ in segment } }
    let kept = drafts[id]?.work[PlayWork.draftKey].flatMap {
      try? JSONDecoder().decode(PlayWork.self, from: Data($0.utf8))
    }
    return .parts(score.parts.count, current: kept?.part ?? 0)
  }

  /// A retry or a quick check starts its screen over, so only a first copy keeps the run's answer.
  private func hasRunAnswer(_ index: Int) -> Bool {
    let id = queue[index]
    return quickCheck == nil && queue.firstIndex(of: id) == index
      && (results[id] != nil || firstVerdicts[id] != nil)
  }

  /// Main's `wasPassed`: a screen Previous went back over, or a retry answered before going back,
  /// is still finished.
  private func wasPassed(_ index: Int) -> Bool {
    let id = queue[index]
    guard quickCheck == nil else {
      return false
    }

    return queue.firstIndex(of: id) == index
      ? passed.contains(id) : firstAttempts[id] != nil && results[id] != nil
  }

  /// After a refused finish, Continue stops only at what the run still needs, except through
  /// "I know this", whose every check counts.
  private func continueStopsAt(_ index: Int) -> Bool {
    recovery == nil || quickCheck != nil || isStillNeeded(index)
  }

  /// An answerable screen without a result, or a question that came back.
  private func isStillNeeded(_ index: Int) -> Bool {
    let id = queue[index]
    return (steps[id]?.isAnswerable == true && results[id] == nil)
      || queue.firstIndex(of: id) != index
  }

  private var mapSegment: TaskSegment {
    switch phase {
    case .map: .current
    case .completed: .done
    default: .ahead
    }
  }

  /// A drawn board asks about several things on one screen, so each of its first taps counts.
  public var score: (correct: Int, answered: Int) {
    firstVerdicts.filter { !openerIds.contains($0.key) }.reduce(into: (correct: 0, answered: 0)) {
      score, verdict in
      let taps = firstTaps(on: verdict.key) ?? (correct: verdict.value ? 1 : 0, asked: 1)
      score.correct += taps.correct
      score.answered += taps.asked
    }
  }

  private func firstTaps(on id: String) -> (correct: Int, asked: Int)? {
    guard case .activity(let content) = steps[id]?.content, content.drawn != nil,
      let pairs = sentTaps(on: id),
      let fields = try? content.fields(as: CategorizeFields.self)
    else { return nil }

    return (fields.items.filter { pairs[$0.id] == $0.groupId }.count, fields.items.count)
  }

  private func sentTaps(on id: String) -> [String: String]? {
    guard case .activity(let answer) = answers[id] else { return nil }
    return answer.pairs
  }

  public var quickCheckProgress: (current: Int, total: Int)? {
    quickCheck.map { _ in (position + 1, queue.count) }
  }

  /// "I already know this" on an explanation, while some check isn't answered right yet.
  public var canKnowThis: Bool {
    phase == .playing && quickCheck == nil && !isRefused && currentStep?.kind == .explanation
      && !quickCheckQueue.isEmpty
  }

  /// The "…" menu's "Skip writing questions today", on a written answer that's still open.
  public var canSkipWriting: Bool {
    guard phase == .playing, let step = currentStep, step.isWriting else {
      return false
    }

    return answers[step.id] == nil
  }

  /// "Explain first" on a question that comes before its explanation. An opener's was in its own
  /// lesson, so what follows it here explains something else.
  public var canExplainFirst: Bool {
    guard phase == .playing, quickCheck == nil, !isRefused, let step = currentStep,
      step.isQuestion, answers[step.id] == nil, !openerIds.contains(step.id)
    else {
      return false
    }

    return !explanationsAfterCurrent.isEmpty
  }

  /// By the rule the server scores with. Nil for a wrong answer, a repeat, a second try or a streak
  /// under three.
  public func hyperdriveStreak(for stepId: String) -> Int? {
    guard queue.firstIndex(of: stepId) == position else {
      return nil
    }

    var streak = hyperdriveStart.streak

    for id in answerOrder where !carriedStepIds.contains(id) && !openerIds.contains(id) {
      guard let isCorrect = firstVerdicts[id] else {
        continue
      }

      let isRepeat = hyperdriveStart.knownStepIds.contains(id)
      streak = isCorrect ? streak + (isRepeat ? 0 : 1) : 0

      if id == stepId {
        return isCorrect && !isRepeat && streak >= 3 ? streak : nil
      }
    }

    return nil
  }

  /// Two misses in a row on one idea, right where the second one happened: on a checked answer, or on
  /// a drawing still being tried. Never during "I know this", where a miss already brings the
  /// learner back.
  public var isStruggling: Bool {
    guard quickCheck == nil, misses.count >= 2, let last = misses.last, let step = currentStep,
      step.id == last.stepId
    else {
      return false
    }

    let first = misses[misses.count - 2]
    let isSaid = phase == .feedback || missedTry != nil
    let isTrying = step.isDrawnTry && !hasPlayed(step.id)
    return (isSaid || isTrying)
      && (first.stepId == last.stepId || Self.isSameSkill(first.skillId, last.skillId))
  }

  public mutating func startReplayChecking() { phase = .checking }

  public mutating func showReplayResult(_ stepId: String, result: LessonStepResult) {
    results[stepId] = result
    phase = .feedback
  }

  public mutating func select(_ answer: LessonAnswer?, for stepId: String) {
    guard phase == .playing else {
      return
    }

    if answer == nil {
      checkFailed = false
    }

    if isSelfCorrecting, answers[stepId] != answer {
      tryAgain()
    }

    answers[stepId] = answer
    editPractice()
  }

  public mutating func pickFirst(_ optionId: String) {
    guard phase == .playing, position == 0, let step = currentStep,
      step.id == lessonOrder.first, answers.isEmpty, results.isEmpty
    else { return }

    switch step.content {
    case .hook(let hook) where hook.variant == .guess:
      let answer = LessonAnswer.hookGuess(optionId: optionId)
      guard let grade = LessonGrading.gradeHook(hook, optionId: optionId) else { return }
      select(answer, for: step.id)
      resolve(step.id, result: LessonStepResult(grade), counts: false)
    case .check(let check) where check.options.contains(where: { $0.id == optionId }):
      select(.check(optionId: optionId), for: step.id)
    default: break
    }
  }

  public mutating func tryAgain() {
    missedTry = nil
  }

  /// The learner is still working on the tool, which says what to change.
  public mutating func missTry(_ result: LessonStepResult) {
    guard phase == .playing, currentStep?.handsOn != nil else { return }
    checkFailed = false
    missedTry = result
  }

  public var isSecondTry: Bool {
    guard quickCheck == nil, let id = currentStep?.id else { return false }
    return (queue.firstIndex(of: id) ?? position) < position
  }

  public mutating func continueLesson(now: Date = .now) {
    if phase == .feedback {
      advance(now: now)
      return
    }

    if phase == .map {
      complete(status: .saving)
      return
    }

    guard phase == .playing, let step = currentStep else {
      return
    }

    if practiceView == .bridge {
      startPractice(now: now)
      return
    }
    if step.isRead {
      continueReading(step, now: now)
    }
  }

  /// Previous: one screen back, keeping what the learner did on the screen they leave. An answered
  /// screen shows its result again; Continue goes on.
  public mutating func goBack(now: Date = .now) {
    guard canGoBack else {
      return
    }

    checkFailed = false
    notice = nil
    missedTry = nil
    if practiceView == .exercise && !isSecondTry, currentStep.map(showsPracticeFirst) == true,
      let id = currentStep?.id
    {
      enteredPractice.remove(id)
      return
    }
    reviewing = hasAttempt(at: position - 1)
    phase = reviewing ? .feedback : .playing
    position -= 1
    stepStartedAt = now
  }

  public mutating func usedHint(on stepId: String) {
    guard phase == .playing, currentStep?.id == stepId else { return }
    helped.insert(stepId)
  }

  /// "Explain first": the explanation screens move in front of the question, and its answer
  /// counts as helped.
  public mutating func explainFirst(now: Date = .now) {
    guard canExplainFirst, let step = currentStep else {
      return
    }

    let ids = explanationsAfterCurrent
    let rest = queue[position...].filter { !ids.contains($0) }
    queue = Array(queue[..<position]) + ids + rest
    helped.insert(step.id)
    stepStartedAt = now
  }

  /// "I already know this": ask every check not yet answered right; passing them all ends the
  /// lesson, a miss goes back to where the learner was.
  public mutating func knowThis(now: Date = .now) {
    guard canKnowThis else {
      return
    }

    let checks = quickCheckQueue
    quickCheck = QuickCheck(returnPosition: position, returnQueue: queue)
    notice = nil
    queue = checks
    enter(0, now: now)
  }

  /// "I don't know yet" on a written screen: its good answer shows, counted neither way, and it
  /// doesn't come back at the end. On the opening guess it reveals the answer, counted neither way and,
  /// like a guess, never sent.
  public mutating func dontKnow(_ stepId: String) {
    guard phase == .playing, let step = currentStep, step.id == stepId else {
      return
    }

    switch step.content {
    case .typedAnswer(let content) where step.isWriting:
      checkFailed = false
      recovery?[stepId] = nil
      phase = .feedback
      results[stepId] = .sampleAnswer(content.sampleAnswer)
      addSkippedWriting([stepId])
    case .hook(let hook) where hook.asksGuess:
      guard let reveal = LessonGrading.revealHook(hook) else {
        return
      }

      resolve(stepId, result: LessonStepResult(reveal), counts: false)
    default:
      return
    }
  }

  /// Number questions are kept. A lesson left with nothing to do as it opens (`opening`) waits for
  /// Finish, since only a learner's action saves one.
  public mutating func skipWriting(opening: Bool = false, now: Date = .now) {
    skipAhead(.writingSkipped, opening: opening, now: now) { $0.isWriting }
  }

  /// Leaves out the spoken screens ahead that nobody can answer now (`isLeftOut`). The learner's "I
  /// can't talk now" says so and can be turned back on; a device that can't record leaves them out
  /// silently (`undoable` false), as a dictation is while the learner can't listen.
  public mutating func skipSpeaking(
    undoable: Bool, opening: Bool = false, now: Date = .now, where isLeftOut: (LessonStep) -> Bool
  ) {
    guard undoable else {
      skipSteps(queue[position...].filter { steps[$0].map(isLeftOut) == true }, now: now)
      return
    }

    skipAhead(.speakingSkipped, opening: opening, now: now, isLeftOut)
  }

  /// "Turn back on": the screens the skip left out come back, and the learner is where they were.
  public mutating func restoreSkipped(now: Date = .now) {
    guard phase == .playing, let restore = takeBackSkip() else {
      return
    }

    let leftOut = unavailableStepIds + skippedWritingStepIds
    queue = restore.queue.enumerated().filter { index, id in
      index < restore.position || !leftOut.contains(id)
    }.map(\.element)
    skipRestore = nil
    notice = nil
    enter(restore.position, now: now)
  }

  /// Writing left out goes to the server as skipped; speaking stays with the screens this device
  /// can't play.
  private static func leftOutList(_ notice: Notice) -> WritableKeyPath<Self, [String]> {
    notice == .writingSkipped ? \.skippedWritingStepIds : \.unavailableStepIds
  }

  /// The skip whose notice shows, with the screens it left out back in its list.
  private mutating func takeBackSkip() -> SkipRestore? {
    guard let restore = skipRestore, notice == restore.notice else {
      return nil
    }

    self[keyPath: Self.leftOutList(restore.notice)].removeAll { restore.leftOut.contains($0) }
    return restore
  }

  /// The screen in view and those ahead that `isLeftOut` picks are left out, with `notice` and the
  /// way back while the lesson goes on. A second skip while the same notice shows keeps the first
  /// one's way back, so one "Turn back on" puts back both.
  private mutating func skipAhead(
    _ notice: Notice, opening: Bool, now: Date, _ isLeftOut: (LessonStep) -> Bool
  ) {
    guard phase == .playing else {
      return
    }

    let ahead = queue[position...].filter { steps[$0].map(isLeftOut) == true }

    guard !ahead.isEmpty else {
      return
    }

    let list = Self.leftOutList(notice)
    let recorded = self[keyPath: list]
    let added = ahead.reduce(into: [String]()) { added, id in
      // Writing that only came back after a miss is already answered.
      let isAnswered = notice == .writingSkipped && firstVerdicts[id] != nil
      if !isAnswered, !recorded.contains(id), !added.contains(id) { added.append(id) }
    }
    let earlier = skipRestore.flatMap { self.notice == notice && $0.notice == notice ? $0 : nil }
    let restore = SkipRestore(
      notice: notice, position: earlier?.position ?? position, queue: earlier?.queue ?? queue,
      leftOut: (earlier?.leftOut ?? []) + added)
    self[keyPath: list] += added
    leaveOutAhead({ ahead.contains($0) }, completionStatus: opening ? .ready : .saving, now: now)

    if phase == .playing {
      self.notice = notice
      skipRestore = restore
    }
  }

  /// The attempt id to send the answer on screen under.
  public mutating func startChecking(newAttemptId: String = UUID().uuidString.lowercased())
    -> String?
  {
    guard phase == .playing, missedTry == nil, let step = currentStep,
      let answer = answers[step.id]
    else {
      return nil
    }

    if pendingCheck?.stepId != step.id || pendingCheck?.answer != answer {
      pendingCheck = PendingCheck(stepId: step.id, answer: answer, attemptId: newAttemptId)
    }

    checkFailed = false
    phase = .checking
    return pendingCheck?.attemptId
  }

  public mutating func failChecking() {
    guard phase == .checking else {
      return
    }

    checkFailed = true
    phase = .playing
  }

  /// Records a verdict. The first one on a screen is what counts. A missed screen comes back once at
  /// the end of the lesson (`LessonStep.comesBack`); a missed language answer the learner built gets
  /// one chance to self-correct first; during "I know this" a miss ends the quick check instead. A hook's
  /// guess (`counts: false`) only shows its reveal. A verdict only lands on the screen being
  /// answered: one that comes back after the learner left its screen changes nothing.
  public mutating func resolve(
    _ stepId: String, result: LessonStepResult, counts: Bool = true, now: Date = .now
  ) {
    guard phase == .playing || phase == .checking, currentStep?.id == stepId,
      let step = steps[stepId]
    else {
      return
    }

    drafts[stepId] = nil
    let isFirst = counts && firstVerdicts[stepId] == nil
    let isMiss = counts && !result.isCorrect
    recovery?[stepId] = nil

    if pendingCheck?.stepId == stepId {
      pendingCheck = nil
    }

    if counts, !openerIds.contains(stepId) {
      // A drawn board asks about several situations, each one a question of its own.
      let missed = firstTaps(on: stepId).map { $0.asked - $0.correct } ?? 1
      let miss = Miss(stepId: stepId, skillId: step.skillId)
      misses = result.isCorrect ? [] : misses + Array(repeating: miss, count: missed)
    }

    if isMiss, step.canSelfCorrect(answer: answers[stepId]), quickCheck == nil,
      !selfCorrected.contains(stepId)
    {
      if isFirst {
        recordFirstVerdict(stepId, isCorrect: false, attemptId: result.attemptId)
      }
      checkFailed = false
      missedTry = result
      phase = .playing
      selfCorrected.insert(stepId)
      return
    }

    // Tiles put right in place were still missed. A child who only hears the question is done once
    // it's right.
    let wasMissed = isMiss || (selfCorrected.contains(stepId) && !step.isHeard)
    let willRetry =
      wasMissed && quickCheck == nil
      && step.comesBack(answer: answers[stepId], targetLanguage: targetLanguage)
      && !retried.contains(stepId) && !unavailableStepIds.contains(stepId)
      && !returnsAhead.contains { $0.returnsAs(step) }

    if isFirst {
      recordFirstVerdict(stepId, isCorrect: result.isCorrect, attemptId: result.attemptId)
    }

    if isMiss, quickCheck != nil {
      quickCheck?.missed = true
    }

    checkFailed = false
    phase = .feedback
    results[stepId] = result
    missedTry = nil

    if willRetry {
      queue.append(stepId)
      retried.insert(stepId)
    }

  }

  /// "I said it right": the server took a wrong spoken take back, wherever the learner is now. It
  /// counts neither way, as an answer that wasn't checked: its first verdict, its miss, the streak
  /// it broke and its return at the end go, and the screen stays answered, so the sentence isn't asked again.
  public mutating func dispute(_ stepId: String, attemptId: String) {
    guard var result = results[stepId], result.attemptId == attemptId, !result.isDisputed else {
      return
    }

    if firstVerdictAttemptIds[stepId] == attemptId {
      firstVerdicts[stepId] = nil
      firstVerdictAttemptIds[stepId] = nil
      answerOrder.removeAll { $0 == stepId }
    }

    if let miss = misses.lastIndex(where: { $0.stepId == stepId }) {
      misses.remove(at: miss)
    }

    queue = queue.enumerated().filter { index, id in
      id != stepId || index <= position || queue.firstIndex(of: id) == index
    }.map(\.element)
    result.countNeitherWay()
    results[stepId] = result
  }

  /// The server saved a device-graded answer, a miss its retry already set aside included, and says
  /// whether it went to the mistakes notebook. Its reply about an earlier attempt changes nothing.
  public mutating func confirm(_ stepId: String, attemptId: String, savedMistake: Bool) {
    if results[stepId]?.attemptId == attemptId {
      results[stepId]?.savedMistake = savedMistake
    }

    if firstAttempts[stepId]?.result.attemptId == attemptId {
      firstAttempts[stepId]?.result.savedMistake = savedMistake
    }
  }

  /// A question about a numbered picture that never came is left out, since nobody can tell which
  /// number is which (main's `getLostNumberedScreens`).
  public mutating func leaveOutLostPictures(openedAt: Date, now: Date = .now) {
    for step in steps.values where step.imagePending {
      if !step.isWaitingForPicture(openedAt: openedAt, now: now) {
        steps[step.id] = step.withoutPendingPictures
      }
    }

    let lost = steps.values.filter { step in
      step.picture?.required == true && step.image == nil
        && !step.isWaitingForPicture(openedAt: openedAt, now: now)
    }

    skipSteps(lost.map(\.id), now: now)
  }

  /// The run started. When it already holds answers the screen doesn't show (the learner came
  /// back to an open run), the lesson continues from them and from the answers the device still
  /// holds (`held`), which the server doesn't have yet. Once the learner did anything on this visit
  /// (`keepsScreen`), their screen leads.
  public mutating func startRun(
    runId: String,
    answers runAnswers: [LessonRunAnswer],
    place: LessonPlace? = nil,
    held: [LessonRunAnswer] = [],
    startedAt: Date = .distantPast,
    hyperdrive: LessonHyperdriveStart = .none,
    optionalStepIds: [String] = [],
    keepsScreen: Bool = false,
    workedStepIds: Set<String> = []
  ) {
    run = .started(runId: runId)
    hyperdriveStart = hyperdrive
    carriedStepIds = Set(runAnswers.filter { $0.answeredAt < startedAt }.map(\.stepId))
    skipSteps(optionalStepIds)

    let known = runAnswers.adding(held: held, on: steps).filter { steps[$0.stepId] != nil }

    if keepsScreen {
      fillUntouched(from: known, workedStepIds: workedStepIds)
      var protected = workedStepIds
      if let currentStep { protected.insert(currentStep.id) }
      restoreMarks(place, keeping: protected)
      if let place, !protected.contains(place.stepId) { halfDone = place }
      if notice == nil, let currentStep { notice = recovery?[currentStep.id] }
      return
    }

    // A skip made as the lesson opened is made again where the run places the learner, so "Turn
    // back on" still puts its screens back.
    let skipped = known.isEmpty && place == nil ? nil : takeBackSkip()
    if position != 0 || !results.isEmpty || !revealed.isEmpty || !enteredPractice.isEmpty
      || skipped != nil || recovery != nil
    {
      resetForResume()
    }
    resume(from: known, place: place)

    if let skipped {
      skipAhead(skipped.notice, opening: true, now: .now) { skipped.leftOut.contains($0.id) }
    }
  }

  public mutating func retryRun() {
    run = .idle
  }

  public mutating func refuseRun(_ refusal: LessonRunRefusal) {
    run = .refused(refusal)
  }

  /// The server couldn't finish the lesson: it comes back from the server's answers, with the
  /// questions left out for a picture that has come since (`lesson` is the lesson read again), on
  /// the first screen the server is missing. When nothing it misses can be answered here (it was
  /// left out on this device), the finish fails instead, or the learner would replay the lesson
  /// without end.
  public mutating func resync(
    answers runAnswers: [LessonRunAnswer], place: LessonPlace? = nil,
    optionalStepIds: [String] = [],
    lesson: [LessonStep] = [], now: Date = .now
  ) {
    guard phase == .completed else {
      return
    }

    skipSteps(optionalStepIds)
    var recovered = restoringPictures(from: lesson, optionalStepIds: optionalStepIds)
    recovered.leaveOutOpeners()
    let known = runAnswers.filter { recovered.steps[$0.stepId] != nil }
    let answered = Set(known.map(\.stepId))
    recovered.resetForResume()
    recovered.resume(from: known, place: place)
    if let last = lessonOrder.last {
      recovered.restoreMarks(snapshot(stepId: last, atMap: false))
    }

    for id in lessonOrder where recovered.answers[id] != answers[id] {
      recovered.rounds[id, default: 0] += 1
    }

    let missing = recovered.queue.filter {
      steps[$0]?.isAnswerable == true && !answered.contains($0)
        && recovered.results[$0]?.isSampleAnswer != true
    }

    guard let first = missing.first, let position = recovered.queue.firstIndex(of: first) else {
      completionFailed()
      return
    }

    recovered.recovery = Dictionary(
      missing.map { ($0, unavailableStepIds.contains($0) ? .pictureReady : .answerNotSaved) },
      uniquingKeysWith: { reason, _ in reason })
    recovered.completion = nil
    recovered.enter(position, now: now)
    self = recovered
  }

  /// Screens left out here that the run still needs, back with the picture they now have.
  private func restoringPictures(from lesson: [LessonStep], optionalStepIds: [String])
    -> Self
  {
    var restored = self

    for step in lesson
    where step.image != nil && unavailableStepIds.contains(step.id)
      && !optionalStepIds.contains(step.id)
    {
      restored.steps[step.id] = steps[step.id]?.withPictures(from: step)
      restored.unavailableStepIds.removeAll { $0 == step.id }
    }

    return restored
  }

  public mutating func skipSteps(_ stepIds: [String], now: Date = .now) {
    let added = stepIds.filter { steps[$0] != nil && !unavailableStepIds.contains($0) }

    guard !added.isEmpty else {
      return
    }

    unavailableStepIds.append(contentsOf: Set(added))
    let unavailable = unavailableStepIds

    quickCheck = quickCheck.map { check in
      QuickCheck(
        missed: check.missed,
        returnPosition: check.returnQueue.prefix(check.returnPosition).filter {
          !unavailable.contains($0)
        }.count,
        returnQueue: check.returnQueue.filter { !unavailable.contains($0) })
    }

    // Picture recovery can run as the lesson opens; only a learner's Finish saves a lesson then.
    leaveOutAhead({ unavailable.contains($0) }, completionStatus: .ready, now: now)
  }

  /// The lesson read again in the language's other alphabet: every screen shows its new words, and
  /// each checked one its answer written the new way from the screen's own texts, as the device
  /// holds it, saved or not. The learner stays where they are; the open screen's unchecked answer
  /// goes, since what it offered to pick was written in the other one.
  public mutating func showWords(of fresh: [LessonStep]) {
    let rewrites = ScreenTextRewrites.byStep(from: steps, to: fresh)
    let of = { (id: String) in rewrites[id] ?? .none }

    for step in fresh where steps[step.id] != nil {
      steps[step.id] = step
    }

    if phase == .playing, let id = currentStep?.id, results[id] == nil {
      answers[id] = nil
    }

    answers = Dictionary(uniqueKeysWithValues: answers.map { ($0, of($0).rewrite($1)) })
    results = Dictionary(uniqueKeysWithValues: results.map { ($0, of($0).rewrite($1)) })
    missedTry = missedTry.map { missed in
      currentStep.map { of($0.id).rewrite(missed) } ?? missed
    }
    firstAttempts = Dictionary(
      uniqueKeysWithValues: firstAttempts.map { id, attempt in
        (
          id,
          Attempt(
            answer: attempt.answer.map(of(id).rewrite), result: of(id).rewrite(attempt.result),
            round: attempt.round)
        )
      })
    wordsVersion += 1
  }

  public mutating func applyPictures(from fresh: [LessonStep]) {
    for step in fresh {
      guard let current = steps[step.id], current.imagePending else {
        continue
      }

      steps[step.id] = current.withPictures(from: step)
    }
  }

  public mutating func completionSaving() {
    completion?.status = .saving
  }

  public mutating func completionSaved(_ summary: CompletionSummary) {
    completion = Completion(
      status: .saved, summary: summary, testedOut: completion?.testedOut ?? false)
  }

  public mutating func completionFailed() {
    completion?.saveFailures += 1
    completion?.status = .failed
  }

  /// An answered screen shows its result, as Previous does. It starts over only in "I know this"
  /// or as a missed question coming back (a later copy) the first time the learner reaches it, so
  /// Previous and Continue only revisit its answer. Any other shows what the learner left, with why
  /// it still waits: its chance to self-correct, or a finish that came back for it.
  private mutating func enter(_ newPosition: Int, now: Date) {
    let id = newPosition < queue.count ? queue[newPosition] : ""
    let isFirstRetry =
      (queue.firstIndex(of: id) ?? newPosition) < newPosition && firstAttempts[id] == nil

    if results[id] != nil, quickCheck != nil || isFirstRetry {
      startOver(id)
    }

    missedTry = nil

    if hasAttempt(at: newPosition) {
      notice = nil
    } else if let reason = recovery?[id] {
      notice = reason
    }

    checkFailed = false
    reviewing = hasAttempt(at: newPosition)
    phase = reviewing ? .feedback : .playing
    // One touch is the whole answer there and was checked at once, so what's left of it is a miss.
    if !reviewing, steps[id]?.handsOn?.answersOnTouch == true { answers[id] = nil }
    if quickCheck == nil {
      passed.formUnion(queue.prefix(newPosition))
    }
    position = newPosition
    stepStartedAt = now
    openHalfDone(now: now)
  }

  private mutating func openHalfDone(now: Date) {
    guard phase == .playing, quickCheck == nil, let place = halfDone,
      place.stepId == currentStep?.id, place.view == .exercise,
      (place.round ?? 0) == (isSecondTry ? 1 : 0)
    else { return }
    halfDone = nil
    startPractice(draft: place.draft, now: now)
  }

  /// A checked attempt comes back: the screen's answer and result start over, and its canvas with
  /// them. The first attempt stays for the question's earlier copy to show.
  private mutating func startOver(_ stepId: String) {
    if let result = results[stepId], firstAttempts[stepId] == nil {
      firstAttempts[stepId] = Attempt(
        answer: answers[stepId], result: result, round: rounds[stepId] ?? 0)
    }

    answers[stepId] = nil
    results[stepId] = nil
    rounds[stepId, default: 0] += 1
    helped.remove(stepId)
    selfCorrected.remove(stepId)
    if steps[stepId]?.practice != nil {
      revealed[stepId] = nil
      drafts[stepId] = nil
    }
  }

  private func isEarlierCopy(_ index: Int) -> Bool {
    queue[(index + 1)...].contains(queue[index])
  }

  /// A screen shows an attempt when it has a result, or is the earlier copy of a question whose
  /// retry started over.
  private func hasAttempt(at index: Int) -> Bool {
    guard index < queue.count else {
      return false
    }

    let id = queue[index]
    return results[id] != nil || (firstAttempts[id] != nil && isEarlierCopy(index))
  }

  /// The state the screen in view shows: an earlier copy of a question shows its own attempt.
  public func showingAttemptInView() -> Self {
    guard !practicingAgain, position < queue.count, let first = firstAttempts[queue[position]],
      isEarlierCopy(position)
    else {
      return self
    }

    var shown = self
    let id = queue[position]
    shown.answers[id] = first.answer
    shown.results[id] = first.result
    shown.rounds[id] = first.round
    return shown
  }

  private mutating func complete(status: Completion.Status) {
    completion = Completion(status: status, testedOut: quickCheck != nil)
    phase = .completed
  }

  /// One rule for every way a lesson runs out of screens: the map, as a last screen after them,
  /// then the save.
  private mutating func end(_ status: Completion.Status, now: Date) {
    recovery = nil

    guard endsWithMap else {
      complete(status: status)
      return
    }

    checkFailed = false
    reviewing = false
    phase = .map
    position = queue.count
    stepStartedAt = now
  }

  private mutating func recordFirstVerdict(_ stepId: String, isCorrect: Bool, attemptId: String?) {
    firstVerdicts[stepId] = isCorrect
    firstVerdictAttemptIds[stepId] = attemptId
    answerOrder.append(stepId)
  }

  private mutating func addSkippedWriting(_ stepIds: [String]) {
    skippedWritingStepIds += stepIds.filter { !skippedWritingStepIds.contains($0) }
  }

  private mutating func advance(now: Date) {
    if quickCheck?.missed == true {
      leaveQuickCheck(now: now)
      return
    }

    queue = queue.enumerated().filter { index, id in
      index <= position || !unavailableStepIds.contains(id)
    }.map(\.element)

    guard let next = nextPosition, next < queue.count else {
      end(.saving, now: now)
      return
    }

    notice = nil
    enter(next, now: now)
  }

  private var nextPosition: Int? {
    queue.indices.first { $0 > position && continueStopsAt($0) }
  }

  /// A missed quick check returns to where the learner was, without the checks they just got
  /// right, which already count. The missed one comes back at the end of the lesson, to answer
  /// again.
  private mutating func leaveQuickCheck(now: Date) {
    guard let check = quickCheck else {
      return
    }

    let answered = queue.prefix(position + 1).filter { results[$0] != nil }
    let passed = Set(answered.filter { results[$0]?.isCorrect == true })
    let missed = answered.filter { !passed.contains($0) }
    let rest = check.returnQueue.enumerated().filter { index, id in
      index <= check.returnPosition || (!passed.contains(id) && !missed.contains(id))
    }.map(\.element)

    for id in missed {
      startOver(id)
    }

    quickCheck = nil
    notice = nil
    queue = rest + missed
    retried.formUnion(missed)
    enter(check.returnPosition, now: now)
  }

  private mutating func leaveOutAhead(
    _ isLeftOut: (String) -> Bool, completionStatus: Completion.Status, now: Date
  ) {
    guard phase != .completed, phase != .map else {
      return
    }

    // A busy current question keeps its verdict; only screens after it are removed.
    let start = min(position + (phase == .playing ? 0 : 1), queue.count)
    let ahead = queue[start...].filter { !isLeftOut($0) }

    guard ahead.count != queue.count - start else {
      return
    }

    let current = position < queue.count ? queue[position] : nil
    queue = Array(queue.prefix(start)) + ahead

    if position < queue.count, queue[position] == current {
      return
    }

    if position >= queue.count {
      end(completionStatus, now: now)
    } else {
      notice = nil
      enter(position, now: now)
    }
  }

  /// Continue on a worked example reveals one part at a time, then moves on.
  private mutating func continueReading(_ step: LessonStep, now: Date) {
    guard case .workedExample(let content) = step.content else {
      advance(now: now)
      return
    }

    let shown = revealed[step.id] ?? 1

    if shown >= content.steps.count {
      advance(now: now)
    } else {
      revealed[step.id] = shown + 1
    }
  }

  private var quickCheckQueue: [String] {
    queue.reduce(into: [String]()) { checks, id in
      if steps[id]?.kind == .check, firstVerdicts[id] != true, !checks.contains(id) {
        checks.append(id)
      }
    }
  }

  /// The explanation screens right after the question in view, up to the next question or the
  /// first one about another skill: what "Explain first" moves in front of it.
  public var explanationsAfterCurrent: [String] {
    guard let question = currentStep, position + 1 < queue.count else {
      return []
    }

    let following = queue[(position + 1)...]
    let firstOther = following.firstIndex { id in
      guard let step = steps[id] else {
        return true
      }

      return !step.isExplaining || Self.isOtherSkill(question, step)
    }

    return Array(following[..<(firstOther ?? following.endIndex)])
  }

  /// Screens of two different skills: when either doesn't say, they may be about the same idea.
  private static func isOtherSkill(_ a: LessonStep, _ b: LessonStep) -> Bool {
    a.skillId != nil && b.skillId != nil && a.skillId != b.skillId
  }

  private static func isSameSkill(_ a: String?, _ b: String?) -> Bool {
    a == nil || b == nil || a == b
  }

  private mutating func resetForResume() {
    skippedWritingStepIds.removeAll { results[$0]?.isSampleAnswer == true }
    let leftOut = unavailableStepIds + skippedWritingStepIds
    queue = (openerIds + lessonOrder).filter { !leftOut.contains($0) }
    position = 0
    phase = queue.isEmpty ? .completed : .playing
    answers = [:]
    results = [:]
    recovery = nil
    firstVerdicts = [:]
    firstVerdictAttemptIds = [:]
    answerOrder = []
    retried = []
    firstAttempts = [:]
    passed = []
    selfCorrected = []
    revealed = [:]
    for id in enteredPractice {
      helped.remove(id)
      rounds[id] = nil
    }
    enteredPractice = []
    halfDone = nil
    drafts = [:]
    misses = []
    quickCheck = nil
    skipRestore = nil
    notice = nil
    missedTry = nil
    completion = queue.isEmpty ? Completion(status: .ready) : nil
    reviewing = false
  }

  /// A run that lands after the learner acted on this visit leaves them where they are. Screens they
  /// worked on, and the one in play, keep what they show; every other one takes the run's answer,
  /// result and retry. First verdicts are the run's wherever it has one, since it counts those.
  private mutating func fillUntouched(
    from known: [LessonRunAnswer], workedStepIds: Set<String>, now: Date = .now
  ) {
    let inView = phase == .completed || phase == .map ? nil : currentStep?.id
    let inPlay = inView.flatMap { results[$0] == nil ? $0 : nil }
    let answered = Set(known.map(\.stepId))
    let untouched = Set(
      lessonOrder.filter { id in
        let isReplacedSample = results[id]?.isSampleAnswer == true && answered.contains(id)
        return steps[id]?.isAnswerable == true && id != inPlay
          && (!workedStepIds.contains(id) || isReplacedSample)
      })
    let saved = known.filter { untouched.contains($0.stepId) }
    let before = (answers: answers, results: results)

    for id in untouched {
      answers[id] = nil
      results[id] = nil
      retried.remove(id)
    }

    for answer in saved {
      recovery?[answer.stepId] = nil
      restoreAnswer(answer)
    }

    skippedWritingStepIds.removeAll { answered.contains($0) && untouched.contains($0) }

    for id in untouched where answers[id] != before.answers[id] || results[id] != before.results[id]
    {
      rounds[id, default: 0] += 1
    }

    let worked = answerOrder.filter(workedStepIds.contains)
    let counted = known.filter(\.counts)
    firstVerdicts = firstVerdicts.filter { workedStepIds.contains($0.key) }
    firstVerdictAttemptIds = firstVerdictAttemptIds.filter { workedStepIds.contains($0.key) }

    for answer in counted.reversed() {
      firstVerdicts[answer.stepId] = answer.isCorrect
      firstVerdictAttemptIds[answer.stepId] = answer.result.attemptId
    }

    answerOrder =
      counted.map(\.stepId).reduce(into: [String]()) { order, id in
        if !order.contains(id), !worked.contains(id) { order.append(id) }
      } + worked

    let lesson = quickCheck?.returnQueue ?? queue
    let lessonPosition = quickCheck?.returnPosition ?? position
    let kept = lesson.enumerated().filter { index, id in
      index <= lessonPosition || !untouched.contains(id) || lesson.firstIndex(of: id) == index
    }.map(\.element)
    let missed = owedReturns(in: kept, by: saved)
    let owed = missed.filter { id in kept.count { $0 == id } == 1 }

    if let check = quickCheck {
      quickCheck = QuickCheck(
        missed: check.missed, returnPosition: check.returnPosition, returnQueue: kept + owed)
    } else {
      queue = kept + owed
    }

    retried.formUnion(answeredTwice(in: saved))
    retried.formUnion(missed)

    if let inView, inView != inPlay, results[inView] == nil {
      enter(position, now: now)
    }
  }

  /// The missed screens the end of the lesson still has to ask again.
  private func owedReturns(in queue: [String], by known: [LessonRunAnswer]) -> [String] {
    func missed(_ turn: LessonStep.SecondTurn) -> [LessonStep] {
      queue.compactMap { steps[$0] }.filter { step in
        let answers = known.filter { $0.stepId == step.id }
        return step.secondTurn(answers, targetLanguage: targetLanguage) == turn
      }
    }

    let played = missed(.played)

    return missed(.owed).reduce(into: [LessonStep]()) { owed, step in
      if !(played + owed).contains(where: { $0.id == step.id || $0.returnsAs(step) }) {
        owed.append(step)
      }
    }.map(\.id)
  }

  /// The missed screens still waiting to be asked again.
  private var returnsAhead: [LessonStep] {
    retried.filter { (queue.lastIndex(of: $0) ?? -1) > position }.compactMap { steps[$0] }
  }

  /// Tiles the learner missed and left before putting them right.
  private func unfinishedFix(in known: [LessonRunAnswer]) -> LessonRunAnswer? {
    guard let last = known.last, last.counts, last.result.checked, !last.isCorrect,
      let answer = last.answer, steps[last.stepId]?.canSelfCorrect(answer: answer) == true,
      known.count(where: { $0.stepId == last.stepId && $0.counts }) == 1,
      queue.contains(last.stepId)
    else { return nil }
    return last
  }

  private func answeredTwice(in known: [LessonRunAnswer]) -> Set<String> {
    let ids = known.map(\.stepId)
    return Set(ids.enumerated().filter { ids.firstIndex(of: $1) != $0 }.map(\.element))
  }

  private mutating func leaveOutOpeners() {
    queue.removeAll(where: openerIds.contains)
    for id in openerIds { steps[id] = nil }
    openerIds = []
  }

  private mutating func restoreAnswer(_ answer: LessonRunAnswer) {
    let id = answer.stepId
    results[id] = answer.result
    answers[id] = answer.answer
  }

  /// A lesson the learner comes back to continues where they left off: each screen they answered
  /// shows their last answer and counts with their first, a missed one comes back at
  /// the end, and the saved place never skips a question still to answer.
  public mutating func resume(from runAnswers: [LessonRunAnswer], place: LessonPlace? = nil) {
    let place = place.flatMap { steps[$0.stepId] != nil ? $0 : nil }

    // A lesson already under way goes on from its own screens.
    if place != nil || runAnswers.contains(where: { !openerIds.contains($0.stepId) }) {
      leaveOutOpeners()
    }

    let known = runAnswers.filter { steps[$0.stepId] != nil }
    guard !queue.isEmpty, !known.isEmpty || place != nil else {
      return
    }

    // A skip's way back would return the learner to where it found them, before they were placed.
    skipRestore = nil

    let fixing = unfinishedFix(in: known)
    let owed = owedReturns(in: queue, by: known.filter { $0.stepId != fixing?.stepId })
    let answeredMoreThanOnce = answeredTwice(in: known)
    // A disputed take keeps its screen answered and counts neither way: the first verdict is the
    // first take that counts.
    let counted = known.filter(\.counts)
    let firstCounted = counted.enumerated().filter { index, answer in
      counted.firstIndex { $0.stepId == answer.stepId } == index
    }.map(\.element)
    let lessonLength = queue.count
    queue += owed
    firstVerdicts = Dictionary(
      uniqueKeysWithValues: firstCounted.map { ($0.stepId, $0.isCorrect) })
    firstVerdictAttemptIds = Dictionary(
      uniqueKeysWithValues: firstCounted.compactMap { first in
        first.result.attemptId.map { (first.stepId, $0) }
      })
    answerOrder = firstCounted.map(\.stepId)
    retried = answeredMoreThanOnce.union(owed)

    for answer in known {
      restoreAnswer(answer)
    }

    restoreMarks(place)
    halfDone = place
    if let fixing, let index = queue.firstIndex(of: fixing.stepId) {
      results[fixing.stepId] = nil
      selfCorrected.insert(fixing.stepId)
      enter(index, now: .now)
      missedTry = fixing.result
      return
    }

    let open =
      queue.indices.first { index in
        let id = queue[index]
        return steps[id]?.isAnswerable == true && (index >= lessonLength || results[id] == nil)
      } ?? queue.count
    let last = queue[..<open].lastIndex { steps[$0]?.isAnswerable == true }
    let target: Int
    if recovery != nil || place?.round == 1 || (place?.atMap == true && hasMap) {
      target = open
    } else {
      let reached = place.flatMap { queue.firstIndex(of: $0.stepId) } ?? 0
      let afterScore =
        last.map { index in
          let id = queue[index]
          return results[id]?.isSampleAnswer == true || steps[id]?.practice != nil
            ? index : index + 1
        } ?? 0
      target = min(open, max(reached, afterScore))
    }

    let retryId = place?.round == 1 ? place?.stepId : known.last?.stepId
    if let id = retryId, steps[id]?.practice != nil, place?.atMap != true, recovery == nil,
      place?.round == 1 || answeredMoreThanOnce.contains(id)
    {
      if let index = queue.lastIndex(of: id), index >= lessonLength {
        enter(index, now: .now)
      } else if answeredMoreThanOnce.contains(id), known.last?.stepId == id,
        let first = known.first(where: { $0.stepId == id })
      {
        firstAttempts[id] = Attempt(answer: first.answer, result: first.result, round: 0)
        queue.insert(id, at: lessonLength)
        rounds[id] = 1
        enter(lessonLength, now: .now)
      } else if target < queue.count {
        enter(target, now: .now)
      } else {
        end(.ready, now: .now)
      }
    } else if target < queue.count {
      enter(target, now: .now)
    } else {
      position = max(queue.count - 1, 0)
      end(.ready, now: .now)
    }
  }

  public func place(after previous: LessonPlace? = nil, workedStepIds: Set<String>? = nil)
    -> LessonPlace?
  {
    if practicingAgain && retry?.draft == nil { return nil }
    guard quickCheck == nil, phase != .completed,
      let id = phase == .map ? lessonOrder.last : currentStep?.id,
      let index = lessonOrder.firstIndex(of: id)
    else { return nil }

    let prior = previous.flatMap { lessonOrder.firstIndex(of: $0.stepId) } ?? 0
    let keepPrevious = phase != .map && !isSecondTry && (previous?.round == 1 || prior > index)
    var place = snapshot(
      stepId: keepPrevious ? lessonOrder[prior] : id,
      atMap: phase == .map || previous?.atMap == true,
      workedStepIds: workedStepIds)
    place.retry = retry ?? previous?.retry
    if let previous,
      keepPrevious
        || (practiceView == .bridge && previous.stepId == id && previous.view == .exercise
          && phase != .map)
    {
      place.view = previous.view
      place.round = previous.round
      place.draft = previous.draft
      return place
    }
    if let keptView, phase != .map {
      place.round = isSecondTry ? 1 : 0
      place.view = practicingAgain ? .debrief : keptView
      if place.view == .exercise { place.draft = drafts[id] }
    } else if isSecondTry, phase != .map {
      place.round = 1
    }
    return place
  }

  private func snapshot(stepId: String, atMap: Bool, workedStepIds: Set<String>? = nil)
    -> LessonPlace
  {
    var place = LessonPlace(atMap: atMap, stepId: stepId)
    for id in lessonOrder {
      if let reason = recovery?[id] {
        place.missing.append(.init(pictureReady: reason == .pictureReady, stepId: id))
      }
      if let workedStepIds, !workedStepIds.contains(id) { continue }
      switch steps[id]?.content {
      case .hook(let hook) where hook.asksGuess && results[id] != nil:
        let pick: String? = if case .hookGuess(let optionId) = answers[id] { optionId } else { nil }
        place.guesses.append(.init(optionId: pick, stepId: id))
      case .workedExample:
        if let shown = revealed[id] ?? (currentStep?.id == id ? 1 : nil) {
          place.examples.append(.init(shown: shown, stepId: id))
        }
      case .explanation where played.contains(id):
        place.examples.append(.init(shown: 1, stepId: id))
      case .typedAnswer where results[id]?.isSampleAnswer == true:
        place.samples.append(id)
      default: break
      }
    }
    return place
  }

  private mutating func restoreMarks(_ place: LessonPlace?, keeping protected: Set<String> = []) {
    guard let place, steps[place.stepId] != nil else { return }
    keepRetry(from: place)
    for guess in place.guesses where !protected.contains(guess.stepId) {
      let id = guess.stepId
      guard let step = steps[id], case .hook(let hook) = step.content, hook.asksGuess,
        results[id] == nil
      else { continue }
      let grade =
        if let optionId = guess.optionId {
          LessonGrading.gradeHook(hook, optionId: optionId)
        } else {
          LessonGrading.revealHook(hook)
        }
      if let grade {
        answers[id] = guess.optionId.map { .hookGuess(optionId: $0) }
        results[id] = LessonStepResult(grade)
      }
    }
    for example in place.examples {
      let id = example.stepId
      // Seen on another device is seen, on the screen in use too.
      if steps[id]?.isPlayed == true { played.insert(id) }
      guard !protected.contains(id), case .workedExample(let content) = steps[id]?.content,
        example.shown > 0
      else { continue }
      revealed[id] = max(revealed[id] ?? 1, min(example.shown, content.steps.count))
    }
    for id in place.samples where !protected.contains(id) && results[id] == nil {
      guard steps[id]?.isWriting == true, case .typedAnswer(let content) = steps[id]?.content else {
        continue
      }
      results[id] = .sampleAnswer(content.sampleAnswer)
      addSkippedWriting([id])
    }
    for missing in place.missing {
      let id = missing.stepId
      guard queue.contains(id), results[id] == nil, steps[id]?.isAnswerable == true else {
        continue
      }
      if recovery == nil { recovery = [:] }
      recovery?[id] = missing.pictureReady ? .pictureReady : .answerNotSaved
    }
  }
}

extension LessonStep {
  public var practice: ActivityStepContent.Practice? {
    if case .activity(let content) = content { content.practice } else { nil }
  }

  /// A set played on an instrument, which no AI wrote.
  public var isPlaySet: Bool {
    if case .activity(let content) = content { content.score != nil } else { false }
  }

  public func isRequiredPictureDrawing(openedAt: Date, now: Date = .now) -> Bool {
    picture?.required == true && isWaitingForPicture(openedAt: openedAt, now: now)
  }

  /// Screens the learner reads and moves past with Continue. A hook with a guess waits for a pick.
  public var isRead: Bool {
    switch content {
    case .hook(let hook): hook.variant == .text
    case .explanation, .workedExample, .summary, .unsupported: true
    case .language(let exercise, _): exercise.kind == .alphabet || exercise.kind == .vocabulary
    default: false
    }
  }

  public var isAnswerable: Bool {
    !isRead && kind != .hook
  }

  /// Whether a miss brings this screen back once at the end of the lesson, as core decides it:
  /// checks, activities and every line of a language lesson. On a drawn or a match board the
  /// learner already put each one right, and a line said while reading it asks nothing new.
  public func comesBack(answer: LessonAnswer?, targetLanguage: String?) -> Bool {
    switch content {
    case .check: true
    case .activity: drawnBoard == nil
    case .typedAnswer: targetLanguage != nil
    case .spokenAnswer(let spoken, _):
      targetLanguage != nil && (spoken.fromMemory != nil || hasWordBank(answer: answer))
    case .language(let exercise, _):
      targetLanguage != nil
        && [.fillBlank, .listening, .multipleChoice, .reading, .reply, .translation]
          .contains(exercise.kind)
    default: false
    }
  }

  /// Whether a missed screen hasn't been asked again since, from its answers, oldest first. Tiles
  /// are first put right in place.
  private func awaitsReturn(_ tries: [LessonRunAnswer]) -> Bool {
    guard let first = tries.first, !first.isCorrect else { return false }
    return tries.count <= (hasWordBank(answer: first.answer) ? 2 : 1)
  }

  enum SecondTurn {
    case owed, played
  }

  /// Whether a missed screen has already been asked again, or nil for one that never is. `answers`:
  /// the ones the run has for it, oldest first.
  func secondTurn(_ answers: [LessonRunAnswer], targetLanguage: String?) -> SecondTurn? {
    let tries = answers.filter { !$0.result.isDisputed }
    guard let first = tries.first, first.counts, !first.isCorrect,
      practice == nil || !first.result.isCorrect,
      comesBack(answer: first.answer, targetLanguage: targetLanguage)
    else { return nil }
    return awaitsReturn(tries) ? .owed : .played
  }

  /// A line missed both built and said would come back as one question asked twice in a row.
  func returnsAs(_ other: LessonStep) -> Bool {
    returnedQuestion != nil && returnedQuestion == other.returnedQuestion
  }

  /// What a missed line asks when it comes back: one said from memory is built, and one read is
  /// heard.
  private var returnedQuestion: String? {
    switch content {
    case .spokenAnswer(let spoken, let listening?):
      listening.sentence.map { "\(spoken.fromMemory == nil ? "heard" : "built"): \($0.sentence)" }
    case .language(let exercise, _) where exercise.kind == .reading:
      exercise.sentence.map { "built: \($0.sentence)" }
    case .language(let exercise, _) where exercise.kind == .listening:
      exercise.sentence.map { "heard: \($0.sentence)" }
    default: nil
    }
  }

  /// Whether a right answer settled this screen, so the server records no more on it.
  func isSettled(by tries: [LessonRunAnswer]) -> Bool {
    tries.contains(where: \.isCorrect) && !awaitsReturn(tries)
  }

  public var isExplaining: Bool {
    kind == .explanation || kind == .workedExample
  }

  public var isQuestion: Bool {
    kind == .activity || kind == .check || kind == .typedAnswer
  }

  /// A written answer; a number typed into a number field is a calculation's answer instead, and
  /// can't be left out.
  public var isWriting: Bool {
    guard case .typedAnswer(let content) = content else {
      return false
    }

    return !content.isNumberAnswer
  }

  /// A listening sentence that is its own answer, as in a lesson in the learner's own language.
  public var isDictation: Bool {
    guard case .language(let exercise, _) = content else {
      return false
    }

    return exercise.kind == .listening && exercise.sentence?.readsItself == true
  }

  /// It speaks for a child who doesn't read yet.
  public var isHeard: Bool { heard != nil }

  public var heard: HeardWriting? {
    switch content {
    case .check(let check): check.heard
    case .explanation(let explanation): explanation.heard
    default: nil
    }
  }

  /// A first miss is given back to fix before it settles.
  func canSelfCorrect(answer: LessonAnswer?) -> Bool {
    isHeard || hasWordBank(answer: answer)
  }

  public func hasWordBank(answer: LessonAnswer?, spokenMode: SpokenAnswerMode? = nil) -> Bool {
    switch content {
    case .language(let exercise, _):
      return [.fillBlank, .listening, .reading, .reply].contains(exercise.kind)
    case .spokenAnswer(_, .some):
      switch answer {
      case .listening, .reading: return true
      default: return spokenMode == .listen || spokenMode == .build
      }
    default:
      return false
    }
  }
}

extension TypedAnswerContent {
  /// Every accepted answer is a number, with an optional currency before it ("R$ 18") or a short
  /// unit after it ("1,5 A", "350 kcal", "20%"): it takes a number field.
  public var isNumberAnswer: Bool {
    guard let acceptedAnswers, !acceptedAnswers.isEmpty else {
      return false
    }

    return acceptedAnswers.allSatisfy { answer in
      answer.trimmingCharacters(in: .whitespacesAndNewlines).wholeMatch(
        of: /(?:\p{Lu}{0,3}\p{Sc}\s?)?[+\-−]?\d[\d.,\s]*(?:\s?[\p{L}%°Ωµ\/²³]{1,6})?/) != nil
    }
  }

  /// A written explanation in the learner's own words (no accepted wordings, not a number).
  public var isOwnWords: Bool {
    !isNumberAnswer && (acceptedAnswers ?? []).isEmpty
  }
}
