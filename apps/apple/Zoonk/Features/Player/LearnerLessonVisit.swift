import SwiftUI

/// Where a lesson's writing stands for the learner who opened it.
enum LessonWriting: Equatable {
  /// Nothing writes it yet: "Write this lesson" on a tap.
  case notStarted
  case writing
  /// Written while its wait offered lessons to try: it opens on the learner's Start.
  case written
  case failed
  case setAside
  case refused(LessonRunRefusal)
}

/// One learner's visit to a lesson of the library: its requests, the set or the goal it counts for,
/// its writing, and what follows its end.
@MainActor
@Observable
final class LearnerLessonVisit: LessonServices {
  let lessonID: String
  private(set) var studySessionID: String?
  /// The set's block the lesson plays, once its stop started.
  private(set) var blockID: String?
  /// A lesson to try, and where: it ends on that place's own ending.
  let tried: TriedLesson?
  var isGuest = false
  /// The learner's active goal, whose clock this visit's first scene and first answer join.
  var goalID: String?
  private(set) var fit: LessonFit?
  private(set) var writing = LessonWriting.notStarted
  private(set) var writingProgress = GenerationWait(kind: .lesson).started
  /// A goal's lesson 1 written while lessons to try are offered waits for the learner's Start, so
  /// nothing opens over the one they're about to pick.
  var holdsWritten = false
  /// What's ready to do while the lesson is written, or instead of it.
  private(set) var alternative: Components.Schemas.ReadyAlternative?

  /// Opened from a public catalog page, where main asks the first question: answering it counts as
  /// main's catalog answer, and a guest's lesson ends with "Build my plan". Opened anywhere else in
  /// the app, a guest's lesson ends as a learner's.
  private let fromCatalog: Bool
  /// The goal whose place opened the lesson (its lesson 1, or one tried in its wait): it counts for
  /// that goal.
  private let startsForGoalID: String?
  /// Starts the set's stop the lesson was opened for, which gives its run a session. It goes with
  /// the run's start, as main's lesson page sends it, so the lesson opens before its block exists.
  private let opensStop: (@MainActor () async -> MutationResult<StudyDestination>)?
  /// The stop opens something else (written again, held by a limit, gone): it opens there instead.
  private let opensElsewhere: @MainActor (StudyDestination) -> Void
  private let dependencies: LessonPlayerDependencies
  private let lessonFinished: @MainActor () -> Void
  let leaveTask: @MainActor () -> Void

  private var api: LessonPlayerAPI { dependencies.api }
  private var cache: AppCache { dependencies.cache }

  @ObservationIgnored private var stopOpening: Task<MutationResult<StudyDestination>, Never>?
  @ObservationIgnored private var progressRun: String?
  /// A visitor's Start, kept until the guest session it began opens the lesson again.
  @ObservationIgnored private var isAsked = false
  /// Reads of a lesson readiness says is written, while the lesson read still trails it.
  @ObservationIgnored private var openTries = 0
  @ObservationIgnored private var reportedFirstScene = false
  @ObservationIgnored private var reportedFirstAnswer = false
  @ObservationIgnored private var reportedAbandonment = false

  init(
    lessonID: String, studySessionID: String?, blockID: String? = nil, fromCatalog: Bool = false,
    tried: TriedLesson? = nil, startsForGoalID: String? = nil,
    dependencies: LessonPlayerDependencies,
    lessonFinished: @escaping @MainActor () -> Void = {},
    leaveTask: @escaping @MainActor () -> Void = {},
    opensStop: (@MainActor () async -> MutationResult<StudyDestination>)? = nil,
    opensElsewhere: @escaping @MainActor (StudyDestination) -> Void = { _ in }
  ) {
    self.lessonID = lessonID
    self.studySessionID = studySessionID
    self.blockID = blockID
    self.fromCatalog = fromCatalog
    self.tried = tried
    self.startsForGoalID = startsForGoalID
    self.dependencies = dependencies
    self.lessonFinished = lessonFinished
    self.leaveTask = leaveTask
    self.opensStop = opensStop
    self.opensElsewhere = opensElsewhere
  }

  var endsAsGuest: Bool { isGuest && fromCatalog }
  /// A lesson tried where a goal is typed ends on the course it's part of, as a guest's does.
  var endsAsTried: Bool { tried == .entry }
  /// The goal whose setup asks for something before the lesson can start.
  var setupGoalID: String? { startsForGoalID ?? goalID }

  var session: LessonSession? { cache.session.authenticatedSession.map(LessonSession.init) }
  var isRestoringSession: Bool { cache.session.state == .restoring }
  var learnerID: String? { cache.session.account?.user.id }

  var asksForSessionFirst: Bool {
    guard fromCatalog || endsAsTried, case .signedOut(sessionEnded: false) = cache.session.state
    else { return false }
    return true
  }

  var isAskedToWrite: Bool { isAsked && session != nil }

  /// A goal's lesson 1 being written over the lessons to try. A limit and a set-aside lesson say
  /// so on the lesson's own page.
  var holdsLessonOne: Bool {
    holdsWritten && [.writing, .written, .failed].contains(writing)
  }

  private func isCurrent(_ session: LessonSession?) -> Bool {
    !Task.isCancelled && self.session == session
  }

  /// A 401 signs the session that opened the lesson out, and the lesson reloads for whoever is
  /// signed in.
  private func write<Value: Sendable>(
    for session: LessonSession?, invalidating domains: Set<DataDomain> = [],
    wrote: (Value) -> Bool = { _ in true }, _ operation: (String) async throws -> Value
  ) async -> MutationResult<Value> {
    await cache.mutate(invalidating: domains, wrote: wrote) { identity in
      guard LessonSession(identity) == session else {
        throw CancellationError()
      }

      return try await operation(identity.bearerToken)
    }
  }

  /// Sent once the learner chose to play, while the lesson is still read, so neither waits on the
  /// other.
  func runRequested() {
    guard let opensStop, stopOpening == nil, studySessionID == nil else { return }
    stopOpening = Task { await opensStop() }
  }

  func openRun() async -> LessonRunOpening {
    guard let stopOpening else { return .open }

    switch await stopOpening.value {
    case .done(.lesson(let lessonID, let sessionID, let blockID)) where lessonID == self.lessonID:
      studySessionID = sessionID
      self.blockID = blockID
      return .open
    case .done(let elsewhere):
      return .elsewhere { [opensElsewhere] in opensElsewhere(elsewhere) }
    case .failed:
      self.stopOpening = nil
      return .refused(.failed)
    case .obsolete:
      self.stopOpening = nil
      return .obsolete
    }
  }

  func cancelRunOpening() {
    stopOpening?.cancel()
  }

  func start(runID: String?, for session: LessonSession?) async
    -> MutationResult<LessonStartOutcome>
  {
    // A run that goes on was already counted as started.
    let runStarted = runID == nil ? dependencies.runStarting(lessonID) : nil
    let api = api

    let started = await write(for: session, invalidating: runID == nil ? [.allowance] : []) {
      token in
      try await api.startLesson(
        id: lessonID, studySessionId: studySessionID, runId: runID, goalID: startsForGoalID,
        token: token)
    }

    if let runStarted, case .done(.success(let run)) = started {
      runStarted(run.saved)
      studySessionID = run.sessionId
    }

    return started
  }

  func check(_ check: LessonCheck, for session: LessonSession?) async
    -> MutationResult<LessonCheckOutcome>
  {
    let api = api
    return await write(
      for: session,
      invalidating: check.practiceAction == .prepare ? [] : [.lessonProgress(lessonID)]
    ) { token in
      try await api.checkStep(
        stepId: check.stepID, answer: check.answer, answeredAt: check.answeredAt,
        attemptId: check.attemptID, durationMs: check.durationMs, runId: check.runID,
        usedHelp: check.usedHelp,
        retryRound: check.retryRound, practiceAction: check.practiceAction,
        recording: check.recording, token: token)
    }
  }

  func keepPlace(_ input: Components.Schemas.LessonPlaceInput, for session: LessonSession?) async
    -> MutationResult<Bool>
  {
    let api = api
    // A place the server left out changed nothing.
    let wrote = { (isKept: Bool) in isKept }
    return await write(for: session, invalidating: [.userProgress], wrote: wrote) { token in
      try await api.updatePlace(id: lessonID, input: input, token: token)
    }
  }

  func updateClock(_ input: Components.Schemas.LessonClockInput, for session: LessonSession?) async
    -> MutationResult<Bool>
  {
    let api = api
    return await write(for: session) { token in
      try await api.updateClock(id: lessonID, input: input, token: token).status != .ignored
    }
  }

  func complete(_ completion: LessonCompletion, for session: LessonSession?) async
    -> MutationResult<LessonCompletionOutcome>
  {
    let api = api
    return await write(
      for: session, invalidating: [.userProgress, .learnerModel, .lessonProgress(lessonID)]
    ) { token in
      try await api.completeLesson(
        id: lessonID, runId: completion.runID,
        skippedWritingStepIds: completion.skippedWritingStepIDs,
        unplayableStepIds: completion.unplayableStepIDs, token: token)
    }
  }

  func completed(_ summary: LessonCompletionSummary, for session: LessonSession?) async {
    lessonFinished()

    if let studySessionID, let block = summary.block {
      dependencies.blockFinished(studySessionID, block)
    }

    if endsAsGuest || endsAsTried, let session {
      fit = await api.getLessonFit(id: lessonID, token: session.id)
    }
  }

  /// "Not now" on the lesson end's offer to check the level, saved with the run that made it; false
  /// when it didn't save.
  func dismissPlacementOffer(runID: String?) async -> Bool {
    guard let runID else {
      return false
    }

    let api = api
    let dismissed = await write(for: session) { token in
      try await api.dismissPlacementOffer(id: lessonID, runId: runID, token: token)
    }

    if case .done(true) = dismissed { return true } else { return false }
  }

  var help: LessonHelp { .all }

  func hint(stepID: String, request: CodeHintRequest, for session: LessonSession?) async
    -> MutationResult<CodeHintOutcome>
  {
    let api = api
    return await write(for: session, invalidating: [.allowance]) { token in
      try await api.hint(stepId: stepID, request: request, token: token)
    }
  }

  func explainAnswer(stepID: String, answer: String, for session: LessonSession?) async
    -> MutationResult<AnswerExplanationOutcome>
  {
    let api = api
    return await write(for: session) { token in
      try await api.explainAnswer(stepId: stepID, answer: answer, token: token)
    }
  }

  func uploadSketch(_ photo: UIImage, stepID: String, runID: String, for session: LessonSession?)
    async -> ActivityAnswer?
  {
    guard let learnerID else { return nil }
    let sketch = Components.Schemas.SketchUpload(runId: runID, stepId: stepID)
    let pathname = "sources/\(learnerID)/sketch-\(UUID().uuidString.lowercased()).jpg"
    do {
      let prepared = try await Task.detached {
        try MaterialPhoto.prepare(photo, named: "sketch.jpg", longSide: 1024)
      }.value
      defer { try? FileManager.default.removeItem(at: prepared.file.deletingLastPathComponent()) }
      let api = api
      guard isCurrent(session) else { return nil }
      let uploaded = await write(for: session) { token in
        try await api.uploadSketch(
          file: prepared.file, pathname: pathname, token: token, sketch: sketch)
      }
      guard case .done = uploaded, isCurrent(session) else { return nil }
      return ActivityAnswer(
        value: .object(["kind": .string("sketchPhoto"), "pathname": .string(pathname)]))
    } catch { return nil }
  }

  func exampleLine(stepID: String, for session: LessonSession) async -> String? {
    await api.getExampleLine(stepId: stepID, token: session.id)
  }

  func writeExampleLines(stepID: String, for session: LessonSession?) async {
    let api = api
    _ = await write(for: session) { token in
      try await api.requestExampleLines(stepId: stepID, token: token)
    }
  }

  func followUnwritten(
    _ outline: LessonOutline, refreshed: Bool, for session: LessonSession?,
    show: @MainActor () -> Void
  ) async -> LessonUnwritten {
    if !refreshed { openTries = 0 }

    guard let session else {
      writing = .notStarted
      show()
      return .stays
    }

    if isAsked {
      isAsked = false
      show()
      return await writeLesson()
    }

    writing = .notStarted
    return await readWriting(refreshed: refreshed, for: session, show: show)
  }

  /// As the learner comes back to a lesson that couldn't be written, which another device may be
  /// writing by now.
  func readFailedWritingAgain() async -> LessonUnwritten {
    guard writing == .failed, let session else {
      return .stays
    }

    return await readWriting(refreshed: false, for: session)
  }

  private func readWriting(
    refreshed: Bool, for session: LessonSession, show: @MainActor () -> Void = {}
  ) async -> LessonUnwritten {
    let shown = writing
    let lesson = await readiness(for: session)
    // A tap made during the read is newer than it.
    guard isCurrent(session), writing == shown else { return .stays }

    alternative = lesson?.alternative?.value1

    switch lesson?.status {
    case .generating: waitForWriting()
    // The lesson read can trail readiness for a moment: it's read again every 2 s, then Try again.
    case .ready where refreshed && openTries >= 10:
      openTries = 0
      return .failed
    case .ready where refreshed:
      openTries += 1
      guard (try? await Task.sleep(for: .seconds(2))) != nil else { return .stays }
      return .readAgain
    case .ready: return .readAgain
    case .failed where lesson?.setAside == true: writing = .setAside
    case .failed, .unrecognized: writing = .failed
    case .notStarted, nil:
      if shown == .failed { return .stays }
      writing = .notStarted
    }

    show()

    return writing == .writing
      ? await followWriting(run: lesson?.generationId, for: session) : .stays
  }

  /// Only on the learner's tap.
  func writeLesson() async -> LessonUnwritten {
    waitForWriting()

    // The session it starts loads the lesson again, which writes it.
    guard let session else {
      isAsked = true

      if await !cache.session.continueAsGuest() {
        isAsked = false
        writing = .failed
      }

      return .stays
    }

    let api = api
    let written = await write(for: session) { token in
      try await api.writeLesson(id: lessonID, token: token)
    }
    guard isCurrent(session) else { return .stays }

    let outcome: LessonWritingOutcome

    switch written {
    case .done(let result): outcome = result
    case .failed: outcome = .failed
    case .obsolete: return .stays
    }

    switch outcome {
    case .ready: return .readAgain
    case .writing(let run): return await followWriting(run: run, for: session)
    case .setAside: writing = .setAside
    case .refused(let refusal): writing = .refused(refusal)
    case .failed: writing = .failed
    }

    return .stays
  }

  private func followWriting(run: String?, for session: LessonSession) async -> LessonUnwritten {
    let lesson = await signingOutOnUnauthorized(session) {
      try await api.followWriting(id: lessonID, run: run, token: session.id) {
        [weak self] run, event in
        self?.recordProgress(event, of: run, for: session)
      }
    }

    guard isCurrent(session), writing == .writing else {
      return .stays
    }

    switch lesson?.status {
    case .ready where holdsWritten: writing = .written
    case .ready: return .readAgain
    case .failed where lesson?.setAside == true: writing = .setAside
    // The follow returns only once no run writes it, so whatever else it says, it wasn't written.
    case .failed, .generating, .notStarted, .unrecognized, nil: writing = .failed
    }

    return .stays
  }

  private func waitForWriting() {
    writing = .writing
    progressRun = nil
    writingProgress = GenerationWait(kind: .lesson).started
  }

  /// A run that takes over from one that stopped starts the steps over.
  private func recordProgress(
    _ event: GenerationEvent, of run: String, for session: LessonSession
  ) {
    guard isCurrent(session) else {
      return
    }

    if run != progressRun {
      progressRun = run
      writingProgress = GenerationWait(kind: .lesson).started
    }

    writingProgress.apply(event)
  }

  private func readiness(for session: LessonSession) async -> Components.Schemas.LessonReadiness? {
    await signingOutOnUnauthorized(session) {
      try await api.getReadiness(id: lessonID, token: session.id)
    }
  }

  /// A 401 signs that identity out, so the screen reloads.
  private func signingOutOnUnauthorized<Value>(
    _ session: LessonSession, _ read: () async throws -> Value
  ) async -> Value? {
    do {
      return try await read()
    } catch APIError.unauthorized {
      await cache.session.expire(AuthenticatedSession(bearerToken: session.id))
      return nil
    } catch {
      return nil
    }
  }

  func soundsEnabled() async -> Bool {
    await dependencies.preferences.load()
    return dependencies.preferences.value?.soundsEnabled ?? true
  }

  /// A guest's switch holds for this lesson only.
  func saveSounds(_ enabled: Bool) async -> Bool {
    isGuest ? true : await dependencies.saveSounds(enabled)
  }

  func saveReadingScript(_ script: ReadingScript, language: String) async -> Bool {
    await dependencies.saveReadingScript(script, language)
  }

  /// Once per visit, as the lesson's first scene shows.
  func reportFirstScene() {
    guard !reportedFirstScene, let goalID else {
      return
    }

    reportedFirstScene = true
    UsageAnalytics.track(
      .onboardingProgressed(.firstSceneVisible(goalID: goalID, lessonID: lessonID), at: .now))
  }

  func track(_ event: LessonEvent) {
    switch event {
    case .answered(let step, let opens, let repeats):
      if !reportedFirstAnswer, let goalID {
        reportedFirstAnswer = true
        UsageAnalytics.track(
          .onboardingProgressed(.firstAnswer(goalID: goalID, lessonID: lessonID), at: .now))
      }

      if step.kind == .hook || (fromCatalog && opens) {
        UsageAnalytics.track(.hookAnswered(lessonID: lessonID))
      }

      if !repeats, case .activity(let content) = step.content {
        UsageAnalytics.track(.activityUsed(lessonID: lessonID, template: content.template))
      }
    case .answerExplained(let stepKind, let verdict):
      UsageAnalytics.track(
        .answerExplained(lessonID: lessonID, stepKind: stepKind, verdict: verdict))
    case .tutorOpened(let offered):
      UsageAnalytics.track(.tutorOpened(lessonID: lessonID, offered: offered))
    case .hintAsked(let template, let number):
      UsageAnalytics.track(
        .activityHintAsked(lessonID: lessonID, template: template, number: number))
    case .hintShown(let template, let number):
      UsageAnalytics.track(
        .activityHintShown(lessonID: lessonID, template: template, number: number))
    case .matchedAfterHint(let template):
      UsageAnalytics.track(.activityMatchedAfterHint(lessonID: lessonID, template: template))
    case .solutionShown(let template):
      UsageAnalytics.track(.activitySolutionShown(lessonID: lessonID, template: template))
    case .selfChecked:
      UsageAnalytics.track(.activitySelfChecked(lessonID: lessonID))
    case .left(let state):
      // Once, the first time the learner leaves a started lesson unfinished.
      guard !reportedAbandonment, let event = AnalyticsEvent.abandonment(of: state) else {
        return
      }

      reportedAbandonment = true
      UsageAnalytics.track(event)
    }
  }
}

extension LessonSession {
  init(_ session: AuthenticatedSession) {
    self.init(id: session.bearerToken)
  }
}
