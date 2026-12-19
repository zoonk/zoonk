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
  private var isVisible = true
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
  /// A world's kept decision the lesson opens on, once: the screen it's made on, which the run
  /// places the learner at in place of its own, as main's page does.
  private var replay: String?
  private var replayPlace: LessonPlace?
  private(set) var screen = Screen.loading
  private(set) var writingProgress = GenerationWait(kind: .lesson).started
  private(set) var writingKind = GenerationWait.Kind.lesson
  private var progressRun: String?
  /// Reads of a lesson readiness says is written, while the lesson read still trails it.
  private var openTries = 0
  /// A goal's lesson 1 written while lessons to try are offered waits for the learner's Start, so
  /// nothing opens over the one they're about to pick.
  var holdsWritten = false
  /// What's ready to do while the lesson is written, or instead of it.
  private(set) var alternative: Components.Schemas.ReadyAlternative?
  private(set) var lesson: PlayableLesson?
  private(set) var state: LessonPlayerState? {
    didSet {
      // An offer is its screen's: once the learner leaves that screen it's dropped, so coming
      // back to it asks nothing until they tap Ask again.
      if let offer = askingOffer, offer.stepId != state?.currentStep?.id {
        askingOffer = nil
      }
    }
  }
  private(set) var soundsEnabled = true
  private(set) var savingSounds = false
  var settingSaveFailed = false
  private var scriptSwitch: Task<Void, Never>?
  /// Read as the lesson shows, so a case's intro names its people before the learner acts.
  let challengeTeamResource: Resource<[String]>?
  var challengeTeam: [String] { challengeTeamResource?.value ?? [] }
  /// Only a lesson with a case reads its team.
  var readsChallengeTeam: [any CachedResource] {
    guard let challengeTeamResource,
      lesson?.steps.contains(where: { $0.kind == .challenge }) == true
    else { return [] }
    return [challengeTeamResource]
  }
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
  private var askAfterExplain: String??
  private(set) var struggleSeen: String?
  /// Any touch or scroll on the screen: a learner who touches it isn't stuck.
  var touches = 0
  var isAsking = false
  private var askingOffer: LessonTutorOffer?
  /// The lesson shows as a spread, where Ask and Explain open beside it; elsewhere they're sheets.
  /// Kept by the stage, which measures it. One open as a sheet moves beside the lesson when it
  /// spreads, as rotating an iPad does; once beside it, closing iPhone Duo or rotating back doesn't
  /// bring its sheet back.
  var isSpread = false {
    didSet {
      if isSpread {
        isAskingInSheet = false
      } else if oldValue {
        explaining = nil
      }
    }
  }
  /// Ask was opened where it's a sheet over the lesson. Only such a tap shows the sheet: closing
  /// iPhone Duo with Ask beside the lesson keeps the lesson in view, and opening it again brings Ask
  /// back beside it.
  private(set) var isAskingInSheet = false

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
  /// Called as the run's start is sent; the call it returns says whether the learner saved the
  /// lesson, as the run started.
  private let runStarting: @MainActor (_ lessonID: String) -> @MainActor (_ saved: Bool) -> Void
  private var identity: AuthenticatedSession?
  private(set) var openedAt = Date.now
  /// The lesson's example lines are written once, after the learner's first action.
  private var exampleLinesWriting: Task<Void, Never>?
  /// Saves the learner made in this lesson that don't wait on a screen: their order pick, their
  /// runs and rules. Leaving the lesson never cancels them.
  private var learnerWrites: [Task<Void, Never>] = []
  private var ruleDrafts: [String: SituationRuleDraft] = [:]
  private var exampleLinesWritten = false
  /// Device-graded answers the server hasn't taken yet, oldest first: the lesson can't finish
  /// without them.
  private(set) var refusedSteps: Set<String> = []
  private(set) var held: [HeldAnswer] = []
  /// Device-graded answers given before the run started, held with its id once it does.
  private var heldForRun: [(_ runId: String) -> HeldAnswer] = []
  private var heldOnDevice: HeldLessonAnswers?
  private var placeSaves: LessonPlaceSaves?
  private var localPlace: LessonPlace?
  private var sendFailed = false
  /// Each screen's held answers being sent now, so finishing waits for them.
  private var saving: [String: Task<Void, Never>] = [:]
  private var sendAgain: Set<String> = []
  private var reportedAbandonment = false
  private var reportedFirstScene = false
  private var reportedFirstAnswer = false
  @ObservationIgnored let promptAudio = LessonPromptAudio()
  @ObservationIgnored private(set) var enteredReply: String?
  /// By screen and round: a retry's work stays while the learner looks back at its first attempt.
  @ObservationIgnored private var works: [WorkKey: ActivityWork] = [:]
  /// The forms the lesson's first explanation flips between, for a learner with a goal.
  private(set) var forms: LessonForms?
  /// The worlds this lesson kept a run or a rule in, so its end can open them.
  private(set) var keptWorlds: [SituationWorld] = []
  @ObservationIgnored private var situationWrites: Task<Void, Never>?

  init(
    lessonId: String, studySessionId: String?, fromCatalog: Bool = false,
    tried: TriedLesson? = nil, startsForGoalID: String? = nil, firstAnswer: String? = nil,
    replay: String? = nil, activated: Bool = false,
    api: LessonPlayerAPI,
    cache: AppCache,
    preferences: Resource<LearningPreferences>,
    saveSounds: @escaping @MainActor (Bool) async -> Bool = { _ in false },
    saveReadingScript: @escaping @MainActor (ReadingScript, String) async -> Bool = { _, _ in
      false
    },
    lessonResource: Resource<LessonLoad>,
    challengeTeam: Resource<[String]>? = nil,
    choices: LessonTodayChoices = .standard,
    canRecord: Bool = true,
    defaults: UserDefaults = .standard,
    blockFinished: @escaping @MainActor (_ sessionID: String, BlockMoment) -> Void = { _, _ in },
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
    self.replay = replay
    self.activated = activated
    self.api = api
    self.cache = cache
    self.preferences = preferences
    self.saveSounds = saveSounds
    self.saveReadingScript = saveReadingScript
    self.lessonResource = lessonResource
    self.challengeTeamResource = challengeTeam
    self.choices = choices
    self.canRecord = canRecord
    self.defaults = defaults
    self.blockFinished = blockFinished
    self.runStarting = runStarting
    cantTalkToday = choices.isChosenToday(.cantTalk)
    cantListenToday = choices.isChosenToday(.cantListen)
  }

  /// A 401 signs the session that opened the lesson out, and the lesson reloads for whoever is
  /// signed in.
  private func write<Value: Sendable>(
    invalidating domains: Set<DataDomain> = [], wrote: (Value) -> Bool = { _ in true },
    _ operation: (String) async throws -> Value
  ) async -> MutationResult<Value> {
    let expected = identity

    return await cache.mutate(invalidating: domains, wrote: wrote) { identity in
      guard identity == expected else {
        throw CancellationError()
      }

      return try await operation(identity.bearerToken)
    }
  }

  private func changePresentation(
    goalId: String, action: String, form: LessonForm, stepId: String
  ) async -> LessonPresentation? {
    let api = api
    let lessonId = lessonId
    let result = await write { token in
      try await api.changePresentation(
        goalId: goalId, lessonId: lessonId, action: action, form: form, stepId: stepId,
        token: token)
    }

    if case .done(let view) = result { return view }
    return nil
  }

  func work(for stepId: String, round: Int) -> ActivityWork {
    let key = WorkKey(stepId: stepId, round: round)

    if let kept = works[key] {
      return kept
    }

    let work = ActivityWork()
    works[key] = work
    return work
  }

  /// Ask stays open as the lesson moves on, and only the screen an offer was made about starts with
  /// it, so moving on never asks again.
  func startingOffer(about stepId: String?) -> LessonTutorOffer? {
    askingOffer.flatMap { $0.stepId == stepId ? $0 : nil }
  }

  func ask(suggestionId: String? = nil, sendsAtOnce: Bool = false) {
    if state?.struggleOffer != nil {
      struggleSeen = state?.currentStep?.id
    }

    askingOffer = lesson?.tutorSuggestions.first { $0.id.rawValue == suggestionId }.map {
      LessonTutorOffer(suggestion: $0, stepId: state?.currentStep?.id, sendsAtOnce: sendsAtOnce)
    }
    isAskingInSheet = !isSpread
    isAsking = true
  }

  /// What the buddy offers beside the lesson. Beside a screen with "I didn't get this", that button
  /// is the one way to ask for `simpler`.
  var suggestionsBeside: [Components.Schemas.LessonTutorSuggestion] {
    let suggestions = lesson?.tutorSuggestions ?? []

    guard let lesson, let step = state?.currentStep, lesson.offersDidntGetIt(on: step) else {
      return suggestions
    }

    return suggestions.filter { $0.id != .simpler }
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
    if identity == self.identity, case .refused = state?.run, !refresh {
      state?.retryRun()
      beginStart()
      await starting?.value
      return
    }
    self.identity = identity
    screen = .loading

    do {
      let revision = lessonResource.revision
      if !refresh, identity != nil, case .ready(let cached) = lessonResource.value {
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
    } catch {
      screen = .failed
    }
  }

  private func showLesson(_ lesson: PlayableLesson) {
    if screen != .playing { openedAt = .now }
    self.lesson = lesson
    if forms == nil {
      forms = lesson.order.goalId.map { goalId in
        LessonForms(view: lesson.presentation) { [weak self] action, form, stepId in
          await self?.changePresentation(
            goalId: goalId, action: action, form: form, stepId: stepId)
        }
      }
    }
    heldForRun = []
    var state = LessonPlayerState(
      lessonId: lesson.id, steps: lesson.steps.map(playable), hasMap: lesson.summary != nil,
      order: lesson.order.value, orderNoticeOwed: lesson.order.noticeOwed)
    if let situations = lesson.situations {
      for case .simulation(let content) in lesson.steps.map(\.content) {
        state.situationContexts[content.situation.id] = situations.context(
          content.situation, lessonId: lesson.id)
      }
    }
    leaveOutDictation(&state)
    localPlace = nil
    let known = lesson.resume.filter { state.steps[$0.stepId] != nil }
    // A cached read shows first and the fresh one after it; the replay holds until the run starts.
    if let replay {
      replayPlace = LessonPlace.replay(replay, in: lesson.steps)
      self.replay = nil
    }
    let place = replayPlace ?? lesson.place
    state.resume(from: known, place: place)
    reopenRun(&state, saved: lesson.situations?.saved ?? [:])
    enteredReply = activated && known.isEmpty && place == nil ? state.currentStep?.id : nil
    workedHere = []
    if let firstAnswer, state.results.isEmpty {
      state.pickFirst(firstAnswer)
      workedHere.formUnion(state.results.keys)
    }
    leaveOutSpeaking(&state, opening: true)
    self.state = state
    works = [:]
    acted = false
    screen = .playing
  }

  func leave() {
    hasLeft = true
    forms?.leave()
    scriptSwitch?.cancel()
    settingSaveFailed = false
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
      state?.refuseRun(.failed)
      return false
    case .obsolete:
      self.stopOpening = nil
      return false
    }
  }

  func ensureRun() async -> Bool {
    activate()
    await starting?.value
    return state?.runId != nil && !Task.isCancelled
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
    heldOnDevice = session.account.map {
      HeldLessonAnswers(
        learnerId: $0.user.id, lessonId: lesson.id, defaults: defaults, guestRuns: lesson.guestRuns)
    }
    held = heldOnDevice?.read() ?? []
    placeSaves = LessonPlaceSaves(
      lessonId: lesson.id, identity: identity, cache: cache, api: api, defaults: defaults)
    sendUnsaved()
    await heldAnswersSent()
    await placeSaves?.sending?.value
    guard isCurrent(identity) else { return }

    let runStarted = runStarting(lesson.id)
    let started = await write(invalidating: []) {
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
      self.state?.startRun(
        runId: run.runId, answers: run.answers, place: replayPlace ?? run.place,
        held: held.map(\.runAnswer),
        startedAt: run.startedAt, hyperdrive: run.hyperdrive, optionalStepIds: run.optionalStepIds,
        keepsScreen: acted, workedStepIds: workedHere)
      replayPlace = nil
      for answer in heldForRun {
        hold(answer(run.runId))
      }
      heldForRun = []
      if let localPlace {
        placeSaves?.keep(localPlace, runId: run.runId)
      }
      sendUnsaved()
    case .setupRequired:
      screen = .setupRequired(startsForGoalID ?? goalID)
      return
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
      _ = await self.write { token in
        try await api.requestExampleLines(stepId: first.id, token: token)
      }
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

    let lesson = await readiness(outline.id, identity: identity)
    guard isCurrent(identity) else { return }

    alternative = lesson?.alternative?.value1
    writingKind = lesson.map(GenerationWait.Kind.init) ?? .lesson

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
    case .notStarted, nil: screen = .waiting(outline, .notStarted)
    }

    if case .waiting(_, .writing) = screen {
      await followWriting(outline, run: lesson?.generationId, identity: identity)
    }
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
    guard case .waiting(let outline, _) = screen, let identity else {
      return
    }

    waitForWriting(outline)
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
    case .failed, .unrecognized, nil: screen = .waiting(outline, .failed)
    // The follow returns only once no run writes it.
    case .generating, .notStarted: screen = .waiting(outline, .notStarted)
    }
  }

  private func waitForWriting(_ outline: LessonOutline) {
    screen = .waiting(outline, .writing)
    progressRun = nil
    writingProgress = GenerationWait(kind: writingKind).started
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
      writingProgress = GenerationWait(kind: writingKind).started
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

    state?.select(answer, for: stepId)
  }

  /// A screen reopened on what the learner last left there, without counting as their work.
  func restore(_ answer: LessonAnswer, for stepId: String) {
    guard state?.currentStep?.id == stepId, state?.answers[stepId] == nil else { return }
    state?.select(answer, for: stepId)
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
    let suggestion = showsStruggleOffer ? "simpler" : nil
    explaining = nil

    if isSpread {
      ask(suggestionId: suggestion)
    } else {
      askAfterExplain = .some(suggestion)
    }
  }

  func explainSheetClosed() {
    guard let suggestion = askAfterExplain else { return }
    askAfterExplain = nil
    ask(suggestionId: suggestion)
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
    state?.showWords(of: fresh.steps.map(playable))
    works.removeAll()
  }

  var showsStruggleOffer: Bool {
    guard let state, state.struggleOffer != nil else { return false }
    return struggleSeen != state.currentStep?.id
  }

  private func savePlace() {
    guard let identity, isCurrent(identity), let state,
      let place = state.place(after: localPlace, workedStepIds: workedHere), place != localPlace
    else { return }
    localPlace = place
    if let runId = state.runId {
      placeSaves?.keep(place, runId: runId)
    }
  }

  /// A run the lesson opens on starts from the learner's last moves, picked but not confirmed, as
  /// the run view does when it's reached; every read builds the state again, so it's set here too.
  private func reopenRun(_ state: inout LessonPlayerState, saved: [String: [SituationChoice]]) {
    guard let step = state.currentStep, case .simulation(let content) = step.content,
      content.screen == .run, state.answers[step.id] == nil,
      let last = saved[step.id], !last.isEmpty
    else {
      return
    }

    state.select(.simulation(choices: last, optionId: nil), for: step.id)
  }

  func continueLesson() { goOn(savingRule: true) }

  /// "Not now" on a rule screen: it goes on without saving the rule the screen shows, touched or
  /// not. Coming back to the screen saves it again.
  func skipRule() { goOn(savingRule: false) }

  private func goOn(savingRule: Bool) {
    act()
    explaining = nil
    writeExampleLinesOnce()
    sendUnsaved()
    leaveSpokenTake()
    let quick = state?.quickCheck != nil
    if let step = state?.currentStep, step.kind == .challenge || step.kind == .workedExample {
      workedHere.insert(step.id)
    }
    leaveSituation(savingRule: savingRule)
    state?.continueLesson()
    enteredReply = state?.currentStep?.id
    if !quick { savePlace() }
    finishIfCompleted()
  }

  func goBack() {
    act()
    explaining = nil
    leaveSpokenTake()
    state?.goBack()
  }

  /// The verdict's bar goes with its screen, and the take's audio with it.
  private func leaveSpokenTake() {
    if let stepId = state?.currentStep?.id {
      spokenDisputes[stepId]?.release()
    }
  }

  /// Plays the rest of the lesson in the other order. From the line saying the app changed the
  /// order (`keep`), the other order also becomes the learner's pick for the goal.
  func switchOrder(keep: Bool = false) {
    guard let state, let next = state.otherOrder else { return }
    act()
    writeExampleLinesOnce()
    self.state?.switchOrder()
    savePlace()

    guard keep, let goalId = lesson?.order.goalId else { return }
    let api = api

    learnerWrites.append(
      Task {
        _ = await self.write(invalidating: [.learningProfile]) { token in
          try await api.setLessonOrder(goalId: goalId, order: next, token: token)
        }
      })
  }

  /// The rule a rule screen shows, which leaving it forward saves: the learner's edits, else the
  /// rule they saved for its slot, else its first chips.
  func ruleDraft(_ stepId: String, situation: Situation, slot: Situation.RuleSlot)
    -> SituationRuleDraft
  {
    SituationLeave.ruleDraft(
      edited: ruleDrafts[stepId], world: currentWorld(situation), slot: slot)
  }

  func setRuleDraft(_ draft: SituationRuleDraft, for stepId: String) { ruleDrafts[stepId] = draft }

  /// Whether this lesson can keep the situation's runs and rules in the learner's world.
  func canKeep(_ situation: Situation) -> Bool {
    SituationLeave.canKeep(situation, situations: lesson?.situations)
  }

  /// The world as this lesson last left it: what it kept, else what the lesson loaded.
  private func currentWorld(_ situation: Situation) -> SituationWorld? {
    let id = situation.world?.id
    return keptWorlds.first { $0.worldId == id }
      ?? lesson?.situations?.worlds.first { $0.worldId == id }
  }

  /// What leaving a situation screen forward keeps, from the learner's own press: the run they
  /// ended on unless it's the decision the world already kept, the way back as it shows, or their
  /// rule unless "Not now".
  private func leaveSituation(savingRule: Bool) {
    guard let state, state.phase == .playing, let step = state.currentStep,
      case .simulation(let content) = step.content, let lesson,
      let goalId = lesson.situations?.goalId
    else {
      return
    }

    let situation = content.situation
    let choices = state.simulationChoices(step.id)

    switch content.screen {
    case .run:
      let confirmed = state.revealed[step.id] ?? 0
      let played = Array(choices.prefix(confirmed + 1))
      let kept = currentWorld(situation)?.decisions.first { $0.lessonId == lesson.id }?.choices

      if choices.count > confirmed,
        !SituationLeave.isKeptDecision(kept: kept, played: played, situation: situation)
      {
        keep(played, of: situation, stepId: step.id, goalId: goalId)
      }
    case .wayBack:
      let all = lesson.situations?.saved ?? [:]
      let context = state.situationContexts[situation.id] ?? SituationEngine.Context()
      let back = SituationLeave.shownWayBack(
        situation,
        before: SituationLeave.learnerRun(situation, state: state, saved: all, context: context),
        edited: choices, saved: all[step.id], context: context)

      if let back, back.now != nil, !choices.isEmpty || all[step.id] != nil {
        keep(back.nowChoices, of: situation, stepId: step.id, goalId: goalId)
      }
    case .rule:
      guard savingRule, canKeep(situation), let slot = content.ruleSlot,
        let rule = SituationLeave.rule(
          slot, draft: ruleDraft(step.id, situation: situation, slot: slot))
      else {
        return
      }

      let api = api
      let stepId = step.id
      writeInOrder {
        let result = await self.write(invalidating: [.worlds], wrote: { $0 != nil }) { token in
          try await api.saveRule(goalId: goalId, stepId: stepId, rule: rule, token: token)
        }

        switch result {
        case .done(nil), .failed: self.state?.say(.changeNotSaved)
        case .done, .obsolete: break
        }

        return result
      }
    case .twist:
      break
    }
  }

  /// A run that ended is kept as the screen's last inputs, and in the learner's world when the
  /// situation is set in one.
  private func keep(
    _ choices: [SituationChoice], of situation: Situation, stepId: String, goalId: String
  ) {
    let context = state?.situationContexts[situation.id] ?? SituationEngine.Context()
    guard SituationEngine.run(situation, choices, context: context).isEnded else { return }
    let api = api
    let inWorld = canKeep(situation)

    writeInOrder {
      _ = await self.write { token in
        try await api.saveExploration(
          goalId: goalId, stepId: stepId, choices: choices, token: token)
      }

      guard inWorld else { return .done(nil) }

      return await self.write(invalidating: [.worlds]) { token in
        try await api.keepRun(goalId: goalId, stepId: stepId, choices: choices, token: token)
      }
    }
  }

  /// A lesson's runs and rules reach the world in the order the learner left their screens, so a
  /// later keep replays on the earlier one. The world each one changed is kept for the lesson's end.
  private func writeInOrder(
    _ write: @escaping @MainActor () async -> MutationResult<SituationWorld?>
  ) {
    let previous = situationWrites
    let task = Task {
      await previous?.value
      guard case .done(let world?) = await write() else { return }
      keptWorlds.removeAll { $0.worldId == world.worldId }
      keptWorlds.append(world)
    }

    situationWrites = task
    learnerWrites.append(task)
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
    savePlace()
  }

  func skipWriting() {
    activate()
    choices.setChosenToday(.cantWrite, true)
    state?.skipWriting()
    savePlace()
    finishIfCompleted()
  }

  /// Once, the first time the learner leaves a started lesson unfinished: closing it or leaving the
  /// app.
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
    let durationMs = Int(Date.now.timeIntervalSince(state.stepStartedAt) * 1000)

    if !reportedFirstAnswer, let goalID {
      reportedFirstAnswer = true
      UsageAnalytics.track(
        .onboardingProgressed(.firstAnswer(goalID: goalID, lessonID: lessonId), at: .now))
    }

    if step.kind == .hook || (fromCatalog && firstAnswer == nil && state.position == 0) {
      UsageAnalytics.track(.hookAnswered(lessonID: state.lessonId))
    }

    if let grade = LessonGrading.grade(answer, step: step, gradeActivity: gradeActivity) {
      if case .activity(let content) = step.content {
        UsageAnalytics.track(.activityUsed(lessonID: state.lessonId, template: content.template))
      }

      let attemptId = UUID().uuidString.lowercased()

      // A situation's move shows what it causes and records nothing.
      let records = answer.isRecorded && !step.isSituation

      // Held before anything moves on, so finishing waits for it.
      if records {
        let answeredAt = Date.now
        let held = { runId in
          HeldAnswer(
            stepId: step.id, answer: answer, attemptId: attemptId, runId: runId,
            durationMs: durationMs, grade: grade, answeredAt: answeredAt)
        }

        if let runId = self.state?.runId {
          hold(held(runId))
        } else {
          heldForRun.append(held)
        }
      }

      self.state?.resolve(
        step.id, result: LessonStepResult(grade, attemptId: attemptId), counts: records)
      if step.kind == .hook { savePlace() }
      sendUnsaved()
      finishIfCompleted()
      return
    }

    guard let attemptId = self.state?.startChecking() else {
      return
    }

    let identity = identity
    let canAnswer = await ensureRunForAnswer()
    guard isCurrent(identity) else { return }
    guard canAnswer, let runId = self.state?.runId else {
      self.state?.failChecking()
      return
    }

    guard self.state?.phase == .checking, self.state?.currentStep?.id == step.id else { return }

    let api = api
    let checked = await write(invalidating: [.lessonProgress(lessonId)]) { token in
      try await api.checkStep(
        stepId: step.id, answer: answer, attemptId: attemptId, durationMs: durationMs, runId: runId,
        token: token)
    }

    switch checked {
    case .done(.checked(var result)):
      result.answerText = answer.text
      self.state?.resolve(step.id, result: result, counts: result.checked)
      sendUnsaved()
    case .done(.failed), .done(.refused), .failed:
      self.state?.failChecking()
    case .obsolete:
      break
    }
  }

  func resolveSpoken(_ verdict: SpokenAnswerVerdict, stepId: String) {
    var result = LessonStepResult(
      isCorrect: verdict.isCorrect, answerText: verdict.transcript, correctAnswer: nil,
      feedback: verdict.feedback)
    result.score = verdict.score
    result.heard = verdict.heard
    result.checked = verdict.checked
    result.attemptId = verdict.attemptId

    if case .spokenAnswer(let content, _) = state?.steps[stepId]?.content, !verdict.isCorrect,
      verdict.checked
    {
      result.correctAnswer = content.targetText
    }

    state?.resolve(stepId, result: result, counts: verdict.checked)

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
    sendClock()
    placeSaves?.send()
    for stepId in Set(held.map(\.stepId)) {
      guard saving[stepId] == nil else {
        sendAgain.insert(stepId)
        continue
      }

      saving[stepId] = Task {
        while let next = held.first(where: { $0.stepId == stepId }) {
          sendAgain.remove(stepId)

          if await record(next) {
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
  private func record(_ answer: HeldAnswer) async -> Bool {
    let identity = identity
    await spokenDisputes.values.settlePendingDisputes()
    guard isCurrent(identity) else { return false }

    let api = api
    let recorded = await write(invalidating: [.lessonProgress(lessonId)]) { token in
      try await api.checkStep(
        stepId: answer.stepId, answer: answer.answer, attemptId: answer.attemptId,
        durationMs: answer.durationMs, runId: answer.runId, token: token)
    }

    guard isCurrent(identity) else { return false }
    switch recorded {
    case .done(.checked(let verdict)):
      refusedSteps.remove(answer.stepId)
      release(answer)
      state?.confirm(
        answer.stepId, attemptId: answer.attemptId, answer: answer.answer, verdict: verdict)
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
    let othersHeld = (heldOnDevice?.read() ?? [])
      .filter { kept in !held.contains { $0.attemptId == kept.attemptId } }
      .sorted { $0.answeredAt < $1.answeredAt }

    for other in othersHeld {
      let later = held.firstIndex { $0.stepId == other.stepId && $0.answeredAt > other.answeredAt }
      held.insert(other, at: later ?? held.endIndex)
    }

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
    let skippedWritingStepIds = state?.skippedWritingStepIds ?? []
    let unplayableStepIds = state?.unplayableStepIds ?? []
    let orderOverride = state?.order.override

    // A switch the learner kept can change the goal's order, which How you learn shows.
    let completed = await write(invalidating: [
      .userProgress, .learnerModel, .lessonProgress(lessonId), .learningProfile,
    ]) { token in
      try await api.completeLesson(
        id: lessonId, runId: runId, skippedWritingStepIds: skippedWritingStepIds,
        unplayableStepIds: unplayableStepIds, orderOverride: orderOverride, token: token)
    }

    switch completed {
    case .done(.completed(let summary)):
      // The run ended, so its clock sends nothing more.
      clock = nil
      placeSaves?.finished(runId: runId)
      state?.completionSaved(summary)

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
          if case .ready(let lesson) = lessonResource.value { lesson.steps.map(playable) } else {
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
    case .typedAnswer, .spokenAnswer, .simulation: false
    default: true
    }
  }
}

private struct WorkKey: Hashable {
  let stepId: String
  let round: Int
}
