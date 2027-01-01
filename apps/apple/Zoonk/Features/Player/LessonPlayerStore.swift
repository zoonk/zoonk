import Foundation
import Observation
import UIKit

/// Every result is published only for the session that asked for it.
@MainActor
@Observable
final class LessonPlayerStore {
  enum Screen: Equatable {
    case loading
    case failed
    case notFound
    case updateNeeded
    case sessionRequired(LessonOutline?)
    case setupRequired(String?)
    /// The screens are being written, or wait for the learner to ask for them.
    case waiting(LessonOutline, LessonWriting)
    case playing
  }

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

  private enum ClockSend {
    case sending
    case sent
    case failed
  }

  enum Explanation: Equatable {
    case loading
    case explained(String)
    case refused(LessonRunRefusal)
    case failed
  }

  let lessonId: String
  private(set) var studySessionId: String?
  /// The set's block the lesson plays, once its stop started.
  private(set) var blockId: String?
  /// Starts the set's stop the lesson was opened for, which gives its run a session. It goes with
  /// the run's start, as main's lesson page sends it, so the lesson opens before its block exists.
  private let opensStop: (@MainActor () async -> MutationResult<StudyDestination>)?
  /// The stop opens something else (written again, held by a limit, gone): it opens there instead.
  private let opensElsewhere: @MainActor (StudyDestination) -> Void
  private var stopOpening: Task<MutationResult<StudyDestination>, Never>?
  private var activated: Bool
  /// Set the first time the learner taps or presses a key in the lesson on this visit (`act`). A
  /// run that starts after that keeps their screen; one that starts before resumes them at their
  /// furthest screen.
  private var acted = false
  private var workedHere: Set<String> = []
  private var starting: Task<Void, Never>?
  /// The start didn't get through. The lesson plays on, and the next answer or Continue sends it
  /// again.
  private var startFailed = false
  private(set) var isVisible = true
  private var hasLeft = false
  private var clock: (input: Components.Schemas.LessonClockInput, send: ClockSend)?
  /// Every clock change on its way, with the restart an ignored one waits for.
  private var clockSends: [UUID: Task<Void, Never>] = [:]
  /// Opened from a public catalog page, where main asks the first question: answering it counts as
  /// main's catalog answer, and a guest's lesson ends with "Build my plan". Opened anywhere else in
  /// the app, a guest's lesson ends as a learner's.
  private let fromCatalog: Bool
  /// A lesson to try, and where: it ends on that place's own ending.
  let tried: TriedLesson?
  /// The goal whose place opened the lesson (its lesson 1, or one tried in its wait): it counts for
  /// that goal.
  private let startsForGoalID: String?
  private var firstAnswer: String?
  private(set) var screen = Screen.loading
  private(set) var writingProgress = GenerationWait(kind: .lesson).started
  private var progressRun: String?
  /// Reads of a lesson readiness says is written, while the lesson read still trails it.
  private var openTries = 0
  /// A goal's lesson 1 written while lessons to try are offered waits for the learner's Start, so
  /// nothing opens over the one they're about to pick.
  var holdsWritten = false
  /// What's ready to do while the lesson is written, or instead of it.
  private(set) var alternative: Components.Schemas.ReadyAlternative?
  private(set) var lesson: PlayableLesson?
  /// What a drawn lesson's screens and map are drawn from.
  private(set) var drawing: DrawingStage?
  @ObservationIgnored private var drawnPlayers: [String: DrawnPlayer] = [:]
  private var placings: [String: DrawnPlacing] = [:]
  private var deferredChange: String?
  private(set) var state: LessonPlayerState? {
    didSet {
      if let id = state?.currentStep?.id, id != oldValue?.currentStep?.id,
        case .ready(let current) = lessonResource.value
      {
        deferredChange =
          current.appliedFigures.contains { $0.stepId == id } ? nil : current.pendingChangeId
      }
      // An offer is its screen's: once the learner leaves that screen it's dropped, so coming
      // back to it asks nothing until they tap Ask again.
      if let offer = askingOffer, offer.stepId != state?.currentStep?.id {
        askingOffer = nil
      }
      if state?.currentStep?.id != oldValue?.currentStep?.id {
        helpSeen = false
        isPaused = false
      }
    }
  }
  private(set) var soundsEnabled = true
  private(set) var savingSounds = false
  var settingSaveFailed = false
  private var scriptSwitch: Task<Void, Never>?
  private(set) var explanations: [String: Explanation] = [:]
  /// Each spoken screen's wrong take that "I said it right" can take back, kept while the run is.
  private(set) var spokenDisputes: [String: SpokenTakeDispute] = [:]
  private(set) var exampleLines: [String: String] = [:]
  private(set) var fit: LessonFit?
  var isGuest = false
  /// The learner's active goal, whose clock this visit's first scene and first answer join.
  var goalID: String?
  var endsAsGuest: Bool { isGuest && fromCatalog }
  /// A lesson tried where a goal is typed ends on the course it's part of, as a guest's does.
  var endsAsTried: Bool { tried == .entry }
  /// From a send that failed until every held answer is saved, so a lesson that opens with answers
  /// held and sends them at once never shows it.
  var hasUnsavedAnswers: Bool { sendFailed && !held.isEmpty }
  /// "I can't talk now" lasts the rest of the learner's day on this device. Taking it back on the
  /// screen it left the lesson's speaking out from puts the speaking back.
  var cantTalkToday: Bool {
    didSet {
      choices.setChosenToday(.cantTalk, cantTalkToday)

      changeWhatCanBeAnswered { state in
        if cantTalkToday {
          leaveOutSpeaking(&state, opening: false)
        } else if state.skipRestore?.notice == .speakingSkipped {
          state.restoreSkipped()
        }
      }
    }
  }
  /// "I can't listen now" lasts the rest of the learner's day on this device, as music's by-ear
  /// questions keep it.
  var cantListenToday: Bool {
    didSet {
      choices.setChosenToday(.cantListen, cantListenToday)

      if cantListenToday {
        changeWhatCanBeAnswered { state in
          leaveOutDictation(&state)
          leaveOutSpeaking(&state, opening: false)
        }
      }
    }
  }
  /// The screen and answer round whose "From the lesson" is open, so a fold keeps it open and the
  /// screen's next round starts it folded.
  var openRecap: String?
  private(set) var explaining: String?
  private var asksAfterExplain = false
  /// On this visit to the screen: the learner opened the buddy, which has nothing left to offer.
  private var helpSeen = false
  /// On this visit to the screen: they've touched nothing for long past its reading time.
  var isPaused = false
  /// Any touch or scroll on the screen: a learner who touches it isn't stuck.
  var touches = 0
  var isAsking = false
  private var askingOffer: LessonTutorOffer?
  /// The lesson shows as a spread, where Ask and Explain open beside it; elsewhere they're sheets.
  var isSpread = false {
    didSet {
      if !isSpread, oldValue {
        explaining = nil
      }
    }
  }

  private let api: LessonPlayerAPI
  private let cache: AppCache
  private let preferences: Resource<LearningPreferences>
  private let saveSounds: @MainActor (Bool) async -> Bool
  private let saveReadingScript: @MainActor (ReadingScript, _ language: String) async -> Bool
  private let lessonResource: Resource<LessonLoad>
  private var session: SessionStore { cache.session }
  private let choices: LessonTodayChoices
  /// The device records spoken answers.
  private let canRecord: Bool
  private let defaults: UserDefaults
  private let blockFinished: @MainActor (_ sessionID: String, BlockMoment) -> Void
  private let lessonFinished: @MainActor () -> Void
  /// Called as the run's start is sent; the call it returns says whether the learner saved the
  /// lesson, as the run started.
  private let runStarting: @MainActor (_ lessonID: String) -> @MainActor (_ saved: Bool) -> Void
  private var identity: AuthenticatedSession?
  /// A visitor's Start, kept until the guest session it began opens the lesson again.
  private var isAsked = false
  private(set) var openedAt = Date.now
  /// The lesson's example lines are written once, after the learner's first action.
  private var exampleLinesWriting: Task<Void, Never>?
  private var exampleLinesWritten = false
  private(set) var refusedSteps: Set<String> = []
  private(set) var held: [HeldAnswer] = []
  private var heldOnDevice: HeldLessonAnswers?
  private var placeSaves: LessonPlaceSaves?
  private var localPlace: LessonPlace?
  private var isMidPart = false
  private var originalPractice: LessonPlayerState?
  private var replayRound = 0
  private var sendFailed = false
  /// Each screen's held answers being sent now, so finishing waits for them.
  private var saving: [String: Task<Void, Never>] = [:]
  private var sendAgain: Set<String> = []
  private var reportedAbandonment = false
  private var reportedFirstScene = false
  private var reportedFirstAnswer = false
  @ObservationIgnored let promptAudio = LessonPromptAudio()
  @ObservationIgnored var isRecordingAnswer = false
  @ObservationIgnored private(set) var enteredReply: String?
  /// By screen and round: a retry's work stays while the learner looks back at its first attempt.
  @ObservationIgnored private var works: [WorkKey: ActivityWork] = [:]

  init(
    lessonId: String, studySessionId: String?, fromCatalog: Bool = false,
    tried: TriedLesson? = nil, startsForGoalID: String? = nil, firstAnswer: String? = nil,
    activated: Bool = false,
    api: LessonPlayerAPI,
    cache: AppCache,
    preferences: Resource<LearningPreferences>,
    saveSounds: @escaping @MainActor (Bool) async -> Bool = { _ in false },
    saveReadingScript: @escaping @MainActor (ReadingScript, String) async -> Bool = { _, _ in
      false
    },
    lessonResource: Resource<LessonLoad>,
    choices: LessonTodayChoices = .standard,
    canRecord: Bool = true,
    defaults: UserDefaults = .standard,
    blockFinished: @escaping @MainActor (_ sessionID: String, BlockMoment) -> Void = { _, _ in },
    lessonFinished: @escaping @MainActor () -> Void = {},
    runStarting: @escaping @MainActor (_ lessonID: String) -> @MainActor (_ saved: Bool) -> Void = {
      _ in { _ in }
    },
    blockId: String? = nil,
    opensStop: (@MainActor () async -> MutationResult<StudyDestination>)? = nil,
    opensElsewhere: @escaping @MainActor (StudyDestination) -> Void = { _ in }
  ) {
    self.lessonId = lessonId
    self.studySessionId = studySessionId
    self.blockId = blockId
    self.opensStop = opensStop
    self.opensElsewhere = opensElsewhere
    self.fromCatalog = fromCatalog
    self.tried = tried
    self.startsForGoalID = startsForGoalID
    self.firstAnswer = firstAnswer
    self.activated = activated
    self.api = api
    self.cache = cache
    self.preferences = preferences
    self.saveSounds = saveSounds
    self.saveReadingScript = saveReadingScript
    self.lessonResource = lessonResource
    self.choices = choices
    self.canRecord = canRecord
    self.defaults = defaults
    self.blockFinished = blockFinished
    self.lessonFinished = lessonFinished
    self.runStarting = runStarting
    cantTalkToday = choices.isChosenToday(.cantTalk)
    cantListenToday = choices.isChosenToday(.cantListen)
  }

  /// A 401 signs the session that opened the lesson out, and the lesson reloads for whoever is
  /// signed in.
  private func write<Value: Sendable>(
    invalidating domains: Set<DataDomain> = [], _ operation: (String) async throws -> Value
  ) async -> MutationResult<Value> {
    let expected = identity

    return await cache.mutate(invalidating: domains) { identity in
      guard identity == expected else {
        throw CancellationError()
      }

      return try await operation(identity.bearerToken)
    }
  }

  /// The figure the buddy drew for this screen. A drawn screen keeps its own, as on main.
  func appliedFigure(for stepId: String) -> Components.Schemas.AppliedFigure? {
    guard case .ready(let current) = lessonResource.value,
      state?.steps[stepId]?.drawnExplanation == nil
    else { return nil }
    // One this version can't draw leaves the screen as the lesson has it.
    return current.appliedFigures.first {
      $0.stepId == stepId && $0.changeId != deferredChange
        && ActivityRendererRegistry.app.drawing($0.content) != nil
    }
  }

  var pendingChangeId: String? {
    guard case .ready(let current) = lessonResource.value else { return nil }
    return current.pendingChangeId
  }

  func followDrawings() async {
    for _ in 0..<15 {
      guard pendingChangeId != nil, let identity else { return }
      try? await Task.sleep(for: .seconds(4))
      guard !Task.isCancelled, isCurrent(identity) else { return }
      await lessonResource.refresh()
    }
  }

  func work(for stepId: String, round: Int) -> ActivityWork {
    let key = WorkKey(stepId: stepId, round: round)

    if let kept = works[key] {
      return kept
    }

    let template: String? =
      if case .activity(let content) = state?.steps[stepId]?.content, content.practice != nil {
        content.template
      } else { nil }
    let work = ActivityWork(template: template, fields: state?.drafts[stepId]?.work ?? [:]) {
      [weak self] fields in
      guard let self, state?.currentStep?.id == stepId, state?.practiceView == .exercise,
        state?.phase == .playing,
        (state?.rounds[stepId] ?? 0) == round
      else { return }
      act()
      workedHere.insert(stepId)
      state?.editPractice(work: fields)
      savePlace()
    }
    works[key] = work
    return work
  }

  /// Ask stays open as the lesson moves on, and only the screen an offer was made about starts with
  /// it, so moving on never asks again.
  func startingOffer(about stepId: String?) -> LessonTutorOffer? {
    askingOffer.flatMap { $0.stepId == stepId ? $0 : nil }
  }

  func ask(suggestionId: String? = nil) {
    helpSeen = true
    askingOffer = lesson?.tutorSuggestions.first { $0.id.rawValue == suggestionId }.map {
      LessonTutorOffer(suggestion: $0, stepId: state?.currentStep?.id)
    }
    isAsking = true
  }

  /// An unwritten lesson waits for the learner's tap, since writing it runs AI.
  func load(refresh: Bool = false) async {
    hasLeft = false
    let identity = session.authenticatedSession

    if fromCatalog || endsAsTried, case .signedOut(sessionEnded: false) = session.state,
      self.identity == nil
    {
      screen = .sessionRequired(nil)
      return
    }

    // Another session's answers are never sent with this one's.
    if identity != self.identity {
      if self.identity != nil {
        activated = false
        firstAnswer = nil
      }
      refusedSteps = []
      held = []
      heldOnDevice = nil
      placeSaves = nil
      localPlace = nil
      clock = nil
    }

    starting?.cancel()
    starting = nil
    startFailed = false
    if identity == self.identity, case .refused = state?.run, !refresh {
      state?.retryRun()
      beginStart()
      await starting?.value
      return
    }
    self.identity = identity
    let isAsked = isAsked && identity != nil
    self.isAsked = false
    if !isAsked { screen = .loading }

    do {
      forgetAnotherDaysWords()
      let revision = lessonResource.revision
      if !refresh, identity != nil, case .ready(let cached) = lessonResource.value,
        cached.targetLanguage == nil || !lessonResource.isInvalidated
      {
        showLesson(cached)
        if activated { beginStart() }
      }
      if refresh || !activated {
        await lessonResource.refresh()
      } else {
        await lessonResource.load()
      }
      guard isCurrent(identity) else { return }
      // A failed refresh keeps the cached outline. Don't treat it as a new response and
      // restart the generation-status loop after the server said the lesson was ready.
      guard !refresh || lessonResource.revision != revision else {
        screen = .failed
        return
      }

      guard let load = lessonResource.value else {
        if case .failed(let error) = lessonResource.state {
          throw error
        }
        return
      }

      switch load {
      case .sessionRequired(let outline):
        screen = .sessionRequired(outline)
      case .notGenerated(let outline) where isAsked:
        screen = .waiting(outline, .notStarted)
        await writeLesson()
      case .notGenerated(let outline):
        await showWaiting(outline, identity: identity, refreshed: refresh)
      case .ready(let lesson):
        openTries = 0
        guard identity != nil else {
          screen = .sessionRequired(
            LessonOutline(id: lesson.id, title: lesson.title, description: ""))
          return
        }
        if screen != .playing || (!activated && self.lesson != lesson) {
          showLesson(lesson)
        }
        if activated {
          beginStart()
          await starting?.value
        }
      }
    } catch is CancellationError {
      return
    } catch APIError.notFound {
      screen = .notFound
    } catch APIError.updateNeeded {
      screen = .updateNeeded
    } catch {
      screen = .failed
    }
  }

  /// A language lesson opens with the words due back today, so a copy read ahead on another day is
  /// read again, however recent.
  private func forgetAnotherDaysWords() {
    if case .ready(let cached) = lessonResource.value, cached.targetLanguage != nil,
      let readOn = cached.readOn, readOn != choices.today()
    {
      lessonResource.invalidate()
    }
  }

  private func showLesson(_ lesson: PlayableLesson) {
    if screen != .playing { openedAt = .now }
    self.lesson = lesson
    if drawing?.book.id != lesson.drawing?.id {
      drawing = lesson.drawing.map { DrawingStage(DrawingBook($0)) }
    }
    drawnPlayers = [:]
    placings = [:]
    originalPractice = nil
    var state = LessonPlayerState(
      lessonId: lesson.id, steps: playable(lesson.steps, of: lesson),
      openers: firstAnswer == nil ? openers(of: lesson) : [],
      hasMap: lesson.summary != nil, targetLanguage: lesson.targetLanguage)
    leaveOutDictation(&state)
    localPlace = nil
    heldOnDevice = session.account.map {
      HeldLessonAnswers(
        learnerId: $0.user.id, lessonId: lesson.id, defaults: defaults, guestRuns: lesson.guestRuns,
        guestIds: lesson.guestIds)
    }
    let unsent = keptAnswers(lesson).map(\.runAnswer)
    let known = lesson.resume.adding(held: unsent, on: state.steps).filter {
      state.steps[$0.stepId] != nil
    }
    placeSaves = session.authenticatedSession.flatMap {
      LessonPlaceSaves(
        lessonId: lesson.id, identity: $0, cache: cache, api: api, defaults: defaults,
        guestIds: lesson.guestIds)
    }
    state.resume(
      from: known,
      place: placeSaves?.restoring(lesson.place, order: state.lessonOrder) ?? lesson.place)
    enteredReply = activated && known.isEmpty && lesson.place == nil ? state.currentStep?.id : nil
    workedHere = []
    if let firstAnswer, state.results.isEmpty {
      state.pickFirst(firstAnswer)
      workedHere.formUnion(state.results.keys)
    }
    leaveOutSpeaking(&state, opening: true)
    self.state = state
    works = [:]
    acted = false
    restoreWritten()
    screen = .playing
    if !activated { placeSaves?.send() }
  }

  /// It counts as work done on this visit, so the run that starts leaves the learner on its screen.
  private func restoreWritten() {
    guard let id = state?.currentStep?.id, state?.phase == .playing, state?.answers[id] == nil,
      let answer = heldOnDevice?.written()[id]
    else { return }
    state?.select(answer, for: id)
    workedHere.insert(id)
    acted = true
  }

  private func keptAnswers(_ lesson: PlayableLesson) -> [HeldAnswer] {
    (heldOnDevice?.read() ?? []).filter { answer in
      let counts = answer.runId != nil || stillCounts(answer, in: lesson)
      if !counts { heldOnDevice?.drop(answer) }
      return counts
    }
  }

  /// An answer kept without a run can come back to a lesson written again since, and nothing on the
  /// server says which version it was given on. It still counts on a screen that's still there and
  /// grades it as the learner saw it graded.
  private func stillCounts(_ answer: HeldAnswer, in lesson: PlayableLesson) -> Bool {
    guard answer.answeredAt.timeIntervalSinceNow > -7 * 86400,
      let step = (lesson.steps + lesson.openers).first(where: { $0.id == answer.stepId })
    else { return false }

    if let grade = LessonGrading.grade(answer.answer, step: step) {
      return grade.isCorrect == answer.grade.isCorrect
    }

    // Some activities are graded by the canvas that draws them.
    return step.kind == .activity
  }

  /// Gives the answers kept without a run the one the lesson's start gave.
  private func holdInRun(_ runId: String) {
    for index in held.indices where held[index].runId == nil {
      held[index].runId = runId
      heldOnDevice?.keep(held[index])
    }
  }

  func leave() {
    hasLeft = true
    scriptSwitch?.cancel()
    settingSaveFailed = false
    for player in drawnPlayers.values { player.leave() }
    guard localPlace == nil || state?.runId != nil else { return }
    starting?.cancel()
    stopOpening?.cancel()
  }

  @discardableResult
  func setVisible(_ visible: Bool) -> Task<Void, Never>? {
    isVisible = visible
    return sendClock()
  }

  @discardableResult
  private func sendClock() -> Task<Void, Never>? {
    guard var next = clock?.input, let identity, session.authenticatedSession == identity else {
      return nil
    }

    if (next.state == .running) != isVisible {
      next.sequence += 1
      next.state = isVisible ? .running : .paused
    } else if clock?.send != .failed {
      return nil
    }

    let input = next
    let api = api
    let cache = cache
    let lessonId = lessonId

    // A pause must outlive the disappearing player; the request keeps only its original session.
    let key = UUID()
    let send = Task { [weak self] in
      defer { self?.clockSends[key] = nil }
      let updated = await cache.mutate { current in
        guard current == identity else { throw CancellationError() }
        return try await api.updateClock(id: lessonId, input: input, token: current.bearerToken)
      }

      guard let self, self.clock?.input == input else { return }

      // The server dropped this clock, so running counts only once Start gives a new one.
      guard input.state == .running, case .done(let result) = updated,
        result.status == .ignored, self.isCurrent(identity)
      else {
        if case .failed = updated {
          self.clock?.send = .failed
        } else {
          self.clock?.send = .sent
        }
        return
      }

      let studySessionId = self.studySessionId
      let restarted = await self.write { token in
        try await api.startLesson(
          id: lessonId, studySessionId: studySessionId, runId: input.runId, goalID: startsForGoalID,
          token: token)
      }

      guard self.isCurrent(identity), self.clock?.input.clockId == input.clockId else { return }

      guard case .done(.success(let run)) = restarted, run.runId == input.runId else {
        if self.clock?.input == input { self.clock?.send = .failed }
        return
      }

      self.startClock(run)
    }

    clock = (input, .sending)
    clockSends[key] = send
    return send
  }

  /// Sends again a clock change that didn't get through, then waits until none is on its way, the
  /// one a restart sends on its new clock included.
  private func flushClock() async {
    sendClock()
    while let sending = clockSends.values.first {
      await sending.value
    }
  }

  private func startClock(_ run: LessonRunStart) {
    clock = run.clockId.map {
      (.init(clockId: $0, runId: run.runId, sequence: 0, state: .running), .sent)
    }
    sendClock()
  }

  func activate() {
    // A restored lesson or deep link cannot owe preparation until a learner acts.
    activated = true
    // VoiceOver and Switch Control run a control's action with no touch for the player's root to
    // see, so with them each of the learner's actions counts.
    if UIAccessibility.isVoiceOverRunning || UIAccessibility.isSwitchControlRunning {
      acted = true
    }
    beginStart()
  }

  func act() {
    if let step = state?.currentStep, step.kind == .activity { workedHere.insert(step.id) }
    acted = true
    activate()
  }

  private func beginStart() {
    beginStopOpening()
    guard starting == nil, let lesson, let identity else { return }
    starting = Task { await start(lesson, identity: identity) }
  }

  /// Sent once the learner chose to play, while the lesson is still read, so neither waits on the
  /// other.
  private func beginStopOpening() {
    guard let opensStop, stopOpening == nil, studySessionId == nil, activated else { return }
    stopOpening = Task { await opensStop() }
  }

  /// False when the stop opens something else, or didn't start: the run waits for a session.
  private func openedStop() async -> Bool {
    guard let stopOpening else { return true }

    switch await stopOpening.value {
    case .done(.lesson(let lessonID, let sessionID, let blockID)) where lessonID == lessonId:
      studySessionId = sessionID
      blockId = blockID
      return true
    case .done(let elsewhere):
      if !hasLeft && !Task.isCancelled { opensElsewhere(elsewhere) }
      return false
    case .failed:
      self.stopOpening = nil
      failStart()
      return false
    case .obsolete:
      self.stopOpening = nil
      return false
    }
  }

  /// Only an answer that couldn't be saved says so.
  private func failStart() {
    startFailed = true
    sendFailed = !held.isEmpty
  }

  private func restartFailed() {
    guard startFailed else { return }
    startFailed = false
    starting = nil
    beginStart()
  }

  func ensureRun() async -> Bool {
    activate()
    restartFailed()
    await starting?.value
    return state?.runId != nil && !Task.isCancelled
  }

  /// The run a recording of this screen names: an opener's own lesson would take it for its own.
  func openedRun(on stepId: String) -> String? {
    state?.openerIds.contains(stepId) == true ? state?.runId : nil
  }

  func ensureRunForAnswer() async -> Bool {
    let identity = identity
    guard await ensureRun() else { return false }
    await spokenDisputes.values.settlePendingDisputes()
    return isCurrent(identity)
  }

  private func start(_ lesson: PlayableLesson, identity: AuthenticatedSession?) async {
    guard let identity else {
      screen = .sessionRequired(
        LessonOutline(id: lesson.id, title: lesson.title, description: ""))
      return
    }

    guard await openedStop(), isCurrent(identity) else { return }

    let api = api
    let studySessionId = studySessionId
    let preferences = preferences
    async let sounds: Void = preferences.load()

    // Answers held from an earlier visit go first, so the run they place the learner by has them;
    // the run starts whatever happened to them.
    held = keptAnswers(lesson)
    if placeSaves == nil {
      placeSaves = LessonPlaceSaves(
        lessonId: lesson.id, identity: identity, cache: cache, api: api, defaults: defaults,
        guestIds: lesson.guestIds)
    }
    sendUnsaved()
    await heldAnswersSent()
    await placeSaves?.sending?.value
    guard isCurrent(identity) else { return }

    let runStarted = runStarting(lesson.id)
    let started = await write(invalidating: [.allowance]) {
      token in
      try await api.startLesson(
        id: lesson.id, studySessionId: studySessionId, goalID: startsForGoalID, token: token)
    }

    await sounds
    guard isCurrent(identity) else { return }

    let run: LessonStartOutcome

    switch started {
    case .done(let result): run = result
    case .failed: run = .failure(.failed)
    case .obsolete: return
    }

    switch run {
    case .success(let run):
      runStarted(run.saved)
      startClock(run)
      self.studySessionId = run.sessionId
      let drafts = state?.drafts ?? [:]
      let place = placeSaves?.restoring(run.place, order: lesson.steps.map(\.id)) ?? run.place
      holdInRun(run.runId)
      placeSaves?.start(runId: run.runId, order: lesson.steps.map(\.id))
      func start(_ player: inout LessonPlayerState?) {
        player?.startRun(
          runId: run.runId, answers: run.answers,
          place: place, held: held.map(\.runAnswer),
          startedAt: run.startedAt, hyperdrive: run.hyperdrive,
          optionalStepIds: run.optionalStepIds,
          keepsScreen: acted, workedStepIds: workedHere)
      }
      start(&state)
      if originalPractice != nil { start(&originalPractice) }
      // A drawing they haven't touched opens as it ended on another device.
      drawnPlayers = drawnPlayers.filter { id, player in
        player.hasTouched || player.isDone || state?.hasPlayed(id) != true
      }
      if !acted {
        placings = [:]
        works = works.filter { key, _ in drafts[key.stepId] == state?.drafts[key.stepId] }
      }
      sendUnsaved()
    case .setupRequired:
      screen = .setupRequired(startsForGoalID ?? goalID)
      return
    case .failure(.failed): failStart()
    case .failure(let refusal): self.state?.refuseRun(refusal)
    }
    guard var state = self.state else { return }

    leaveOutDictation(&state)
    leaveOutSpeaking(&state, opening: true)

    // "Skip writing questions today" lasts the rest of the learner's day on this device.
    if choices.isChosenToday(.cantWrite) {
      state.skipWriting(opening: true)
    }

    self.lesson = lesson
    self.state = state
    openRecap = nil
    soundsEnabled = preferences.value?.soundsEnabled ?? true
    screen = .playing
  }

  /// Every few seconds, as the API asks, until the pictures come or the wait ends.
  func followLatePictures() async {
    while !Task.isCancelled, let state, let identity,
      state.steps.values.contains(where: \.imagePending)
    {
      let isLastRead = !state.steps.values.contains { $0.isWaitingForPicture(openedAt: openedAt) }

      if !isLastRead {
        try? await Task.sleep(for: .seconds(4))
      }

      await lessonResource.refresh()
      guard isCurrent(identity) else { return }

      if case .ready(let lesson) = lessonResource.value {
        self.state?.applyPictures(from: lesson.steps)
      }

      // A numbered picture that never came leaves its question out once the wait is over.
      self.state?.leaveOutLostPictures(openedAt: openedAt)

      if isLastRead {
        return
      }
    }
  }

  /// The learner's first action writes the example lines, never the lesson's opening.
  private func writeExampleLinesOnce() {
    guard exampleLinesWriting == nil,
      let first = lesson?.steps.first(where: { $0.exampleLineSlot != nil })
    else {
      return
    }

    let api = api
    exampleLinesWriting = Task {
      _ = await write { token in try await api.requestExampleLines(stepId: first.id, token: token) }
      await loadExampleLines(afterWrite: true)
    }
  }

  /// Read as the lesson opens, so a screen already has its line when it shows, and again once the
  /// lesson's write settles, which wins: what the learner shared can change while it's open.
  func loadExampleLines(afterWrite: Bool = false) async {
    guard let identity, let lesson else { return }
    exampleLinesWritten = exampleLinesWritten || afterWrite

    for step in lesson.steps where step.exampleLineSlot != nil {
      let line = await api.getExampleLine(stepId: step.id, token: identity.bearerToken)
      guard isCurrent(identity), !Task.isCancelled, afterWrite == exampleLinesWritten else {
        return
      }
      exampleLines[step.id] = line
    }
  }

  /// A screen this build can't play is passed with Continue and sent with the lesson's completion.
  var playable: (LessonStep) -> LessonStep = ActivityRendererRegistry.app.playable

  private func playable(_ steps: [LessonStep], of lesson: PlayableLesson) -> [LessonStep] {
    steps.map { playable($0.drawable(on: drawing?.book, hasIcons: lesson.icons != nil)) }
  }

  /// The lesson is whole without one this build can't play.
  private func openers(of lesson: PlayableLesson) -> [LessonStep] {
    playable(lesson.openers, of: lesson).filter { $0.kind != .unsupported }
  }

  /// The screen's own play on the drawing, kept while the lesson is open. One passed on an earlier
  /// visit shows how it ended.
  func drawnPlayer(for step: LessonStep) -> DrawnPlayer? {
    if let kept = drawnPlayers[step.id] { return kept }
    guard let drawing else { return nil }
    let player = DrawnPlayer(step, isPast: state?.hasPlayed(step.id) == true, book: drawing.book)
    player?.touched = { [weak self] in self?.act() }
    player?.finished = { [weak self] in self?.played(step) }
    player?.missed = { [weak self] in self?.state?.missTry(step.id) }
    drawnPlayers[step.id] = player
    return player
  }

  /// The drawing or the tool on this screen did its thing, and opens as it ended from now on.
  func played(_ step: LessonStep) {
    guard state?.hasPlayed(step.id) == false else { return }
    act()
    workedHere.insert(step.id)
    state?.play(step.id)
    savePlace()
  }

  func placing(on step: LessonStep) -> DrawnPlacing? {
    if let kept = placings[step.id] { return kept }
    guard case .activity(let content) = step.content, let board = content.drawn,
      let fields = try? content.fields(as: CategorizeFields.self)
    else { return nil }
    return DrawnPlacing(
      board, fields: fields, isDone: state?.results[step.id] != nil,
      saved: state?.drafts[step.id]?.work[DrawnPlacing.draftKey])
  }

  /// The last one in its place answers the board.
  func place(on groupId: String, in step: LessonStep) {
    guard state?.phase == .playing, var placing = placing(on: step),
      let isRight = placing.tap(groupId)
    else { return }
    act()
    workedHere.insert(step.id)
    placings[step.id] = placing
    state?.editPractice(work: placing.draft)
    Sounds.shared.play(isRight ? .right : .select, silent: !soundsEnabled)

    if let answer = placing.answer {
      state?.select(.activity(answer), for: step.id)
      savePlace()
      Task { await check() }
    } else {
      savePlace()
      announcePolitely(
        placing.inHand.map {
          isRight
            ? [LessonRichText.spoken($0.text), LessonRichText.spoken($0.ask)].joinedSentences()
            : String(localized: "Not quite: \(LessonRichText.spoken($0.why))", table: "Activities")
        } ?? "")
    }
  }

  /// A listening sentence that is its own answer can't be read instead without giving the answer
  /// away, so while the learner can't listen it's left out too, as core leaves out one with no sound.
  private func leaveOutDictation(_ state: inout LessonPlayerState) {
    guard cantListenToday else { return }
    state.skipSteps(state.queue.filter { state.steps[$0]?.isDictation == true })
  }

  /// A lesson the change leaves with nothing to answer is saved.
  private func changeWhatCanBeAnswered(_ change: (inout LessonPlayerState) -> Void) {
    guard var state else { return }
    let wasEnded = state.completion != nil
    let before = state.currentStep?.id
    change(&state)
    self.state = state
    if before != state.currentStep?.id { savePlace() }

    if !wasEnded {
      finishIfCompleted()
    }
  }

  /// A spoken screen nobody can say or listen to now is left out. The learner's "I can't talk now"
  /// can be turned back on; a device that can't record has nothing to turn back on.
  private func leaveOutSpeaking(_ state: inout LessonPlayerState, opening: Bool) {
    guard !canRecord || cantTalkToday else { return }
    let cantListen = cantListenToday
    state.skipSpeaking(undoable: canRecord, opening: opening) {
      $0.isUnanswerableAloud(canSpeak: false, cantListen: cantListen)
    }
  }

  /// `refreshed`: the lesson was just read again for readiness that said it's written.
  private func showWaiting(
    _ outline: LessonOutline, identity: AuthenticatedSession?, refreshed: Bool
  ) async {
    guard let identity else {
      screen = .waiting(outline, .notStarted)
      return
    }

    let shown = screen
    let lesson = await readiness(outline.id, identity: identity)
    // A tap made during the read is newer than it.
    guard isCurrent(identity), screen == shown else { return }

    alternative = lesson?.alternative?.value1

    switch lesson?.status {
    case .generating: waitForWriting(outline)
    // The lesson read can trail readiness for a moment: it's read again every 2 s, then Try again.
    case .ready where refreshed && openTries >= 10:
      openTries = 0
      screen = .failed
    case .ready where refreshed:
      openTries += 1
      guard (try? await Task.sleep(for: .seconds(2))) != nil else { return }
      await load(refresh: true)
    case .ready: await load(refresh: true)
    case .failed where lesson?.setAside == true: screen = .waiting(outline, .setAside)
    case .failed, .unrecognized: screen = .waiting(outline, .failed)
    case .notStarted, nil:
      if shown == .waiting(outline, .failed) { return }
      screen = .waiting(outline, .notStarted)
    }

    if case .waiting(_, .writing) = screen {
      await followWriting(outline, run: lesson?.generationId, identity: identity)
    }
  }

  /// As the learner comes back to a lesson that couldn't be written, which another device may be
  /// writing by now.
  func readFailedWritingAgain() async {
    guard case .waiting(let outline, .failed) = screen else {
      return
    }

    await showWaiting(outline, identity: identity, refreshed: false)
  }

  /// Once a written lesson's wait moves on.
  func open() async {
    guard case .waiting(_, .written) = screen else {
      return
    }

    await load(refresh: true)
  }

  /// Only on the learner's tap.
  func writeLesson() async {
    guard case .waiting(let outline, _) = screen else {
      return
    }

    waitForWriting(outline)

    // The session it starts loads the lesson again, which writes it.
    guard let identity else {
      isAsked = true

      if await !session.continueAsGuest() {
        isAsked = false
        screen = .waiting(outline, .failed)
      }

      return
    }

    let api = api
    let written = await write { token in try await api.writeLesson(id: outline.id, token: token) }
    guard isCurrent(identity) else { return }

    let outcome: LessonWritingOutcome

    switch written {
    case .done(let result): outcome = result
    case .failed: outcome = .failed
    case .obsolete: return
    }

    switch outcome {
    case .ready: await load(refresh: true)
    case .writing(let run): await followWriting(outline, run: run, identity: identity)
    case .setAside: screen = .waiting(outline, .setAside)
    case .refused(let refusal): screen = .waiting(outline, .refused(refusal))
    case .failed: screen = .waiting(outline, .failed)
    }
  }

  private func followWriting(
    _ outline: LessonOutline, run: String?, identity: AuthenticatedSession
  ) async {
    let lesson = await signingOutOnUnauthorized(identity) {
      try await api.followWriting(id: outline.id, run: run, token: identity.bearerToken) {
        [weak self] run, event in
        self?.recordProgress(event, of: run, for: identity)
      }
    }

    guard !Task.isCancelled, isCurrent(identity), case .waiting(_, .writing) = screen else {
      return
    }

    switch lesson?.status {
    case .ready where holdsWritten: screen = .waiting(outline, .written)
    case .ready: await load(refresh: true)
    case .failed where lesson?.setAside == true: screen = .waiting(outline, .setAside)
    // The follow returns only once no run writes it, so whatever else it says, it wasn't written.
    case .failed, .generating, .notStarted, .unrecognized, nil:
      screen = .waiting(outline, .failed)
    }
  }

  private func waitForWriting(_ outline: LessonOutline) {
    screen = .waiting(outline, .writing)
    progressRun = nil
    writingProgress = GenerationWait(kind: .lesson).started
  }

  /// A run that takes over from one that stopped starts the steps over.
  private func recordProgress(
    _ event: GenerationEvent, of run: String, for identity: AuthenticatedSession
  ) {
    guard isCurrent(identity) else {
      return
    }

    if run != progressRun {
      progressRun = run
      writingProgress = GenerationWait(kind: .lesson).started
    }

    writingProgress.apply(event)
  }

  private func readiness(_ lessonId: String, identity: AuthenticatedSession) async
    -> Components.Schemas.LessonReadiness?
  {
    await signingOutOnUnauthorized(identity) {
      try await api.getReadiness(id: lessonId, token: identity.bearerToken)
    }
  }

  /// A 401 signs that identity out, so the screen reloads.
  private func signingOutOnUnauthorized<Value>(
    _ identity: AuthenticatedSession, _ read: () async throws -> Value
  ) async -> Value? {
    do {
      return try await read()
    } catch APIError.unauthorized {
      await session.expire(identity)
      return nil
    } catch {
      return nil
    }
  }

  func select(_ answer: LessonAnswer?) {
    guard let stepId = state?.currentStep?.id else { return }
    act()
    workedHere.insert(stepId)

    if answer?.isPick == true, state?.phase == .playing, state?.answers[stepId] != answer {
      Sounds.shared.play(.select, silent: !soundsEnabled)
    }

    if case .activity(let submitted) = answer, submitted.kind == "revealed" {
      state?.usedHint(on: stepId)
    }
    state?.select(answer, for: stepId)
    if state?.practiceView == .exercise { savePlace() }
  }

  var practiceTakes: [String: VoiceRecording] = [:]

  private func photoAttempt(_ answer: LessonAnswer) -> String? {
    guard case .activity(let photo) = answer, case .string(let path) = photo.value["pathname"]
    else { return nil }
    return path.components(separatedBy: "/sketch-").last?.components(separatedBy: ".").first
  }

  func uploadSketch(_ image: UIImage, stepId: String, reopened: String?) async -> ActivityAnswer? {
    guard let identity, let userID = session.account?.user.id else { return nil }
    if reopened == nil {
      guard await ensureRunForAnswer(), state?.currentStep?.id == stepId else { return nil }
    }
    guard let runId = reopened ?? state?.runId else { return nil }
    let sketch = Components.Schemas.SketchUpload(runId: runId, stepId: stepId)
    let pathname = "sources/\(userID)/sketch-\(UUID().uuidString.lowercased()).jpg"
    do {
      let prepared = try await Task.detached {
        try MaterialPhoto.prepare(image, named: "sketch.jpg", longSide: 1024)
      }.value
      defer { try? FileManager.default.removeItem(at: prepared.file.deletingLastPathComponent()) }
      let api = api
      guard isCurrent(identity) else { return nil }
      let uploaded = await write(invalidating: []) { token in
        try await api.uploadSketch(
          file: prepared.file, pathname: pathname, token: token, sketch: sketch)
      }
      guard case .done = uploaded, isCurrent(identity) else { return nil }
      return ActivityAnswer(
        value: .object(["kind": .string("sketchPhoto"), "pathname": .string(pathname)]))
    } catch { return nil }
  }

  func submitPractice(
    _ action: Components.Schemas.LessonStepCheckInput.PracticeActionPayload?, stepId: String,
    reopened: String?, clip: VoiceRecording? = nil, usedHelp: Bool = false,
    sketch: ActivityAnswer? = nil, attemptId: String? = nil, retrySketch: Bool = false
  ) async -> LessonStepResult? {
    if reopened == nil {
      guard await ensureRunForAnswer(), state?.currentStep?.id == stepId else { return nil }
    }
    guard let runId = reopened ?? state?.runId else { return nil }
    let api = api
    let photoId = sketch.flatMap { photoAttempt(.activity($0)) }
    let retry = retrySketch || (state?.practicingAgain == true && reopened == nil)
    let output = await write(invalidating: action == .prepare ? [] : [.lessonProgress(lessonId)]) {
      token in
      try await api.checkStep(
        stepId: stepId, answer: .activity(sketch ?? .assignment([:])),
        attemptId: photoId ?? attemptId ?? clip?.attemptId ?? UUID().uuidString,
        durationMs: clip?.durationMs ?? 0,
        runId: runId, usedHelp: usedHelp, retryRound: retry ? 0 : nil, practiceAction: action,
        recording: clip?.audio, token: token)
    }
    guard case .done(.checked(let result)) = output else { return nil }
    if sketch != nil || result.practiceStatus == "deferred" || result.answerText != nil {
      lessonResource.invalidate()
    }
    guard reopened == nil, state?.currentStep?.id == stepId else { return result }
    if let transcript = result.answerText {
      let answer = LessonAnswer.activity(.assignment(["transcript": transcript]))
      practiceTakes[stepId] = clip
      if retry {
        originalPractice?.replacePracticeResult(answer, result: result, round: replayRound)
        state = originalPractice
        originalPractice = nil
      } else {
        state?.select(answer, for: stepId)
        state?.resolve(stepId, result: result, counts: false)
      }
      savePlace()
    } else if result.practiceStatus == "deferred" && clip == nil {
      leavePractice(stepId)
    }
    return result
  }

  func leavePractice(_ stepId: String) {
    guard state?.currentStep?.id == stepId else { return }
    if originalPractice != nil {
      goBack()
      return
    }
    state?.skipSteps([stepId])
    savePlace()
    finishIfCompleted()
  }

  func repeatPractice() {
    guard state?.practiceView == .debrief else { return }
    act()
    if originalPractice == nil { originalPractice = state }
    replayRound -= 1
    state?.repeatPractice(round: replayRound)
  }

  func showPracticeHint() {
    guard let step = state?.currentStep, state?.practiceView == .exercise else { return }
    act()
    workedHere.insert(step.id)
    state?.nextHint()
    savePlace()
  }

  func tryAgain() {
    act()
    state?.tryAgain()
  }

  func explain(_ visit: String) {
    isAsking = false
    explaining = visit
  }

  func closeExplain() {
    explaining = nil
  }

  func askFromExplain() {
    explaining = nil

    if isSpread {
      ask()
    } else {
      asksAfterExplain = true
    }
  }

  func explainSheetClosed() {
    guard asksAfterExplain else { return }
    asksAfterExplain = false
    ask()
  }

  func setSoundsEnabled(_ enabled: Bool, in request: VisitRequest<Bool>) {
    guard !savingSounds else { return }
    let previous = soundsEnabled
    soundsEnabled = enabled
    guard !isGuest else { return }

    savingSounds = true
    request.run { [self, identity] in
      defer { savingSounds = false }
      guard session.authenticatedSession == identity else { return nil }
      let saved = await saveSounds(enabled)
      guard session.authenticatedSession == identity else { return nil }
      if !saved { soundsEnabled = previous }
      return saved
    }
  }

  /// The lesson read in the language's other alphabet, or back in the lessons' own. It shows switched
  /// at once; once it's saved, the lesson is read again in it, in place. A save or a read that fails
  /// leaves the lesson in its old letters and says so, and switching again tries both again.
  func readInOtherScript(_ on: Bool) {
    guard let scripts = lesson?.scripts, let other = scripts.other,
      let own = scripts.choices.first?.code
    else {
      return
    }

    let script = on ? other.code : own
    let shown = scripts.current

    guard script != shown else {
      return
    }

    lesson?.scripts?.current = script
    settingSaveFailed = false
    scriptSwitch?.cancel()

    let identity = identity
    let save = saveReadingScript

    scriptSwitch = Task { [weak self] in
      let saved = await save(script, scripts.language)

      guard let self, !Task.isCancelled, isCurrent(identity) else {
        return
      }

      guard saved else {
        lesson?.scripts?.current = shown
        settingSaveFailed = true
        return
      }

      await lessonResource.refresh()

      guard !Task.isCancelled, isCurrent(identity) else {
        return
      }

      guard case .ready(let fresh) = lessonResource.value, fresh.scripts?.current == script else {
        lesson?.scripts?.current = shown
        settingSaveFailed = true
        return
      }

      showScript(of: fresh)
    }
  }

  /// The title, every screen and each checked answer take their words in the new alphabet; the
  /// open screen starts clean, since what it offers to pick was written in the other one. Every
  /// activity's held work goes too, so a checked one draws its answer in the new letters.
  private func showScript(of fresh: PlayableLesson) {
    lesson = fresh
    state?.showWords(of: playable(fresh.steps + fresh.openers, of: fresh))
    works.removeAll()
  }

  /// The learner looks stuck on the screen in view and hasn't opened the buddy there.
  var offersHelp: Bool {
    guard let state, !helpSeen else { return false }
    return state.isStruggling || (isPaused && state.quickCheck == nil)
  }

  private func savePlace() {
    guard let identity, isCurrent(identity), let state,
      let place = state.place(after: localPlace, workedStepIds: workedHere), place != localPlace
    else { return }
    originalPractice?.keepRetry(from: place)
    localPlace = place
    placeSaves?.keep(place, runId: state.runId, waits: isMidPart)
  }

  /// A running set keeps its place on every sound. Mid-part the server can have it a little later;
  /// once a part ends or the set stops, it gets the latest at once.
  func keepSet(_ set: PlayWork, for stepId: String, isMidPart: Bool) {
    self.isMidPart = isMidPart
    work(for: stepId, round: state?.rounds[stepId] ?? 0).set(set, for: PlayWork.draftKey)
    self.isMidPart = false
    if !isMidPart { placeSaves?.send() }
  }

  func continueLesson() {
    if let originalPractice {
      state = originalPractice
      self.originalPractice = nil
    }
    act()
    explaining = nil
    writeExampleLinesOnce()
    sendUnsaved()
    leaveSpokenTake()
    leaveDrawing()
    let quick = state?.quickCheck != nil
    if let step = state?.currentStep, step.kind == .workedExample {
      workedHere.insert(step.id)
    }
    state?.continueLesson()
    enteredReply = state?.currentStep?.id
    if !quick { savePlace() }
    finishIfCompleted()
  }

  func goBack() {
    if let originalPractice {
      state = originalPractice
      self.originalPractice = nil
      return
    }
    act()
    explaining = nil
    leaveSpokenTake()
    leaveDrawing()
    state?.goBack()
  }

  private func leaveDrawing() {
    if let stepId = state?.currentStep?.id { drawnPlayers[stepId]?.leave() }
  }

  /// The verdict's bar goes with its screen, and the take's audio with it.
  private func leaveSpokenTake() {
    if let stepId = state?.currentStep?.id {
      spokenDisputes[stepId]?.release()
    }
  }

  func explainFirst() {
    if let stepId = state?.currentStep?.id { workedHere.insert(stepId) }
    act()
    writeExampleLinesOnce()
    state?.explainFirst()
    savePlace()
  }

  func knowThis() {
    act()
    writeExampleLinesOnce()
    state?.knowThis()
  }

  func dontKnow() {
    act()
    guard let stepId = state?.currentStep?.id else { return }
    workedHere.insert(stepId)
    state?.dontKnow(stepId)
    heldOnDevice?.keepWritten(nil, for: stepId)
    savePlace()
  }

  func skipWriting() {
    activate()
    choices.setChosenToday(.cantWrite, true)
    state?.skipWriting()
    savePlace()
    finishIfCompleted()
  }

  /// Once per visit, as the lesson's first scene shows.
  func reportFirstScene() {
    guard !reportedFirstScene, let goalID, state?.currentStep != nil else {
      return
    }

    reportedFirstScene = true
    UsageAnalytics.track(
      .onboardingProgressed(.firstSceneVisible(goalID: goalID, lessonID: lessonId), at: .now))
  }

  func reportAbandonment() {
    guard !reportedAbandonment, let state, let event = AnalyticsEvent.abandonment(of: state) else {
      return
    }

    reportedAbandonment = true
    UsageAnalytics.track(event)
  }

  /// "Turn back on" takes back the choice that left screens out, and they come back.
  func restoreSkipped() {
    if state?.skipRestore?.notice == .speakingSkipped {
      cantTalkToday = false
    } else {
      choices.setChosenToday(.cantWrite, false)
      state?.restoreSkipped()
    }
  }

  /// Device-graded answers show their verdict at once and are recorded in the background.
  func check(gradeActivity: ((ActivityStepContent, ActivityAnswer) -> Bool)? = nil) async {
    guard let state, state.phase == .playing, let step = state.currentStep,
      let answer = state.answers[step.id]
    else {
      return
    }

    act()
    writeExampleLinesOnce()

    if step.handsOn != nil, case .activity(let tried) = answer, tried.kind != "revealed",
      let grade = LessonGrading.grade(answer, step: step, gradeActivity: gradeActivity),
      !grade.isCorrect, grade.unscored != true
    {
      self.state?.missTry(LessonStepResult(grade))
      return
    }

    let durationMs = Int(Date.now.timeIntervalSince(state.stepStartedAt) * 1000)

    if !reportedFirstAnswer, let goalID {
      reportedFirstAnswer = true
      UsageAnalytics.track(
        .onboardingProgressed(.firstAnswer(goalID: goalID, lessonID: lessonId), at: .now))
    }

    if step.kind == .hook
      || (fromCatalog && firstAnswer == nil && step.id == state.lessonOrder.first)
    {
      UsageAnalytics.track(.hookAnswered(lessonID: state.lessonId))
    }

    if !state.practicingAgain, case .activity(let content) = step.content {
      UsageAnalytics.track(.activityUsed(lessonID: state.lessonId, template: content.template))
    }

    if !state.practicingAgain, !step.requestsFeedback,
      let grade = LessonGrading.grade(answer, step: step, gradeActivity: gradeActivity)
    {
      let attemptId = UUID().uuidString.lowercased()

      // Held before anything moves on, so finishing waits for it.
      if answer.isRecorded {
        let usedHelp = state.helped.contains(step.id)
        hold(
          HeldAnswer(
            stepId: step.id, answer: answer, attemptId: attemptId, runId: self.state?.runId,
            durationMs: durationMs, usedHelp: usedHelp, grade: grade, answeredAt: .now))
      }

      self.state?.resolve(
        step.id, result: LessonStepResult(grade, attemptId: attemptId),
        counts: answer.isRecorded && grade.unscored != true)
      if step.kind == .hook || step.practice != nil { savePlace() }
      sendUnsaved()
      finishIfCompleted()
      return
    }

    guard
      let attemptId = self.state?.startChecking(
        newAttemptId: photoAttempt(answer) ?? UUID().uuidString.lowercased())
    else {
      return
    }

    if state.runId == nil { heldOnDevice?.keepWritten(answer, for: step.id) }
    let identity = identity
    let canAnswer = await ensureRunForAnswer()
    if state.practicingAgain {
      sendUnsaved()
      await heldAnswersSent()
    }
    guard isCurrent(identity) else { return }
    guard canAnswer, let runId = self.state?.runId,
      !state.practicingAgain || !held.contains(where: { $0.stepId == step.id })
    else {
      self.state?.failChecking()
      return
    }

    guard self.state?.phase == .checking, self.state?.currentStep?.id == step.id else { return }

    let api = api
    let usedHelp = state.helped.contains(step.id)
    let checked = await write(invalidating: [.lessonProgress(lessonId)]) { token in
      try await api.checkStep(
        stepId: step.id, answer: answer, attemptId: attemptId, durationMs: durationMs, runId: runId,
        usedHelp: usedHelp, retryRound: state.practicingAgain ? (state.isSecondTry ? 1 : 0) : nil,
        token: token)
    }

    guard self.state?.currentStep?.id == step.id,
      self.state?.rounds[step.id] == state.rounds[step.id]
    else { return }
    switch checked {
    case .done(.checked(var result)):
      heldOnDevice?.keepWritten(nil, for: step.id)
      if result.practiceStatus == "deferred" {
        self.state?.failChecking()
        leavePractice(step.id)
        return
      }
      result.answerText = answer.text
      if state.practicingAgain {
        originalPractice?.replacePracticeResult(answer, result: result, round: replayRound)
        self.state = originalPractice
        originalPractice = nil
        savePlace()
        return
      }
      self.state?.resolve(step.id, result: result, counts: result.checked)
      if step.practice != nil { savePlace() }
      sendUnsaved()
    case .done(.failed), .done(.refused), .failed:
      self.state?.failChecking()
    case .obsolete:
      break
    }
  }

  func resolveSpoken(_ verdict: SpokenAnswerVerdict, stepId: String) {
    guard let step = state?.steps[stepId] else { return }
    state?.resolve(
      stepId, result: LessonStepResult(verdict, on: step), counts: verdict.checked)

    if let dispute = verdict.dispute, let attemptId = verdict.attemptId,
      state?.results[stepId]?.attemptId == attemptId
    {
      dispute.onDisputed = { [weak self] in self?.state?.dispute(stepId, attemptId: attemptId) }
      spokenDisputes[stepId]?.release()
      spokenDisputes[stepId] = dispute
    }

    sendUnsaved()
  }

  /// Each screen sends its held answers oldest first, so a miss lands before its retry, and stops at
  /// its first failure. Screens send at once, a screen already sending goes on to what was held
  /// since, and each save sends the screens that stopped again, including one whose send was out
  /// when the save came and then failed.
  func sendUnsaved() {
    restartFailed()
    sendClock()
    placeSaves?.send()
    for stepId in Set(held.map(\.stepId)) {
      guard saving[stepId] == nil else {
        sendAgain.insert(stepId)
        continue
      }

      saving[stepId] = Task {
        while let next = held.first(where: { $0.stepId == stepId }), let runId = next.runId {
          sendAgain.remove(stepId)

          if await record(next, runId: runId) {
            sendUnsaved()
          } else if !sendAgain.contains(stepId) {
            break
          }
        }

        sendAgain.remove(stepId)
        saving[stepId] = nil
      }
    }
  }

  private func heldAnswersSent() async {
    while let sending = saving.values.first {
      await sending.value
    }
  }

  private func hold(_ answer: HeldAnswer) {
    held.append(answer)
    heldOnDevice?.keep(answer)
  }

  /// Kept when the send fails, a 401 included; let go once the server has it or refuses it for good
  /// (the run ended, the answer doesn't fit the screen).
  private func record(_ answer: HeldAnswer, runId: String) async -> Bool {
    let identity = identity
    await spokenDisputes.values.settlePendingDisputes()
    guard isCurrent(identity) else { return false }

    let api = api
    let recorded = await write(invalidating: [.lessonProgress(lessonId)]) { token in
      try await api.checkStep(
        stepId: answer.stepId, answer: answer.answer,
        answeredAt: answer.isBeforeRun == true ? answer.answeredAt : nil,
        attemptId: answer.attemptId,
        durationMs: answer.durationMs, runId: runId, usedHelp: answer.usedHelp,
        token: token)
    }

    guard isCurrent(identity) else { return false }
    switch recorded {
    case .done(.checked(let verdict)):
      refusedSteps.remove(answer.stepId)
      release(answer)
      originalPractice?.confirm(
        answer.stepId, attemptId: answer.attemptId, savedMistake: verdict.savedMistake)
      state?.confirm(
        answer.stepId, attemptId: answer.attemptId, savedMistake: verdict.savedMistake)
      return true
    case .done(.refused):
      refusedSteps.insert(answer.stepId)
      release(answer)
      return true
    case .done(.failed), .failed, .obsolete:
      sendFailed = true
      return false
    }
  }

  private func release(_ answer: HeldAnswer) {
    held.removeAll { $0.attemptId == answer.attemptId }
    heldOnDevice?.drop(answer)

    if held.isEmpty {
      sendFailed = false
    }
  }

  func usedHint(on stepId: String) {
    state?.usedHint(on: stepId)
  }

  /// Only on the learner's tap: it may run AI.
  func hint(stepId: String, request: CodeHintRequest) async -> CodeHintOutcome? {
    guard state?.currentStep?.id == stepId, state?.phase == .playing, state?.quickCheck == nil
    else { return nil }
    let api = api
    let result = await write(invalidating: [.allowance]) { token in
      try await api.hint(stepId: stepId, request: request, token: token)
    }
    guard state?.currentStep?.id == stepId, state?.phase == .playing else { return nil }
    switch result {
    case .done(let outcome): return outcome
    case .failed: return .failed
    case .obsolete: return nil
    }
  }

  func explainAnswer() async {
    guard let step = state?.currentStep, case .typedAnswer(let text) = state?.answers[step.id]
    else {
      return
    }

    explanations[step.id] = .loading
    let api = api
    let explained = await write { token in
      try await api.explainAnswer(stepId: step.id, answer: text, token: token)
    }

    switch explained {
    case .done(.explained(let explanation)): explanations[step.id] = .explained(explanation)
    case .done(.refused(let refusal)): explanations[step.id] = .refused(refusal)
    case .done(.failed), .failed: explanations[step.id] = .failed
    case .obsolete: explanations[step.id] = nil
    }
  }

  private func finishIfCompleted() {
    guard state?.completion?.status == .saving else { return }
    Task { await saveCompletion() }
  }

  /// "Not now" on the lesson end's offer to check the level, saved with the run that made it; false
  /// when it didn't save.
  func dismissPlacementOffer() async -> Bool {
    guard let runId = state?.runId else {
      return false
    }

    let api = api
    let lessonId = lessonId
    let dismissed = await write { token in
      try await api.dismissPlacementOffer(id: lessonId, runId: runId, token: token)
    }

    if case .done(true) = dismissed { return true } else { return false }
  }

  func finish() async {
    state?.completionSaving()
    await saveCompletion()
  }

  func retryFailedFinish() async {
    guard state?.completion?.status == .failed else { return }
    await finish()
  }

  private func saveCompletion() async {
    guard await ensureRun() else {
      state?.completionFailed()
      return
    }
    let identity = identity

    guard let runId = state?.runId, let token = identity?.bearerToken else {
      state?.completionFailed()
      return
    }

    // Every answer reaches the server before the run is finished, other windows' included. This
    // window's answers keep the order they were given, so a clock set back can't send a retry
    // before its miss; only another window's answers are placed by time.
    let othersHeld = (lesson.map(keptAnswers) ?? [])
      .filter { kept in !held.contains { $0.attemptId == kept.attemptId } }
      .sorted { $0.answeredAt < $1.answeredAt }

    for other in othersHeld {
      let later = held.firstIndex { $0.stepId == other.stepId && $0.answeredAt > other.answeredAt }
      held.insert(other, at: later ?? held.endIndex)
    }
    holdInRun(runId)

    sendUnsaved()
    await heldAnswersSent()
    await spokenDisputes.values.settlePendingDisputes()
    // The run's study time counts up to its clock's latest transition, so that lands first.
    await flushClock()
    guard isCurrent(identity) else { return }

    guard held.isEmpty else {
      state?.completionFailed()
      return
    }

    let api = api
    let lessonId = lessonId
    let studySessionId = studySessionId
    let skippedWritingStepIds = state?.skippedOwnWritingStepIds ?? []
    let unplayableStepIds = state?.unplayableStepIds ?? []

    let completed = await write(invalidating: [
      .userProgress, .learnerModel, .lessonProgress(lessonId),
    ]) { token in
      try await api.completeLesson(
        id: lessonId, runId: runId, skippedWritingStepIds: skippedWritingStepIds,
        unplayableStepIds: unplayableStepIds, token: token)
    }

    switch completed {
    case .done(.completed(let summary)):
      // The run ended, so its clock sends nothing more.
      clock = nil
      placeSaves?.finished(runId: runId)
      state?.completionSaved(summary)
      lessonFinished()

      if let studySessionId, let block = summary.block {
        blockFinished(studySessionId, block)
      }

      if endsAsGuest || endsAsTried {
        fit = await api.getLessonFit(id: lessonId, token: token)
      }
    case .done(.incomplete):
      // The run is missing an answer: the server's answers say which screen to go back to, and
      // the lesson read again has any picture a left-out question was waiting for.
      async let pictures: Void = lessonResource.refresh()
      let restarted = await write { token in
        try await api.startLesson(
          id: lessonId, studySessionId: studySessionId, runId: runId, goalID: startsForGoalID,
          token: token)
      }
      await pictures
      guard isCurrent(identity) else { return }

      if case .done(.success(let run)) = restarted, run.runId == runId {
        startClock(run)
        let steps: [LessonStep] =
          if case .ready(let lesson) = lessonResource.value {
            playable(lesson.steps, of: lesson)
          } else {
            []
          }
        state?.resync(
          answers: run.answers, place: run.place,
          optionalStepIds: run.optionalStepIds, lesson: steps)
        savePlace()
      } else if case .obsolete = restarted {
        return
      } else {
        state?.completionFailed()
      }
    case .done(.failed), .failed:
      state?.completionFailed()
    case .obsolete:
      break
    }
  }

  private func isCurrent(_ identity: AuthenticatedSession?) -> Bool {
    !Task.isCancelled && session.authenticatedSession == identity
  }
}

extension LessonAnswer: PickableAnswer {
  var text: String? {
    switch self {
    case .typedAnswer(let text), .spokenAnswer(let text): text
    case .reading(let words), .reply(let words), .listening(let words): words.joined(separator: " ")
    default: nil
    }
  }

  var isPick: Bool {
    switch self {
    case .typedAnswer, .spokenAnswer, .fillBlank, .reading, .reply, .listening: false
    default: true
    }
  }
}

private struct WorkKey: Hashable {
  let stepId: String
  let round: Int
}
