import Foundation
import Observation
import UIKit

/// A lesson as it's played, in whichever app plays it (`LessonServices`). Every result is published
/// only for the session that asked for it.
@MainActor
@Observable
final class LessonPlayerStore {
  enum Screen: Equatable {
    case loading
    case failed
    case notFound
    case updateNeeded
    case sessionRequired(LessonOutline?)
    /// Its app asks for something first.
    case setupRequired
    case notWritten(LessonOutline)
    case playing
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
  private var firstAnswer: String?
  private(set) var screen = Screen.loading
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

  let services: any LessonServices
  private let lessonResource: Resource<LessonLoad>
  private let choices: LessonTodayChoices
  /// The device records spoken answers.
  private let canRecord: Bool
  private let defaults: any LessonKeeping
  private var session: LessonSession?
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
  @ObservationIgnored let promptAudio = LessonPromptAudio()
  @ObservationIgnored let ownTake = OwnTake()
  @ObservationIgnored var isRecordingAnswer = false
  @ObservationIgnored private(set) var enteredReply: String?
  /// By screen and round: a retry's work stays while the learner looks back at its first attempt.
  @ObservationIgnored private var works: [WorkKey: ActivityWork] = [:]

  init(
    lessonId: String, services: any LessonServices, lessonResource: Resource<LessonLoad>,
    firstAnswer: String? = nil, activated: Bool = false,
    choices: LessonTodayChoices = .standard, canRecord: Bool = true,
    defaults: any LessonKeeping = UserDefaults.standard
  ) {
    self.lessonId = lessonId
    self.services = services
    self.lessonResource = lessonResource
    self.firstAnswer = firstAnswer
    self.activated = activated
    self.choices = choices
    self.canRecord = canRecord
    self.defaults = defaults
    cantTalkToday = choices.isChosenToday(.cantTalk)
    cantListenToday = choices.isChosenToday(.cantListen)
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
      guard pendingChangeId != nil, let session else { return }
      try? await Task.sleep(for: .seconds(4))
      guard !Task.isCancelled, isCurrent(session) else { return }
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
    let session = services.session

    if services.asksForSessionFirst, self.session == nil {
      screen = .sessionRequired(nil)
      return
    }

    // Another session's answers are never sent with this one's.
    if session != self.session {
      if self.session != nil {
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
    if session == self.session, case .refused = state?.run, !refresh {
      state?.retryRun()
      beginStart()
      await starting?.value
      return
    }
    self.session = session
    if !services.isAskedToWrite { screen = .loading }

    do {
      forgetAnotherDaysWords()
      let revision = lessonResource.revision
      if !refresh, session != nil, case .ready(let cached) = lessonResource.value,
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
      guard isCurrent(session) else { return }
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
        await showUnwritten(outline, session: session, refreshed: refresh)
      case .ready(let lesson):
        guard session != nil else {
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
    heldOnDevice = services.learnerID.map {
      HeldLessonAnswers(
        learnerId: $0, lessonId: lesson.id, defaults: defaults, guestRuns: lesson.guestRuns,
        guestIds: lesson.guestIds)
    }
    let unsent = keptAnswers(lesson).map(\.runAnswer)
    let known = lesson.resume.adding(held: unsent, on: state.steps).filter {
      state.steps[$0.stepId] != nil
    }
    placeSaves = services.session.flatMap {
      LessonPlaceSaves(
        lessonId: lesson.id, session: $0, services: services, defaults: defaults,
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
    services.cancelRunOpening()
  }

  @discardableResult
  func setVisible(_ visible: Bool) -> Task<Void, Never>? {
    isVisible = visible
    return sendClock()
  }

  @discardableResult
  private func sendClock() -> Task<Void, Never>? {
    guard var next = clock?.input, let session, services.session == session else {
      return nil
    }

    if (next.state == .running) != isVisible {
      next.sequence += 1
      next.state = isVisible ? .running : .paused
    } else if clock?.send != .failed {
      return nil
    }

    let input = next
    let services = services

    // A pause must outlive the disappearing player; the request keeps only its original session.
    let key = UUID()
    let send = Task { [weak self] in
      defer { self?.clockSends[key] = nil }
      let updated = await services.updateClock(input, for: session)

      guard let self, self.clock?.input == input else { return }

      // The server dropped this clock, so running counts only once Start gives a new one.
      guard input.state == .running, case .done(false) = updated,
        self.isCurrent(session)
      else {
        if case .failed = updated {
          self.clock?.send = .failed
        } else {
          self.clock?.send = .sent
        }
        return
      }

      let restarted = await services.start(runID: input.runId, for: session)

      guard self.isCurrent(session), self.clock?.input.clockId == input.clockId else { return }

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
    if activated { services.runRequested() }
    guard starting == nil, let lesson, let session else { return }
    starting = Task { await start(lesson, session: session) }
  }

  /// False when its app opens something else, or couldn't open the run.
  private func openedRun() async -> Bool {
    switch await services.openRun() {
    case .open:
      return true
    case .elsewhere(let open):
      if !hasLeft && !Task.isCancelled { open() }
      return false
    case .refused(.failed):
      failStart()
      return false
    case .refused(let refusal):
      state?.refuseRun(refusal)
      return false
    case .obsolete:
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
    let session = session
    guard await ensureRun() else { return false }
    await spokenDisputes.values.settlePendingDisputes()
    return isCurrent(session)
  }

  private func start(_ lesson: PlayableLesson, session: LessonSession) async {
    guard await openedRun(), isCurrent(session) else { return }

    let services = services
    async let sounds = services.soundsEnabled()

    // Answers held from an earlier visit go first, so the run they place the learner by has them;
    // the run starts whatever happened to them.
    held = keptAnswers(lesson)
    if placeSaves == nil {
      placeSaves = LessonPlaceSaves(
        lessonId: lesson.id, session: session, services: services, defaults: defaults,
        guestIds: lesson.guestIds)
    }
    sendUnsaved()
    await heldAnswersSent()
    await placeSaves?.sending?.value
    guard isCurrent(session) else { return }

    let started = await services.start(runID: nil, for: session)
    let playsSounds = await sounds
    guard isCurrent(session) else { return }

    let run: LessonStartOutcome

    switch started {
    case .done(let result): run = result
    case .failed: run = .failure(.failed)
    case .obsolete: return
    }

    switch run {
    case .success(let run):
      startClock(run)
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
      screen = .setupRequired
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
    soundsEnabled = playsSounds
    screen = .playing
  }

  /// Every few seconds, as the API asks, until the pictures come or the wait ends.
  func followLatePictures() async {
    while !Task.isCancelled, let state, let session,
      state.steps.values.contains(where: \.imagePending)
    {
      let isLastRead = !state.steps.values.contains { $0.isWaitingForPicture(openedAt: openedAt) }

      if !isLastRead {
        try? await Task.sleep(for: .seconds(4))
      }

      await lessonResource.refresh()
      guard isCurrent(session) else { return }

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

    exampleLinesWriting = Task {
      await services.writeExampleLines(stepID: first.id, for: session)
      await loadExampleLines(afterWrite: true)
    }
  }

  /// Read as the lesson opens, so a screen already has its line when it shows, and again once the
  /// lesson's write settles, which wins: what the learner shared can change while it's open.
  func loadExampleLines(afterWrite: Bool = false) async {
    guard let session, let lesson else { return }
    exampleLinesWritten = exampleLinesWritten || afterWrite

    for step in lesson.steps where step.exampleLineSlot != nil {
      let line = await services.exampleLine(stepID: step.id, for: session)
      guard isCurrent(session), !Task.isCancelled, afterWrite == exampleLinesWritten else {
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

  private func showUnwritten(
    _ outline: LessonOutline, session: LessonSession?, refreshed: Bool
  ) async {
    await follow(
      services.followUnwritten(outline, refreshed: refreshed, for: session) {
        screen = .notWritten(outline)
      })
  }

  /// What its app did about a lesson that isn't written, such as writing it on the learner's tap.
  func follow(_ unwritten: LessonUnwritten) async {
    switch unwritten {
    case .stays: break
    case .readAgain: await load(refresh: true)
    case .failed: screen = .failed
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
    guard let session else { return nil }
    if reopened == nil {
      guard await ensureRunForAnswer(), state?.currentStep?.id == stepId else { return nil }
    }
    guard let runId = reopened ?? state?.runId else { return nil }
    return await services.uploadSketch(image, stepID: stepId, runID: runId, for: session)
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
    let photoId = sketch.flatMap { photoAttempt(.activity($0)) }
    let retry = retrySketch || (state?.practicingAgain == true && reopened == nil)
    let output = await services.check(
      LessonCheck(
        stepID: stepId, answer: .activity(sketch ?? .assignment([:])),
        attemptID: photoId ?? attemptId ?? clip?.attemptId ?? UUID().uuidString,
        durationMs: clip?.durationMs ?? 0, runID: runId, usedHelp: usedHelp,
        retryRound: retry ? 0 : nil, practiceAction: action, recording: clip?.audio),
      for: session)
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

    savingSounds = true
    request.run { [self, session] in
      defer { savingSounds = false }
      guard services.session == session else { return nil }
      let saved = await services.saveSounds(enabled)
      guard services.session == session else { return nil }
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

    let session = session

    scriptSwitch = Task { [weak self, services] in
      let saved = await services.saveReadingScript(script, language: scripts.language)

      guard let self, !Task.isCancelled, isCurrent(session) else {
        return
      }

      guard saved else {
        lesson?.scripts?.current = shown
        settingSaveFailed = true
        return
      }

      await lessonResource.refresh()

      guard !Task.isCancelled, isCurrent(session) else {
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
    guard let session, isCurrent(session), let state,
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
    ownTake.drop()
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

  /// The learner closes the lesson or leaves the app.
  func reportLeaving() {
    if let state { services.track(.left(state)) }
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

    services.track(
      .answered(
        step, opens: firstAnswer == nil && step.id == state.lessonOrder.first,
        repeats: state.practicingAgain))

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
    let session = session
    let canAnswer = await ensureRunForAnswer()
    if state.practicingAgain {
      sendUnsaved()
      await heldAnswersSent()
    }
    guard isCurrent(session) else { return }
    guard canAnswer, let runId = self.state?.runId,
      !state.practicingAgain || !held.contains(where: { $0.stepId == step.id })
    else {
      self.state?.failChecking()
      return
    }

    guard self.state?.phase == .checking, self.state?.currentStep?.id == step.id else { return }

    let checked = await services.check(
      LessonCheck(
        stepID: step.id, answer: answer, attemptID: attemptId, durationMs: durationMs,
        runID: runId, usedHelp: state.helped.contains(step.id),
        retryRound: state.practicingAgain ? (state.isSecondTry ? 1 : 0) : nil),
      for: session)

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

  /// A line nobody could listen to: done, and kept and sent as any answer judged on the device.
  func said(_ take: VoiceRecording, stepId: String) async {
    guard state?.phase == .playing, state?.currentStep?.id == stepId else { return }
    ownTake.keep(take)
    select(.said)
    await check()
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
    let session = session
    await spokenDisputes.values.settlePendingDisputes()
    guard isCurrent(session) else { return false }

    let recorded = await services.check(
      LessonCheck(
        stepID: answer.stepId, answer: answer.answer,
        answeredAt: answer.isBeforeRun == true ? answer.answeredAt : nil,
        attemptID: answer.attemptId, durationMs: answer.durationMs, runID: runId,
        usedHelp: answer.usedHelp),
      for: session)

    guard isCurrent(session) else { return false }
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
    let result = await services.hint(stepID: stepId, request: request, for: session)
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
    let explained = await services.explainAnswer(stepID: step.id, answer: text, for: session)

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
    let session = session

    guard let runId = state?.runId, session != nil else {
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
    guard isCurrent(session) else { return }

    guard held.isEmpty else {
      state?.completionFailed()
      return
    }

    let completed = await services.complete(
      LessonCompletion(
        runID: runId, skippedWritingStepIDs: state?.skippedOwnWritingStepIds ?? [],
        unplayableStepIDs: state?.unplayableStepIds ?? []),
      for: session)

    switch completed {
    case .done(.completed(let summary)):
      // The run ended, so its clock sends nothing more.
      clock = nil
      placeSaves?.finished(runId: runId)
      state?.completionSaved(summary)
      await services.completed(summary, for: session)
    case .done(.incomplete):
      // The run is missing an answer: the server's answers say which screen to go back to, and
      // the lesson read again has any picture a left-out question was waiting for.
      async let pictures: Void = lessonResource.refresh()
      let restarted = await services.start(runID: runId, for: session)
      await pictures
      guard isCurrent(session) else { return }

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

  private func isCurrent(_ session: LessonSession?) -> Bool {
    !Task.isCancelled && services.session == session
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
    case .typedAnswer, .spokenAnswer, .said, .fillBlank, .reading, .reply, .listening: false
    default: true
    }
  }
}

private struct WorkKey: Hashable {
  let stepId: String
  let round: Int
}
