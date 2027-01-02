import Foundation
import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class LessonPlayerLoadingTests: XCTestCase {
  func testARefusedSoundChangeRestoresTheSwitchAndSaysSo() async throws {
    let store = try openingPlayer(
      markedLesson(), transport: OpeningStartTransport(holds: false, clockIds: [UUID().uuidString]))
    await store.load()
    let original = store.soundsEnabled
    let soundSave = VisitRequest<Bool>()
    store.setSoundsEnabled(!original, in: soundSave)
    XCTAssertEqual(store.soundsEnabled, !original)
    await waitUntil { !store.savingSounds }
    XCTAssertEqual(store.soundsEnabled, original)
    XCTAssertEqual(soundSave.outcome, false)
  }

  func testLeavingBeforeASoundRefusalRestoresTheSwitchWithoutAnAlert() async throws {
    let store = try openingPlayer(
      markedLesson(), transport: OpeningStartTransport(holds: false, clockIds: [UUID().uuidString]))
    await store.load()
    let original = store.soundsEnabled
    let soundSave = VisitRequest<Bool>()
    store.setSoundsEnabled(!original, in: soundSave)
    soundSave.leave()
    store.leave()
    await waitUntil { !store.savingSounds }
    XCTAssertEqual(store.soundsEnabled, original)
    XCTAssertNil(soundSave.outcome)
    XCTAssertFalse(store.settingSaveFailed)
  }

  func testAnAlphabetSavedButNotReadAgainKeepsTheOldLettersAndSaysSo() async throws {
    var lesson = try markedLesson()
    lesson.scripts = ReadingScripts(
      language: "sr", current: ReadingScript(rawValue: "Cyrl"),
      choices: [
        Components.Schemas.ScriptChoice(
          code: try XCTUnwrap(ReadingScript(rawValue: "Cyrl")), name: "Cyrillic", sample: "Здраво"),
        Components.Schemas.ScriptChoice(
          code: try XCTUnwrap(ReadingScript(rawValue: "Latn")), name: "Latin", sample: "Zdravo"),
      ])
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in .ready(lesson) }
    let store = player(
      cache: cache, content: content,
      transport: OpeningStartTransport(holds: false, clockIds: [UUID().uuidString]),
      saveReadingScript: { _, _ in true })
    await store.load()

    store.readInOtherScript(true)
    await waitUntil { store.settingSaveFailed }

    XCTAssertTrue(store.settingSaveFailed)
    XCTAssertEqual(store.lesson?.scripts?.current.rawValue, "Cyrl")
  }

  func testVisibilityPausesAndResumesTheClockWithoutStartingAgain() async throws {
    let clockId = UUID().uuidString
    let transport = OpeningStartTransport(holds: false, clockIds: [clockId])
    let store = try openingPlayer(markedLesson(), transport: transport)
    await store.load()

    XCTAssertNil(store.setVisible(true))
    await store.setVisible(false)?.value
    XCTAssertNil(store.setVisible(false))
    await store.setVisible(true)?.value
    await store.setVisible(false)?.value

    let clocks = await transport.clocks
    XCTAssertEqual(clocks.map(\.clockId), [clockId, clockId, clockId])
    XCTAssertEqual(clocks.map(\.runId), ["run", "run", "run"])
    XCTAssertEqual(clocks.map(\.sequence), [1, 2, 3])
    XCTAssertEqual(clocks.map(\.state), ["paused", "running", "paused"])
    let starts = await transport.count
    XCTAssertEqual(starts, 1)
  }

  func testANewStartResetsTheClockAndStandaloneLessonsSkipUpdates() async throws {
    let first = UUID().uuidString
    let second = UUID().uuidString
    let transport = OpeningStartTransport(holds: false, clockIds: [first, nil, second])
    let store = try openingPlayer(markedLesson(), transport: transport)
    await store.load()
    await store.setVisible(false)?.value
    await store.setVisible(true)?.value

    await store.load()
    XCTAssertNil(store.setVisible(false))
    XCTAssertNil(store.setVisible(true))

    await store.load()
    await store.setVisible(false)?.value

    let clocks = await transport.clocks
    XCTAssertEqual(clocks.map(\.clockId), [first, first, second])
    XCTAssertEqual(clocks.map(\.sequence), [1, 2, 1])
  }

  func testIgnoredRunningRestartsOnceWithTheRunAndUsesTheNewClock() async throws {
    let first = UUID().uuidString
    let second = UUID().uuidString
    let transport = OpeningStartTransport(
      holds: false, clockIds: [first, second], clockStatus: "ignored")
    let store = try openingPlayer(markedLesson(), transport: transport)
    await store.load()
    await store.setVisible(false)?.value
    let beforeReturn = await transport.count
    XCTAssertEqual(beforeReturn, 1)
    await store.setVisible(true)?.value
    XCTAssertNil(store.setVisible(true))
    await store.setVisible(false)?.value

    let inputs = await transport.inputs
    XCTAssertEqual(inputs.count, 2)
    let restart = try XCTUnwrap(inputs.last?.data(using: .utf8))
    let input = try XCTUnwrap(JSONSerialization.jsonObject(with: restart) as? [String: Any])
    XCTAssertEqual(input["runId"] as? String, "run")
    let clocks = await transport.clocks
    XCTAssertEqual(clocks.map(\.clockId), [first, first, second])
    XCTAssertEqual(clocks.map(\.runId), ["run", "run", "run"])
    XCTAssertEqual(clocks.map(\.sequence), [1, 2, 1])
    XCTAssertEqual(clocks.map(\.state), ["paused", "running", "paused"])
  }

  func testAnIgnoredResumeGoesAgainWhenItsRestartFails() async throws {
    let first = UUID().uuidString
    let second = UUID().uuidString
    let transport = OpeningStartTransport(
      holds: false, failingStarts: [2], clockIds: [first, first, second], clockStatus: "ignored")
    let store = try openingPlayer(markedLesson(), transport: transport)
    await store.load()
    await store.setVisible(false)?.value
    await store.setVisible(true)?.value
    await store.setVisible(true)?.value
    await store.setVisible(false)?.value

    let starts = await transport.count
    XCTAssertEqual(starts, 3)
    let clocks = await transport.clocks
    XCTAssertEqual(clocks.map(\.clockId), [first, first, first, second])
    XCTAssertEqual(clocks.map(\.sequence), [1, 2, 2, 1])
    XCTAssertEqual(clocks.map(\.state), ["paused", "running", "running", "paused"])
  }

  func testIgnoredRunningDoesNotRestartAfterLeavingAgain() async throws {
    let first = UUID().uuidString
    let second = UUID().uuidString
    let transport = OpeningStartTransport(
      holds: false, clockIds: [first, second], clockStatus: "ignored", heldClocks: [2])
    let store = try openingPlayer(markedLesson(), transport: transport)
    await store.load()
    await store.setVisible(false)?.value
    let running = store.setVisible(true)
    await clocksSent(2, transport)
    let sent = await transport.clocks.count
    XCTAssertEqual(sent, 2)
    await store.setVisible(false)?.value
    await transport.releaseClock(2)
    await running?.value

    let starts = await transport.count
    XCTAssertEqual(starts, 1)
    let clocks = await transport.clocks
    XCTAssertEqual(clocks.map(\.clockId), [first, first, first])
    XCTAssertEqual(clocks.map(\.runId), ["run", "run", "run"])
    XCTAssertEqual(clocks.map(\.sequence), [1, 2, 3])
    XCTAssertEqual(clocks.map(\.state), ["paused", "running", "paused"])
  }

  func testAStartThatArrivesWhileHiddenIsPaused() async throws {
    let transport = OpeningStartTransport(holds: true, clockIds: [UUID().uuidString])
    let store = try openingPlayer(markedLesson(), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)
    XCTAssertNil(store.setVisible(false))
    await transport.release()
    await loading.value
    store.setVisible(true)
    await clocksSent(2, transport)

    let clocks = await transport.clocks
    XCTAssertEqual(clocks.map(\.sequence).sorted(), [1, 2])
    XCTAssertEqual(clocks.first(where: { $0.sequence == 1 })?.state, "paused")
    XCTAssertEqual(clocks.first(where: { $0.sequence == 2 })?.state, "running")
  }

  func testAFailedClockTransitionGoesAgainUnderItsSequenceUntilItGetsThrough() async throws {
    let transport = OpeningStartTransport(
      holds: false, clockIds: [UUID().uuidString], failingClocks: [2, 3])
    let store = try openingPlayer(markedLesson(), transport: transport)
    await store.load()
    await store.setVisible(false)?.value
    await store.setVisible(true)?.value
    await store.setVisible(true)?.value
    store.continueLesson()
    await clocksSent(4, transport)
    XCTAssertNil(store.setVisible(true))

    let clocks = await transport.clocks
    XCTAssertEqual(clocks.map(\.sequence), [1, 2, 2, 2])
    XCTAssertEqual(clocks.map(\.state), ["paused", "running", "running", "running"])
    XCTAssertEqual(store.screen, .playing)
    XCTAssertEqual(store.state?.runId, "run")
  }

  func testFinishingWaitsForTheClockToGetThrough() async throws {
    let transport = OpeningStartTransport(
      holds: false, clockIds: [UUID().uuidString], failingClocks: [2], heldClocks: [3])
    let store = try openingPlayer(markedLesson(), transport: transport)
    await store.load()
    store.continueLesson()
    await store.setVisible(false)?.value
    await store.setVisible(true)?.value
    store.continueLesson()
    await clocksSent(3, transport)
    for _ in 0..<1_000 { await Task.yield() }
    let beforeClock = await transport.operations
    XCTAssertFalse(beforeClock.contains("createLibraryLessonCompletion"))

    await transport.releaseClock(3)
    await waitUntil { store.state?.completion?.status != .saving }

    let operations = await transport.operations
    XCTAssertEqual(
      operations.filter { $0 != "createLibraryLessonStart" }.suffix(2),
      ["updateLibraryLessonClock", "createLibraryLessonCompletion"])
  }

  func testFinishingWaitsForAClockChangeSentWhileItWaits() async throws {
    let transport = OpeningStartTransport(
      holds: false, clockIds: [UUID().uuidString], heldClocks: [2, 4])
    let store = try openingPlayer(markedLesson(), transport: transport)
    await store.load()
    store.continueLesson()
    await store.setVisible(false)?.value
    store.setVisible(true)
    await clocksSent(2, transport)
    store.continueLesson()
    for _ in 0..<1_000 { await Task.yield() }
    await store.setVisible(false)?.value
    store.setVisible(true)
    await clocksSent(4, transport)
    await transport.releaseClock(2)
    for _ in 0..<1_000 { await Task.yield() }
    let beforeLatest = await transport.operations
    XCTAssertFalse(beforeLatest.contains("createLibraryLessonCompletion"))

    await transport.releaseClock(4)
    await waitUntil { store.state?.completion?.status == .saved }

    let clocks = await transport.clocks
    XCTAssertEqual(clocks.map(\.sequence), [1, 2, 3, 4])
    XCTAssertEqual(clocks.map(\.state), ["paused", "running", "paused", "running"])
  }

  func testFinishingWaitsForTheClockARestartGives() async throws {
    let first = UUID().uuidString
    let second = UUID().uuidString
    let transport = OpeningStartTransport(
      holds: false, heldStarts: [2], clockIds: [first, second], clockStatus: "ignored",
      heldClocks: [4])
    let store = try openingPlayer(markedLesson(), transport: transport)
    await store.load()
    store.continueLesson()
    await store.setVisible(false)?.value
    store.setVisible(true)
    await startRequested(transport, count: 2)
    store.continueLesson()
    for _ in 0..<1_000 { await Task.yield() }
    await store.setVisible(false)?.value
    await transport.release()
    await clocksSent(4, transport)
    for _ in 0..<1_000 { await Task.yield() }
    let beforeFreshClock = await transport.operations
    XCTAssertFalse(beforeFreshClock.contains("createLibraryLessonCompletion"))

    await transport.releaseClock(4)
    await waitUntil { store.state?.completion?.status == .saved }

    let clocks = await transport.clocks
    XCTAssertEqual(clocks.map(\.clockId), [first, first, first, second])
    XCTAssertEqual(clocks.map(\.sequence), [1, 2, 3, 1])
    XCTAssertEqual(clocks.map(\.state), ["paused", "running", "paused", "paused"])
  }

  /// A set's lesson tells its block's story, whose week brings the reminder ask.
  func testASetsLessonEndsOnItsBlocksStoryWithTheWeekAndTheReminderAsk() async throws {
    let transport = OpeningStartTransport(holds: false)
    let store = try openingPlayer(markedLesson(), transport: transport)
    await store.load()
    store.continueLesson()
    store.continueLesson()
    await waitUntil { store.state?.completion?.status == .saved }

    let beats = try XCTUnwrap(store.state?.completion?.summary?.story).beats
    guard case .week(let week) = beats.last else {
      return XCTFail("The week was left out: \(beats)")
    }

    XCTAssertEqual(week.reminder?.time, "07:15")
  }

  func testAFinishedLessonSendsNothingMoreOnItsClock() async throws {
    let transport = OpeningStartTransport(
      holds: false, clockIds: [UUID().uuidString], clockStatus: "ignored")
    let store = try openingPlayer(markedLesson(), transport: transport)
    await store.load()
    store.continueLesson()
    store.continueLesson()
    await waitUntil { store.state?.completion?.status == .saved }

    XCTAssertNil(store.setVisible(false))
    XCTAssertNil(store.setVisible(true))
    store.sendUnsaved()

    let clocks = await transport.clocks
    XCTAssertTrue(clocks.isEmpty)
    let starts = await transport.count
    XCTAssertEqual(starts, 1)
  }

  func testALateRunPreservesCanvasWorkWithNoAnswerAfterGoingBack() async throws {
    let transport = OpeningStartTransport(holds: true, runAnswers: runAnswers(["one"]))
    let store = try openingPlayer(
      checkLesson(["intro", "one", "two"], explanations: ["intro"], code: ["one"]),
      transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)
    store.act()
    store.continueLesson()
    store.act()
    let work = store.work(for: "one", round: 0)
    work.set([0: "print(1)"], for: "edits")
    store.select(nil)
    store.goBack()
    await transport.release()
    await loading.value
    XCTAssertEqual(store.state?.rounds["one", default: 0], 0)
    XCTAssertTrue(
      store.work(for: "one", round: store.state?.rounds["one", default: 0] ?? 0) === work)
    XCTAssertNil(store.state?.results["one"])
  }

  func testExplainFirstKeepsItsQuestionBlankWhenTheRunArrives() async throws {
    let transport = OpeningStartTransport(holds: true, runAnswers: runAnswers(["one"]))
    let store = try openingPlayer(
      checkLesson(["one", "intro", "two"], explanations: ["intro"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    store.act()
    store.explainFirst()
    XCTAssertEqual(store.state?.currentStep?.id, "intro")
    await transport.release()
    await loading.value
    store.continueLesson()

    XCTAssertEqual(store.state?.currentStep?.id, "one")
    XCTAssertNil(store.state?.results["one"])
    XCTAssertNil(store.state?.answers["one"])
  }

  func testNavigationDoesNotKeepAnAnsweredQuestionBlank() async throws {
    let transport = OpeningStartTransport(holds: true, runAnswers: runAnswers(["one"]))
    let store = try openingPlayer(
      checkLesson(["intro", "one", "two"], explanations: ["intro"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)
    store.act()
    store.continueLesson()
    store.act()
    store.goBack()
    await transport.release()
    await loading.value
    XCTAssertEqual(store.state?.results["one"]?.isCorrect, true)
  }

  func testWrittenContentPaintsWhileTheRunStarts() async throws {
    let transport = OpeningStartTransport(holds: true)
    let store = try openingPlayer(markedLesson(), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)
    XCTAssertEqual(store.screen, .playing)
    XCTAssertEqual(store.state?.currentStep?.id, "first")
    XCTAssertNil(store.state?.runId)
    await transport.release()
    await loading.value
    XCTAssertEqual(visit(of: store).studySessionID, "canonical")
    let inputs = await transport.inputs
    XCTAssertFalse(inputs[0].contains("opening"))
  }

  /// Today opens a written lesson at once: its stop starts with the run, which plays in the stop's
  /// session.
  func testALessonOpenedForAStopPaintsWhileTheStopStartsAndRunsInItsSession() async throws {
    let transport = OpeningStartTransport(holds: false)
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      .ready(try markedLesson())
    }
    let stopStarted = TestGate()
    let store = player(
      cache: cache, content: content, transport: transport,
      opensStop: {
        await stopStarted.wait()
        return .done(.lesson(lessonID: "lesson", sessionID: "stop-session", blockID: "block"))
      })
    let loading = Task { await store.load() }

    try await waitForTestCondition("The lesson didn't paint") { store.screen == .playing }
    XCTAssertEqual(store.state?.currentStep?.id, "first")
    let sentBeforeTheStop = await transport.count
    XCTAssertEqual(sentBeforeTheStop, 0)

    stopStarted.open()
    await loading.value

    XCTAssertEqual(visit(of: store).blockID, "block")
    let inputs = await transport.inputs
    XCTAssertTrue(inputs[0].contains("stop-session"))
  }

  func testAStopThatOpensSomethingElseStartsNoRunAndOpensThere() async throws {
    let transport = OpeningStartTransport(holds: false)
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      .ready(try markedLesson())
    }
    let place = StopPlace(goalID: "goal", stopKey: "lesson:lesson")
    var opened: [StudyDestination] = []
    let store = player(
      cache: cache, content: content, transport: transport,
      opensStop: { .done(.upNext(place)) }, opensElsewhere: { opened.append($0) })

    await store.load()

    XCTAssertEqual(opened, [.upNext(place)])
    XCTAssertNil(store.state?.runId)
    let sent = await transport.count
    XCTAssertEqual(sent, 0)
  }

  func testCatalogVisitorStartsAsGuestBeforeReadingTheLesson() async {
    let cache = AppCache(session: SessionStore.preview())
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      XCTFail("A catalog visitor would wait on an anonymous lesson read before starting as a guest")
      return nil
    }
    let store = player(cache: cache, content: content, activated: false, firstAnswer: "right")
    await store.load()
    XCTAssertEqual(store.screen, .sessionRequired(nil))
  }

  func testReopeningAfterACatalogGuessKeepsItsRevealOneScreenBack() async throws {
    let guess = try JSONDecoder().decode(
      LessonStep.self,
      from: Data(
        """
        {"id":"first","position":0,"pictureWaitStartedAt":0,"kind":"hook",
         "content":{"variant":"guess","question":"Do cells make up living things?",
         "options":[{"id":"yes","isCorrect":true,"text":"Yes"},
                    {"id":"no","isCorrect":false,"text":"No"}],"reveal":"Living things have cells."}}
        """.utf8))
    let lesson = PlayableLesson(
      id: "lesson", title: "Cells", language: "en", targetLanguage: nil, chapterTitle: nil,
      steps: [guess, try markedLesson().steps[1]], summary: nil, tutorSuggestions: [])
    let transport = OpeningStartTransport(holds: false)
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in .ready(lesson) }
    let first = player(
      cache: cache, content: content, transport: transport, activated: false, firstAnswer: "no")
    await first.load()
    first.continueLesson()
    try await waitForTestCondition { await transport.places.last?.place.stepId == "second" }
    first.leave()

    let reopened = openingPlayer(lesson, transport: transport)
    await reopened.load()
    XCTAssertEqual(reopened.state?.currentStep?.id, "second")
    reopened.goBack()
    XCTAssertEqual(reopened.state?.currentAnswer, .hookGuess(optionId: "no"))
    XCTAssertEqual(reopened.state?.results["first"]?.isCorrect, false)
    let checks = await transport.checks
    XCTAssertTrue(checks.isEmpty)
  }

  func testCatalogCheckWaitsForInputAndARecordedAnswerRefreshesProgress() async throws {
    var lesson = try checkLesson(["one", "two"])
    lesson.resume = [heldAnswer("removed", attemptId: UUID().uuidString, isCorrect: true).runAnswer]
    let transport = OpeningStartTransport(holds: false)
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in .ready(lesson) }
    let clients = APIClientFactory.test(transport)
    let catalog = CourseCatalogStore(
      api: CourseCatalogAPI(clients: clients), language: "en", cache: cache)
    let progress = catalog.lessonStarted(id: lesson.id)
    await progress.load()
    XCTAssertNil(progress.value)
    let store = player(
      cache: cache, content: content, transport: transport, activated: false,
      firstAnswer: "wrong")
    await store.load()
    XCTAssertEqual(store.state?.currentAnswer, .check(optionId: "wrong"))
    XCTAssertFalse(progress.isInvalidated)
    let starts = await transport.count
    XCTAssertEqual(starts, 0)

    store.select(.check(optionId: "right"))
    await store.check()
    await waitUntil { progress.isInvalidated }
    await progress.show()
    XCTAssertEqual(progress.value, true)
    let checks = await transport.checks
    XCTAssertEqual(checks, ["one in run"])
  }

  func testStandaloneLessonResumesWithoutStartingUntilInput() async throws {
    var lesson = try checkLesson(["one", "two"])
    lesson.resume = [heldAnswer("one", attemptId: UUID().uuidString, isCorrect: true).runAnswer]
    for actsDuringRefresh in [false, true] {
      let transport = OpeningStartTransport(holds: false)
      let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
      let gate = TestGate()
      var earlier = lesson
      earlier.resume = []
      var reads = 0
      let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
        reads += 1
        if reads == 1 { return .ready(earlier) }
        await gate.wait()
        return .ready(lesson)
      }
      await content.load()
      let store = player(cache: cache, content: content, transport: transport, activated: false)
      let loading = Task { await store.load() }
      try await waitForTestCondition("The cached lesson is being refreshed") {
        content.isRefreshing
      }
      XCTAssertEqual(store.screen, .playing)
      XCTAssertEqual(store.state?.currentStep?.id, "one")
      let before = await transport.count
      XCTAssertEqual(before, 0)
      if actsDuringRefresh { store.act() }
      gate.open()
      await loading.value
      XCTAssertEqual(store.state?.currentStep?.id, actsDuringRefresh ? "one" : "two")
      if !actsDuringRefresh {
        let afterRefresh = await transport.count
        XCTAssertEqual(afterRefresh, 0)
        store.act()
      }
      let started = await store.ensureRun()
      XCTAssertTrue(started)
    }
  }

  func testContinueMovesOnWhileTheRunStarts() async throws {
    let transport = OpeningStartTransport(holds: true)
    let store = try openingPlayer(markedLesson(), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    store.continueLesson()

    XCTAssertEqual(store.state?.currentStep?.id, "second")
    store.leave()
    await transport.release()
    await loading.value
    XCTAssertEqual(store.state?.currentStep?.id, "second")
    try await waitForTestCondition { await transport.places.first?.place.stepId == "second" }
  }

  func testAFailedPlaceOutlivesThePlayerAndReplaysBeforeTheNextStart() async throws {
    let defaults = ownDefaults()
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    let lesson = try markedLesson()
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in .ready(lesson) }
    let offline = OpeningStartTransport(holds: false, failsPlaces: true)
    let first = player(cache: cache, content: content, transport: offline, defaults: defaults)
    await first.load()
    first.continueLesson()
    first.leave()
    try await waitForTestCondition { await offline.places.count == 1 }

    let other = CurrentAccount(
      account: CurrentAccount.planTestAccount.account,
      user: AccountUser(
        email: "other@zoonk.test", id: "other", image: nil, name: "Other", username: nil))
    let otherCache = AppCache(session: SessionStore.preview(account: other))
    let otherContent: Resource<LessonLoad> = otherCache.resource(audience: .viewer) { _ in
      .ready(lesson)
    }
    let otherTransport = OpeningStartTransport(holds: false)
    let otherPlayer = player(
      cache: otherCache, content: otherContent, transport: otherTransport, defaults: defaults)
    await otherPlayer.load()
    let otherPosts = await otherTransport.places
    XCTAssertTrue(otherPosts.isEmpty)
    XCTAssertEqual(otherPlayer.state?.currentStep?.id, "first")

    let online = OpeningStartTransport(holds: false)
    let second = player(cache: cache, content: content, transport: online, defaults: defaults)
    await second.load()
    let operations = await online.operations
    XCTAssertEqual(operations.prefix(2), ["updateLibraryLessonPlace", "createLibraryLessonStart"])
    let posts = await online.places
    XCTAssertEqual(posts.map(\.runId), ["run"])
    XCTAssertEqual(posts.first?.place.stepId, "second")
    XCTAssertEqual(second.state?.currentStep?.id, "second")
    second.goBack()
    await second.load()
    let after = await online.places
    XCTAssertEqual(after.count, 1)
  }

  func testADrawnLessonLeftHalfwayOpensOnWhatWasPlayedAndTapped() async throws {
    let lesson = try drawnLesson()
    let (watch, board) = (lesson.steps[0], lesson.steps[1])
    let transport = OpeningStartTransport(holds: false)

    let watching = openingPlayer(lesson, transport: transport)
    await watching.load()
    let film = try XCTUnwrap(watching.drawnPlayer(for: watch))
    XCTAssertFalse(film.isDone)
    film.press(soundsEnabled: false)
    watching.leave()
    XCTAssertFalse(film.isDone, "cut short, so nobody saw it")
    XCTAssertFalse(film.isBusy)
    watching.played(watch)
    try await waitForTestCondition { await !transport.places.isEmpty }

    let tapping = openingPlayer(lesson, transport: transport)
    await tapping.load()
    XCTAssertEqual(tapping.drawnPlayer(for: watch)?.isDone, true)
    tapping.continueLesson()
    let first = try XCTUnwrap(tapping.placing(on: board))
    let asked = try XCTUnwrap(first.inHand)
    let wrong = try XCTUnwrap(first.situations.first { $0.groupId != asked.groupId }).groupId
    tapping.place(on: wrong, in: board)
    tapping.place(on: asked.groupId, in: board)
    let left = try XCTUnwrap(tapping.placing(on: board))
    try await waitForTestCondition {
      await transport.places.last?.place.draft?.work == left.draft
    }

    let reopened = openingPlayer(lesson, transport: transport)
    await reopened.load()
    XCTAssertEqual(reopened.state?.currentStep?.id, board.id)
    XCTAssertEqual(reopened.placing(on: board), left)
    while let situation = reopened.placing(on: board)?.inHand {
      reopened.place(on: situation.groupId, in: board)
    }
    XCTAssertEqual(reopened.placing(on: board)?.answer?.pairs?[asked.id], wrong)
  }

  /// Its play is the only way on, so a figure in its place would hold the learner there.
  func testAFigureTheBuddyDrewNeverTakesTheLessonsOwnDrawingsPlace() async throws {
    var lesson = try drawnLesson()
    let watch = lesson.steps[0].id
    let table = try JSONDecoder().decode(
      ActivityExploreContent.self,
      from: Data(#"{"template":"table","fields":{"headings":["x","y"],"rows":[["2","7"]]}}"#.utf8))
    lesson.appliedFigures = [.init(changeId: "change", content: table, stepId: watch)]
    let store = openingPlayer(lesson, transport: OpeningStartTransport(holds: false))
    await store.load()
    XCTAssertNil(store.appliedFigure(for: watch))
  }

  func testASetSendsItsLatestSoundAsItStopsWithoutARequestForEachOne() async throws {
    let step = try JSONDecoder().decode(LessonStep.self, from: Data(setStep.utf8))
    guard case .activity(let content) = step.content else { return XCTFail("No set") }
    let score = try XCTUnwrap(content.score)
    let lesson = PlayableLesson(
      id: "lesson", title: "Three notes", language: "en", targetLanguage: nil, chapterTitle: nil,
      steps: [step], summary: nil, tutorSuggestions: [])
    let transport = OpeningStartTransport(holds: false)
    let store = openingPlayer(lesson, transport: transport)
    await store.load()
    store.continueLesson()

    var now = 0.0
    let speaker = SilentSpeaker()
    let set = PlaySession(score: score, work: PlayWork(score), speaker: speaker, now: { now })
    set.start(ear: nil)
    store.keepSet(set.work, for: step.id, isMidPart: false)
    try await waitForTestCondition { await transport.places.last?.place.draft != nil }
    let before = await transport.places.count

    for _ in 0..<400 where set.marks.count < 5 {
      now += 0.05
      set.tick()
      store.keepSet(set.work, for: step.id, isMidPart: true)
      await Task.yield()
    }

    let during = await transport.places.count
    XCTAssertEqual(during, before)

    set.pause()
    store.keepSet(set.work, for: step.id, isMidPart: false)
    try await waitForTestCondition { await transport.places.count == before + 1 }
    let sent = await transport.places.last?.place.draft?.work[PlayWork.draftKey]
    XCTAssertEqual(
      try JSONDecoder().decode(PlayWork.self, from: Data(try XCTUnwrap(sent).utf8)), set.work)
  }

  func testADeviceGradedCheckShowsItsVerdictWhileTheRunStartsAndIsSavedInIt() async throws {
    let transport = OpeningStartTransport(holds: true)
    let store = try openingPlayer(checkLesson(["one", "two"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    store.select(.check(optionId: "right"))
    let checking = Task { await store.check() }

    await waitUntil { store.state?.phase == .feedback }
    XCTAssertEqual(store.state?.results["one"]?.isCorrect, true)
    await transport.release()
    await loading.value
    await checking.value
    await waitUntil { store.held.isEmpty }
    let checks = await transport.checks
    XCTAssertEqual(checks, ["one in run"])
  }

  func testSketchDraftKeepsPenLiftsAndReturnsToTheSamePad() throws {
    let data = Data(
      #"""
      {
        "check": {
          "kind": "explore",
          "explanation": "No exemplo, um retângulo forma o corpo da caneca, um oval mostra a abertura e uma curva ligada ao corpo faz a alça."
        },
        "fields": {
          "criteria": [{"strength": "O corpo lembra um retângulo.", "revision": "Use um retângulo para o corpo."}, {"strength": "Um oval mostra a abertura no alto.", "revision": "Desenhe um oval no alto para mostrar a abertura."}, {"strength": "A curva da alça toca o corpo nas duas pontas.", "revision": "Ligue as duas pontas da curva da alça ao corpo."}],
          "comparison": "Compare as etiquetas.",
          "reference": {
            "alt": "Caneca branca com flores e alça à direita, vista um pouco de cima.",
            "prompt": "A single tall straight-sided white mug seen slightly from above, with small flowers, an oval opening and a curved handle on the right."
          },
          "construction": {
            "alt": "Retângulo com um oval no alto e uma curva na lateral direita.",
            "prompt": "A simple line drawing of a tall mug on white, seen slightly from above. An upright rectangle with a horizontal oval replacing its top edge and a C-shaped curve attached to the right side. No decoration."
          }
        },
        "practice": {
          "bridge": {
            "title": "Uma caneca na etiqueta",
            "text": "Na etiqueta da mudança, as flores de Nayara viraram um borrão. Vamos desenhar a caneca com poucas linhas."
          },
          "hints": [
            {
              "text": "Comece pela maior forma da caneca."
            },
            {
              "text": "Onde as pontas da alça encostam?"
            }
          ]
        },
        "prompt": "Desenhe a caneca com poucas linhas.",
        "template": "sketch"
      }

      """#.utf8)
    let content = try JSONDecoder().decode(ActivityStepContent.self, from: data)
    let tool = try XCTUnwrap(content.tool)
    let draft = try XCTUnwrap(
      SketchFields.answer([
        [.init(x: 0, y: 0), .init(x: 0.1, y: 0)], [.init(x: 0.9, y: 1), .init(x: 1, y: 1)],
      ]))
    let restored = try JSONDecoder().decode(ActivityAnswer.self, from: JSONEncoder().encode(draft))
    let checked = try JSONDecoder().decode(
      Components.Schemas.LessonStepCheckResult.self,
      from: Data(
        #"{"checked":false,"isCorrect":false,"savedMistake":false,"corrections":[],"readings":{"kind":"sketch","strokes":[[{"x":0,"y":0},{"x":1,"y":1}]],"assessment":{"subject":"drawing","points":["A curva toca o corpo."],"right":true}}}"#
          .utf8))
    let graded = try XCTUnwrap(LessonStepResult(checked).sketch)
    XCTAssertTrue(tool.requestsFeedback)
    XCTAssertTrue(tool.complete(graded))
    XCTAssertEqual(graded.value["assessment"]?["right"], .bool(true))
    let unassessed = try JSONDecoder().decode(
      Components.Schemas.LessonStepCheckResult.self,
      from: Data(
        #"{"checked":false,"isCorrect":false,"savedMistake":false,"corrections":[],"readings":{"kind":"sketch","strokes":[],"thumbnail":"YWJj"}}"#
          .utf8))
    let photo = try XCTUnwrap(LessonStepResult(unassessed).sketch)
    XCTAssertEqual(photo.value["thumbnail"], .string("YWJj"))
    XCTAssertNil(PracticeAssessment(sketch: photo))
    XCTAssertFalse(tool.complete(restored))
    XCTAssertTrue(
      tool.complete(
        try XCTUnwrap(
          SketchFields.answer(
            SketchFields.strokes(restored) + [[.init(x: 0, y: 0), .init(x: 1, y: 1)]]))))
  }

  func testSpeakingDefersBeforeRecordingAndReopensWithoutStartingAnotherRun() async throws {
    let data = Data(
      #"""
      {
        "id": "practice",
        "kind": "activity",
        "position": 0,
        "content": {
          "check": {
            "explanation": "A pergunta final convida o grupo a decidir quando testar a ideia.",
            "kind": "explore"
          },
          "fields": {
            "sample": "Sugiro uma caixa com etiqueta, para achar tudo. Testamos hoje?",
            "situation": "As canetas e fichas da biblioteca vivem sumindo."
          },
          "practice": {
            "bridge": {
              "text": "Os materiais da biblioteca somem. Grave uma sugestão para os voluntários e ouça como ficou.",
              "title": "Uma sugestão para o grupo"
            },
            "hints": [
              {
                "text": "Toque em Gravar e fale com os voluntários."
              },
              {
                "text": "O que o grupo pode fazer no próximo encontro?"
              }
            ]
          },
          "prompt": "Faça uma sugestão ao grupo.",
          "template": "speak"
        }
      }
      """#.utf8)
    let step = try JSONDecoder().decode(LessonStep.self, from: data)
    let lesson = PlayableLesson(
      id: "lesson", title: "Uma sugestão para o grupo", language: "pt", targetLanguage: nil,
      chapterTitle: nil, steps: [step], summary: nil, tutorSuggestions: [])
    let transport = OpeningStartTransport(holds: false)
    let store = openingPlayer(lesson, transport: transport)
    await store.load()
    let ready = await store.submitPractice(.prepare, stepId: step.id, reopened: nil)
    XCTAssertEqual(ready?.practiceStatus, "ready")
    store.continueLesson()
    let deferred = await store.submitPractice(._defer, stepId: step.id, reopened: nil)
    XCTAssertEqual(deferred?.practiceStatus, "deferred")
    let clip = VoiceRecording(audio: Data([1, 2, 3]), durationMs: 1500)
    let result = await store.submitPractice(
      .record, stepId: step.id, reopened: "previous", clip: clip)
    XCTAssertEqual(result?.answerText, "Testamos hoje?")
    XCTAssertEqual(result?.practiceFeedback?.quote, "hoje")
    let requests = await transport.checks
    XCTAssertEqual(requests, ["practice in run", "practice in run", "practice in previous"])
  }

  func testWritingGetsOneNotePerSubmissionAndRetainsTheWordsForRevision() async throws {
    let data = Data(
      #"""
      {"id":"message","position":0,"kind":"activity","content":{"template":"shortWriting",
      "prompt":"Rewrite the request.","fields":{"parts":[{"id":"message","label":"Team message",
      "original":"Anyone free?","sample":"Sam, could you send me the price list?"}],
      "situation":"Sam has the price list you need for a customer."},
      "check":{"kind":"explore","explanation":"Name the person."},
      "practice":{"bridge":{"title":"Let’s ask the team.","text":"You need a file."},"hints":[]}}}
      """#.utf8)
    let step = try JSONDecoder().decode(LessonStep.self, from: data)
    let lesson = PlayableLesson(
      id: "lesson", title: "Team", language: "en", targetLanguage: nil, chapterTitle: nil,
      steps: [step], summary: nil, tutorSuggestions: [])
    let transport = OpeningStartTransport(holds: false)
    let store = openingPlayer(lesson, transport: transport)
    await store.load()
    store.continueLesson()
    for invalid in ["Ａnyone FREE!", "123a", String(repeating: "😀", count: 120) + "Sam"] {
      let copy = LessonAnswer.activity(.assignment(["message": invalid]))
      XCTAssertFalse(step.canCheck(copy, openedAt: .now))
    }
    let sent = LessonAnswer.activity(.assignment(["message": "Sam, can you help?"]))
    store.select(sent)
    let before = await transport.checks
    XCTAssertTrue(before.isEmpty)
    await store.check()
    XCTAssertEqual(
      store.state?.currentResult?.practiceFeedback?.explanation, "Ask for the price list by name.")
    XCTAssertEqual(store.state?.currentResult?.checked, false)
    store.repeatPractice()
    XCTAssertEqual(store.state?.currentAnswer, sent)
    store.select(.activity(.assignment(["message": "Sam, please send prices."])))
    await store.check()
    let checks = await transport.checks
    XCTAssertEqual(checks, ["message in run", "message in run"])
    XCTAssertNil(store.state?.currentResult?.practiceFeedback)
    XCTAssertEqual(store.state?.practiceView, .debrief)
    XCTAssertEqual(store.state?.currentResult?.checked, false)
  }

  private func lampLesson() throws -> (LessonStep, PlayableLesson) {
    let step = try lampPractice()
    let lesson = PlayableLesson(
      id: "lesson", title: "Lamp", language: "en", targetLanguage: nil, chapterTitle: nil,
      steps: [step], summary: nil, tutorSuggestions: [])
    return (step, lesson)
  }

  /// A try on a tool that didn't work stays on it: it's neither sent nor scored, however often.
  func testAMissOnAToolIsNeverSentAndTheRightAnswerCountsAsTheFirst() async throws {
    let (step, lesson) = try lampLesson()
    let transport = OpeningStartTransport(holds: false)
    let store = openingPlayer(lesson, transport: transport)
    await store.load()

    store.select(.activity(.controls(["R": 20])))
    await store.check()
    XCTAssertNotNil(store.state?.missedTry)
    XCTAssertEqual(store.state?.phase, .playing)
    var checks = await transport.checks
    XCTAssertEqual(checks, [])

    store.select(.activity(.controls(["R": 12])))
    XCTAssertNil(store.state?.missedTry)
    await store.check()
    await waitUntil { store.held.isEmpty }
    checks = await transport.checks
    XCTAssertEqual(checks, ["lamp in run"])
    XCTAssertEqual(store.state?.firstVerdicts[step.id], true)
  }

  func testReopensTheLastPracticeResultWithTheOriginalMiss() async throws {
    let (step, lesson) = try lampLesson()
    let hit = ActivityAnswer.controls(["R": 12])
    let saved = String(decoding: try JSONEncoder().encode(hit), as: UTF8.self)
    let answers = """
      [{"stepId":"lamp","isCorrect":false,"answeredAt":"2026-11-07T08:00:00.000Z",
        "answer":{"kind":"activity","answer":\(saved)},
        "result":{"answerText":null,"checked":true,"correctAnswer":null,"corrections":[],
          "expected":null,"feedback":null,"isCorrect":true,"keyPoints":null,
          "savedMistake":false,"score":1,"spelling":null}}]
      """
    let reopened = openingPlayer(
      lesson, transport: OpeningStartTransport(holds: false, runAnswers: answers))
    await reopened.load()
    XCTAssertEqual(reopened.state?.queue, [step.id])
    XCTAssertEqual(reopened.state?.currentAnswer, .activity(hit))
    XCTAssertEqual(reopened.state?.currentResult?.isCorrect, true)
    XCTAssertEqual(reopened.state?.firstVerdicts[step.id], false)
  }

  func testRetryingStartKeepsAndSavesLocallyCheckedAnswersOnce() async throws {
    let transport = OpeningStartTransport(holds: true, failingStarts: [1])
    let store = try openingPlayer(checkLesson(["one", "two", "three"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    for step in ["one", "two"] {
      store.select(.check(optionId: "right"))
      await store.check()
      XCTAssertEqual(store.state?.results[step]?.isCorrect, true)
      store.continueLesson()
    }
    await transport.release()
    await loading.value
    XCTAssertTrue(store.hasUnsavedAnswers)
    XCTAssertEqual(store.state?.currentStep?.id, "three")

    let retrying = Task { await store.ensureRun() }
    await startRequested(transport, count: 2)
    XCTAssertEqual(store.state?.currentStep?.id, "three")
    XCTAssertEqual(store.state?.results["one"]?.isCorrect, true)
    XCTAssertEqual(store.state?.results["two"]?.isCorrect, true)
    await transport.release()
    _ = await retrying.value
    await waitUntil { store.held.isEmpty }
    let checks = await transport.checks
    XCTAssertEqual(checks.sorted(), ["one in run", "two in run"])
    XCTAssertFalse(store.hasUnsavedAnswers)
    XCTAssertEqual(store.state?.runId, "run")
    XCTAssertEqual(store.state?.currentStep?.id, "three")
  }

  func testALessonFinishedWhileTheStartFailsCanRetryCompletion() async throws {
    let transport = OpeningStartTransport(holds: true, failingStarts: [1])
    let store = try openingPlayer(checkLesson(["one", "two"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    for _ in ["one", "two"] {
      store.select(.check(optionId: "right"))
      await store.check()
      store.continueLesson()
    }
    XCTAssertEqual(store.state?.phase, .completed)
    XCTAssertEqual(store.state?.completion?.status, .saving)
    await transport.release()
    await loading.value
    await waitUntil { store.state?.completion?.status == .failed }

    let retrying = Task { await store.finish() }
    await startRequested(transport, count: 2)
    await transport.release()
    await retrying.value
    await waitUntil { store.held.isEmpty }
    XCTAssertEqual(store.state?.runId, "run")
    XCTAssertEqual(store.screen, .playing)
    XCTAssertEqual(store.state?.phase, .completed)
    await waitUntil { store.state?.completion?.status != .saving }
  }

  func testAServerCheckShowsItIsCheckingWhileTheRunStarts() async throws {
    let transport = OpeningStartTransport(holds: true)
    let store = try openingPlayer(
      checkLesson(["spoken"], spoken: ["spoken"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    store.select(.spokenAnswer(text: "Bonjour"))
    let checking = Task { await store.check() }

    await waitUntil { store.state?.phase == .checking }
    let before = await transport.checks
    XCTAssertEqual(before, [])
    await transport.release()
    await loading.value
    await checking.value
    XCTAssertEqual(store.state?.phase, .feedback)
    let after = await transport.checks
    XCTAssertEqual(after, ["spoken in run"])
  }

  func testALearnerWhoDidNothingIsResumedToTheirFurthestScreen() async throws {
    let transport = OpeningStartTransport(holds: true, runAnswers: runAnswers(["one", "two"]))
    let store = try openingPlayer(checkLesson(["one", "two", "three"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    await transport.release()
    await loading.value

    XCTAssertEqual(store.state?.currentStep?.id, "three")
  }

  func testRestoredProgressDoesNotKeepTheScreenWhenAdmissionHasNewerAnswers() async throws {
    let transport = OpeningStartTransport(holds: true, runAnswers: runAnswers(["one", "two"]))
    var lesson = try checkLesson(["one", "two", "three"])
    lesson.resume = [heldAnswer("one", attemptId: UUID().uuidString, isCorrect: true).runAnswer]
    let store = openingPlayer(lesson, transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    XCTAssertEqual(store.state?.currentStep?.id, "two")
    await transport.release()
    await loading.value

    XCTAssertEqual(store.state?.currentStep?.id, "three")
  }

  func testActivityAnswerOnAResumedScreenSurvivesAdmissionWithoutATap() async throws {
    let transport = OpeningStartTransport(holds: true, runAnswers: runAnswers(["one"]))
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    var lesson = try checkLesson(["one", "two"], code: ["two"])
    lesson.resume = [heldAnswer("one", attemptId: UUID().uuidString, isCorrect: true).runAnswer]
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in .ready(lesson) }
    let store = player(cache: cache, content: content, transport: transport, activated: false)
    await store.load()
    XCTAssertEqual(store.state?.currentStep?.id, "two")
    let answer = LessonAnswer.activity(.output("1"))
    store.select(answer)
    await startRequested(transport)
    await transport.release()
    let started = await store.ensureRun()
    XCTAssertTrue(started)
    XCTAssertEqual(store.state?.currentStep?.id, "two")
    XCTAssertEqual(store.state?.currentAnswer, answer)
  }

  /// A first miss on a match board or a take still recording changes no answer; the tap that
  /// started it is the learner acting.
  func testATapThatChangesNoAnswerKeepsItsScreen() async throws {
    let transport = OpeningStartTransport(holds: true, runAnswers: runAnswers(["one", "two"]))
    let store = try openingPlayer(checkLesson(["one", "two", "three"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    store.act()
    await transport.release()
    await loading.value

    XCTAssertEqual(store.state?.currentStep?.id, "one")
    XCTAssertEqual(store.state?.runId, "run")
  }

  func testACanvasWritingItsOwnStateDoesNotKeepTheScreen() async throws {
    let transport = OpeningStartTransport(holds: true, runAnswers: runAnswers(["one"]))
    let store = try openingPlayer(
      checkLesson(["intro", "one", "two"], explanations: ["intro"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    store.work(for: "intro", round: 0).set(30, for: "revealed")
    await transport.release()
    await loading.value

    XCTAssertEqual(store.state?.currentStep?.id, "two")
  }

  func testAnswerInputKeepsItsScreenWhenTheRunLands() async throws {
    let inputs: [LessonAnswer] = [
      .typedAnswer(text: "Par"),
      .check(optionId: "wrong"),
      .matchColumns(userPairs: [.init(left: "chat", right: "cat")], mistakes: 1),
    ]

    for input in inputs {
      let transport = OpeningStartTransport(holds: true, runAnswers: runAnswers(["one", "two"]))
      let store = try openingPlayer(checkLesson(["one", "two", "three"]), transport: transport)
      let loading = Task { await store.load() }
      await startRequested(transport)

      store.act()
      store.select(input)
      await transport.release()
      await loading.value

      XCTAssertEqual(store.state?.currentStep?.id, "one", "\(input)")
      XCTAssertEqual(store.state?.currentAnswer, input)
      XCTAssertEqual(store.state?.runId, "run")
    }
  }

  func testAPendingCheckKeepsItsScreenWhenTheRunLands() async throws {
    let transport = OpeningStartTransport(holds: true, runAnswers: runAnswers(["spoken"]))
    let store = try openingPlayer(
      checkLesson(["spoken", "next"], spoken: ["spoken"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    store.act()
    store.select(.spokenAnswer(text: "Bonjour"))
    let checking = Task { await store.check() }
    await waitUntil { store.state?.phase == .checking }
    await transport.release()
    await loading.value
    await checking.value

    XCTAssertEqual(store.state?.currentStep?.id, "spoken")
    XCTAssertEqual(store.state?.phase, .feedback)
  }

  func testAnAnswerGivenBeforeAFailedStartKeepsItsScreenOnceItStarts() async throws {
    let transport = OpeningStartTransport(
      holds: true, failingStarts: [1], runAnswers: runAnswers(["one", "two"]))
    let store = try openingPlayer(checkLesson(["one", "two", "three"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)
    store.act()
    store.select(.check(optionId: "right"))
    await transport.release()
    await loading.value
    XCTAssertEqual(store.state?.currentStep?.id, "one")

    let retrying = Task { await store.ensureRun() }
    await startRequested(transport, count: 2)
    await transport.release()
    _ = await retrying.value

    XCTAssertEqual(store.state?.runId, "run")
    XCTAssertEqual(store.state?.currentStep?.id, "one")
    XCTAssertEqual(store.state?.currentAnswer, .check(optionId: "right"))
  }

  /// As the recorder does with a take: it waits for the run, then the grade lands on its screen.
  func testASpokenTakeKeepsItsScreenWhenTheRunLands() async throws {
    let transport = OpeningStartTransport(holds: true, runAnswers: runAnswers(["spoken"]))
    let store = try openingPlayer(
      checkLesson(["spoken", "next"], spoken: ["spoken"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)

    store.act()
    let take = Task {
      guard await store.ensureRun() else { return }
      store.resolveSpoken(
        SpokenAnswerVerdict(
          isCorrect: true, score: 1, transcript: "Bonjour", feedback: nil,
          heard: SpokenHeard(words: [], wordsToPractice: [])), stepId: "spoken")
    }
    await transport.release()
    await loading.value
    await take.value

    XCTAssertEqual(store.state?.currentStep?.id, "spoken")
    XCTAssertEqual(store.state?.phase, .feedback)
    XCTAssertEqual(store.state?.currentResult?.answerText, "Bonjour")
  }

  func testFinishingWaitsForADisputeStillOutAndLeavesTheTakeOut() async throws {
    let transport = OpeningStartTransport(holds: false)
    let store = try openingPlayer(checkLesson(["spoken"], spoken: ["spoken"]), transport: transport)
    await store.load()
    store.act()
    let held = HeldDispute()
    let dispute = SpokenTakeDispute(takeId: "take", audio: Data([1]), requests: held.requests)
    store.resolveSpoken(
      SpokenAnswerVerdict(
        isCorrect: false, score: 0, transcript: "Bonsoir", feedback: nil,
        heard: SpokenHeard(words: [], wordsToPractice: []), attemptId: "take", dispute: dispute),
      stepId: "spoken")
    XCTAssertEqual(store.state?.firstVerdicts, ["spoken": false])

    dispute.dispute()
    store.continueLesson()
    XCTAssertNil(dispute.audio, "Continue took the bar and its audio away")
    for _ in 0..<1_000 { await Task.yield() }
    let beforeDispute = await transport.operations
    XCTAssertFalse(beforeDispute.contains("createLibraryLessonCompletion"))

    held.answer(.done(.disputed(wantsRecording: true)))
    await waitUntil { store.state?.completion?.status != .saving }

    XCTAssertEqual(store.state?.firstVerdicts, [:])
    let operations = await transport.operations
    XCTAssertEqual(operations.last, "createLibraryLessonCompletion")
  }

  func testTheNextAnswerShowsItsVerdictBeforeItWaitsToSaveBehindADispute() async throws {
    let transport = HeldAnswersTransport(runAnswers: "[]")
    let store = try checksPlayer(
      steps: ["spoken", "check"], spoken: ["spoken"], transport: transport)
    await store.load()
    store.act()
    let held = HeldDispute()
    let dispute = SpokenTakeDispute(takeId: "take", audio: Data([1]), requests: held.requests)
    store.resolveSpoken(
      SpokenAnswerVerdict(
        isCorrect: false, score: 0, transcript: "Bonsoir", feedback: nil,
        heard: SpokenHeard(words: [], wordsToPractice: []), attemptId: "take", dispute: dispute),
      stepId: "spoken")

    dispute.dispute()
    try await held.waitForRequest()
    store.continueLesson()
    XCTAssertEqual(store.state?.currentStep?.id, "check")
    store.select(.check(optionId: "right"))
    await store.check()
    XCTAssertEqual(store.state?.phase, .feedback)

    for _ in 0..<1_000 { await Task.yield() }
    let beforeDispute = await transport.requests
    XCTAssertEqual(beforeDispute, ["start"])

    held.answer(.done(.disputed(wantsRecording: false)))
    await dispute.settled()
    await waitUntil { store.held.isEmpty }
    XCTAssertEqual(store.state?.firstVerdicts, ["check": true])
    let afterDispute = await transport.requests
    XCTAssertEqual(afterDispute.count, 2)
    XCTAssertTrue(afterDispute.last?.hasPrefix("check ") == true)
  }

  func testARunRestoresATakeDisputedEarlierAsNotCounted() async throws {
    let disputed = #"""
      {"stepId":"spoken","isCorrect":false,"answeredAt":"2026-11-07T08:01:00.000Z","answer":null,
       "result":{"answerText":"Bonsoir","checked":false,"correctAnswer":"Bonjour","corrections":[],
       "disputed":true,"expected":null,"feedback":null,"isCorrect":false,"keyPoints":null,
       "savedMistake":false,"score":null,"spelling":null}}
      """#
    let answers = String(runAnswers(["one"]).dropLast()) + "," + disputed + "]"
    let transport = OpeningStartTransport(holds: false, runAnswers: answers)
    let store = try openingPlayer(
      checkLesson(["one", "spoken", "two"], spoken: ["spoken"]), transport: transport)

    await store.load()

    XCTAssertEqual(store.state?.currentStep?.id, "two")
    XCTAssertEqual(store.state?.firstVerdicts, ["one": true])
    let result = try XCTUnwrap(store.state?.results["spoken"])
    XCTAssertTrue(result.isDisputed)
    XCTAssertNil(result.correctAnswer, "no answer line under “Not counted”")
    XCTAssertEqual(result.answerText, "Bonsoir")
  }

  func testALineNobodyHeardIsSaidOnceWithNoVerdict() async throws {
    let transport = OpeningStartTransport(holds: false)
    let store = try openingPlayer(
      checkLesson(["spoken", "one"], spoken: ["spoken"]), transport: transport)
    await store.load()
    let take = VoiceRecording(audio: Data([1]), durationMs: 900)

    await store.said(take, stepId: "spoken")
    await store.said(take, stepId: "spoken")
    await waitUntil { store.held.isEmpty }

    let state = try XCTUnwrap(store.state)
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertEqual(state.currentAnswer, .said)
    XCTAssertNil(ShownVerdict(state))
    XCTAssertNil(state.countedVerdict("spoken"))
    XCTAssertEqual(store.ownTake.recording?.attemptId, take.attemptId)
    let checks = await transport.checks
    XCTAssertEqual(checks, ["spoken in run"])

    store.continueLesson()
    XCTAssertEqual(store.state?.segments, [.done, .current])
    XCTAssertEqual(store.state?.score.answered, 0)
    XCTAssertNil(store.ownTake.recording, "their voice goes with its screen")
  }

  func testALineSaidEarlierIsntAskedAgain() async throws {
    let said = #"""
      {"stepId":"spoken","isCorrect":false,"answeredAt":"2026-11-07T08:01:00.000Z",
       "answer":{"kind":"said"},
       "result":{"answerText":null,"checked":false,"correctAnswer":null,"corrections":[],
       "expected":null,"feedback":null,"isCorrect":false,"keyPoints":null,
       "savedMistake":false,"score":null,"spelling":null}}
      """#
    let answers = String(runAnswers(["one"]).dropLast()) + "," + said + "]"
    let transport = OpeningStartTransport(holds: false, runAnswers: answers)
    let store = try openingPlayer(
      checkLesson(["one", "spoken", "two"], spoken: ["spoken"]), transport: transport)

    await store.load()

    XCTAssertEqual(store.state?.currentStep?.id, "two")
    XCTAssertEqual(store.state?.queue, ["one", "spoken", "two"])
    XCTAssertEqual(store.state?.answers["spoken"], .said)
    XCTAssertEqual(store.state?.firstVerdicts, ["one": true])
  }

  func testCanvasWorkMadeBeforeTheRunSurvivesItStarting() async throws {
    let transport = OpeningStartTransport(holds: true)
    let store = try openingPlayer(checkLesson(["one", "two"]), transport: transport)
    let loading = Task { await store.load() }
    await startRequested(transport)
    let work = store.work(for: "one", round: 0)
    work.set(["left": "right"], for: "pairs")

    await transport.release()
    await loading.value

    XCTAssertEqual(
      store.work(for: "one", round: 0).value("pairs") as [String: String]?, ["left": "right"])
  }

  func testReopenedLessonShowsTheSavedDrawingOnlyOnItsOwnStep() async {
    let dependencies = AppDependencies.hosted(
      transport: JSONTransport(
        body: #"""
          {"status":"ready","tutorSuggestions":[],"lesson":{
            "id":"lesson","title":"Functions","language":"en","description":"","canDo":null,
            "chapter":null,"level":"beginner","skills":[],"summary":null,
            "targetLanguage":null,"readingScript":null,"scriptChoices":[],
            "appliedFigures":[{"changeId":"change","stepId":"rule","content":{
              "template":"table","fields":{"headings":["x","y"],"rows":[["2","7"]]}}}],
            "steps":[{"id":"rule","position":1,"kind":"explanation",
              "content":{"title":"A function","text":"Multiply by three and add one."}}]}}
          """#))
    let playerDependencies = dependencies.lessonPlayer
    let content = playerDependencies.lesson(id: "lesson")
    await content.load()
    let opened = player(cache: playerDependencies.cache, content: content)
    XCTAssertEqual(opened.appliedFigure(for: "rule")?.content.template, "table")
    XCTAssertNil(opened.appliedFigure(for: "other"))
    guard case .ready(let lesson) = content.value else { return XCTFail("Expected the lesson") }
    let host = LessonHost(title: "How do functions work?", steps: lesson.steps)
    let explanation = playerDependencies.lesson(id: "lesson", hostedAs: host)
    await explanation.load()
    let hosted = player(cache: playerDependencies.cache, content: explanation)
    XCTAssertEqual(hosted.appliedFigure(for: "rule")?.changeId, "change")
  }

  func testReopeningALessonReusesItsFreshContent() async {
    let cache = AppCache(session: SessionStore.preview(account: nil))
    var reads = 0
    let outline = LessonOutline(
      id: "lesson", title: "A lesson", description: "")
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      reads += 1
      return .sessionRequired(outline)
    }

    let first = player(cache: cache, content: content)
    await first.load()
    let reopened = player(cache: cache, content: content)
    await reopened.load()

    XCTAssertEqual(first.screen, .sessionRequired(outline))
    XCTAssertEqual(reopened.screen, .sessionRequired(outline))
    XCTAssertEqual(reads, 1)
  }

  /// A language lesson opens with the words due today, so an older copy never plays first.
  func testALanguageLessonReadBeforeItsWordsMovedIsReadAgain() async throws {
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    var reads = 0
    var day = "today"
    let steps = try dictationLesson().steps
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer, domains: [.learnerModel])
    { _ in
      reads += 1
      return .ready(
        PlayableLesson(
          id: "lesson", title: "A lesson", language: "en", targetLanguage: "es", chapterTitle: nil,
          steps: Array(steps.dropFirst()), openers: reads == 1 ? Array(steps.prefix(1)) : [],
          readOn: day, summary: nil, tutorSuggestions: []))
    }
    await content.load()

    func open() async -> [String] {
      let store = player(
        cache: cache, content: content,
        transport: OpeningStartTransport(holds: false, clockIds: [nil]))
      await store.load()
      return store.state?.openerIds ?? []
    }

    let first = await open()
    XCTAssertEqual(first, ["dictation"])
    XCTAssertEqual(reads, 1)

    cache.invalidate([.learnerModel])
    let afterALesson = await open()
    XCTAssertEqual(afterALesson, [])
    XCTAssertEqual(reads, 2)

    day = "yesterday"
    await content.refresh()
    day = "today"
    _ = await open()
    XCTAssertEqual(reads, 4)
  }

  func testOnlyAnOpenersRecordingNamesTheRunItOpens() async throws {
    var lesson = try dictationLesson()
    lesson.openers = [try XCTUnwrap(checkLesson(["opener"]).steps.first)]
    let store = openingPlayer(
      lesson, transport: OpeningStartTransport(holds: false, clockIds: [nil]))
    await store.load()

    XCTAssertEqual(store.state?.currentStep?.id, "opener")
    XCTAssertEqual(store.openedRun(on: "opener"), "run")
    XCTAssertNil(store.openedRun(on: "dictation"))
  }

  func testGenerationCompletionRefreshesTheCachedOutline() async {
    let cache = AppCache(session: SessionStore.preview(account: nil))
    var reads = 0
    let outline = LessonOutline(id: "lesson", title: "Before", description: "")
    let ready = PlayableLesson(
      id: "lesson", title: "Ready", language: "en", targetLanguage: nil, chapterTitle: nil,
      steps: [], summary: nil, tutorSuggestions: [])
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      reads += 1
      return reads == 1 ? .notGenerated(outline) : .ready(ready)
    }
    await content.load()

    let store = player(cache: cache, content: content)
    await store.load(refresh: true)

    XCTAssertEqual(content.value, .ready(ready))
    XCTAssertEqual(reads, 2)
    XCTAssertEqual(
      store.screen,
      .sessionRequired(.init(id: "lesson", title: "Ready", description: "")))
  }

  func testALessonThisVersionCannotReadAsksForTheUpdateInsteadOfARetry() async {
    let cache = AppCache(session: SessionStore.preview(account: nil))
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      throw APIError.updateNeeded
    }

    let store = player(cache: cache, content: content)
    await store.load()

    XCTAssertEqual(store.screen, .updateNeeded)
  }

  func testFailedGenerationRefreshDoesNotReuseTheUnwrittenOutline() async {
    let cache = AppCache(session: SessionStore.preview(account: nil))
    var reads = 0
    let outline = LessonOutline(id: "lesson", title: "Before", description: "")
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      reads += 1
      if reads > 1 { throw APIError.network }
      return .notGenerated(outline)
    }
    await content.load()

    let store = player(cache: cache, content: content)
    await store.load(refresh: true)

    XCTAssertEqual(store.screen, .failed)
    XCTAssertEqual(reads, 2)
  }

  func testAPictureThatCameLateIsThereWhenTheLessonOpensAgain() async throws {
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    var reads = 0
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      reads += 1
      return .ready(try pictureLesson(isDrawn: reads > 1))
    }

    let first = player(cache: cache, content: content, transport: OfflineTransport())
    await first.load()
    await first.followLatePictures()
    let reopened = player(cache: cache, content: content, transport: OfflineTransport())
    await reopened.load()

    XCTAssertEqual(reads, 2)
    XCTAssertEqual(reopened.state?.steps["check"]?.imagePending, false)
    XCTAssertEqual(reopened.state?.steps["check"]?.image?.url, "https://example.com/a.png")
  }

  func testAnOfferIsOnlyAboutTheScreenItWasTappedOn() async throws {
    let store = try openingPlayer(markedLesson(), transport: OfflineTransport())
    await store.load()

    store.ask(suggestionId: "simpler")

    XCTAssertNotNil(store.startingOffer(about: "first"))
    XCTAssertNil(store.startingOffer(about: "second"), "moving on with Ask open never asks again")
  }

  func testICantListenNowMovesPastASentenceThatIsItsOwnAnswer() async throws {
    let store = try dictationPlayer(cantListen: false)
    await store.load()
    XCTAssertEqual(store.state?.currentStep?.id, "dictation")

    store.cantListenToday = true

    XCTAssertEqual(
      store.state?.currentStep?.id, "check", "reading it instead would show the answer")
  }

  func testICantTalkNowLeavesOutASpokenScreenUntilTurnedBackOn() async throws {
    let (store, choices) = try spokenPlayer()
    await store.load()
    XCTAssertEqual(store.state?.currentStep?.id, "speak")

    store.cantTalkToday = true
    XCTAssertEqual(store.state?.currentStep?.id, "check", "never typed instead")
    XCTAssertEqual(store.state?.notice, .speakingSkipped)

    store.restoreSkipped()
    XCTAssertEqual(store.state?.currentStep?.id, "speak")
    XCTAssertFalse(store.cantTalkToday)
    XCTAssertFalse(choices.isChosenToday(.cantTalk))
  }

  func testALessonOpenedWhileTheLearnerCantTalkLeavesOutItsSpokenScreens() async throws {
    let (store, _) = try spokenPlayer(cantTalk: true)
    await store.load()

    XCTAssertEqual(store.state?.currentStep?.id, "check")
    XCTAssertEqual(store.state?.notice, .speakingSkipped)
  }

  func testADeviceThatCantRecordLeavesOutSpokenScreensSilently() async throws {
    let (store, _) = try spokenPlayer(canRecord: false)
    await store.load()

    XCTAssertEqual(store.state?.currentStep?.id, "check")
    XCTAssertNil(store.state?.notice)
  }

  func testALessonOpenedWhileTheLearnerCantListenLeavesOutASentenceThatIsItsOwnAnswer()
    async throws
  {
    let store = try dictationPlayer(cantListen: true)
    await store.load()

    XCTAssertEqual(store.state?.currentStep?.id, "check")
  }

  /// An offer is dropped once the learner leaves its screen; coming back asks nothing, and
  /// the learner taps Ask again if they still want it.
  func testAnOfferLeftWithItsScreenStaysDroppedWhenTheLearnerComesBack() async throws {
    let store = try openingPlayer(
      markedLesson(), transport: HeldAnswersTransport(runAnswers: "[]"))
    await store.load()
    store.ask(suggestionId: "simpler")

    store.continueLesson()
    XCTAssertEqual(store.state?.currentStep?.id, "second")
    store.goBack()
    XCTAssertEqual(store.state?.currentStep?.id, "first")

    XCTAssertNil(store.startingOffer(about: "first"))
  }

  /// A long pause offers the buddy's help on that visit to the screen, until the learner opens it.
  func testAPauseOffersHelpUntilTheLearnerOpensTheBuddyOrLeavesTheScreen() async throws {
    let store = try openingPlayer(
      markedLesson(), transport: HeldAnswersTransport(runAnswers: "[]"))
    await store.load()
    store.isPaused = true
    XCTAssertTrue(store.offersHelp)

    store.continueLesson()
    store.goBack()
    XCTAssertFalse(store.offersHelp, "coming back starts a new pause")

    store.isPaused = true
    store.ask()
    XCTAssertFalse(store.offersHelp)
  }

  /// Loading the lesson again (a session renewed for the same learner) starts every answer over,
  /// so what was done on a canvas starts over with it.
  func testALessonLoadedAgainStartsItsCanvasWorkOver() async throws {
    let store = try openingPlayer(
      pictureLesson(isDrawn: true), transport: OpeningStartTransport(holds: false))
    await store.load()
    store.work(for: "check", round: try XCTUnwrap(store.state).rounds["check"] ?? 0)
      .set(["left": "right"], for: "pairs")

    await store.load()

    let work = store.work(for: "check", round: try XCTUnwrap(store.state).rounds["check"] ?? 0)
    XCTAssertNil(work.value("pairs") as [String: String]?)
  }

  /// A retry's canvas work stays while the learner looks back at the question's first attempt.
  func testARetrysCanvasWorkStaysWhileItsFirstAttemptShows() async throws {
    let store = try openingPlayer(
      pictureLesson(isDrawn: true), transport: OpeningStartTransport(holds: false))
    await store.load()
    store.work(for: "check", round: 1).set(["left": "right"], for: "pairs")

    _ = store.work(for: "check", round: 0)

    let retry = store.work(for: "check", round: 1)
    XCTAssertEqual(retry.value("pairs") as [String: String]?, ["left": "right"])
  }

  func testARequiredQuestionAtLessonStartReturnsTheLearnerToSetup() async throws {
    let api = LessonPlayerAPI(
      clients: .test(
        JSONTransport(
          body: #"{"error":{"code":"SETUP_REQUIRED","message":"Answer the question first"}}"#,
          status: .conflict)))

    let result = try await api.startLesson(id: "lesson", studySessionId: nil, token: "token")
    guard case .setupRequired = result else { return XCTFail("Expected setup, got \(result)") }
  }

  /// Answer help's monthly cap gives the day an explanation comes back, as every monthly cap does.
  func testAnExplanationRefusedForTheMonthSaysWhenItComesBack() async throws {
    // The API reads a refusal as received now, so its day sits where the real clock never gets.
    let api = LessonPlayerAPI(
      clients: .test(
        JSONTransport(
          body: #"""
            {"error": {"code": "USAGE_LIMIT_REACHED", "message": "Limit reached",
             "details": {"limit": {"period": "rolling30Days", "tier": "free",
             "resource": "explanation", "availableAt": "2099-12-20T12:00:00.000Z"}}}}
            """#,
          status: .init(code: 402))))

    let outcome = try await api.explainAnswer(stepId: "step", answer: "answer", token: "token")

    guard case .refused(let refusal) = outcome else {
      return XCTFail("Expected a refusal, got \(outcome)")
    }

    let availableAt = Date(timeIntervalSince1970: 4_101_451_200)
    XCTAssertEqual(refusal.limit, .usedUp(tier: .free, availableAt: availableAt))
    XCTAssertEqual(
      refusal.limit?.words(.explanations, now: availableAt.addingTimeInterval(-30 * 86_400)).said,
      "You’ve used your explanations. More on December 20.")
  }

  /// A lesson to try might be under the learner's finger as lesson 1 gets written.
  func testALessonOneWrittenWhileLessonsToTryShowWaitsForStart() async {
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    let outline = LessonOutline(id: "lesson", title: "Swarms", description: "")
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      .notGenerated(outline)
    }
    let store = player(cache: cache, content: content, transport: FirstLessonWritingTransport())
    visit(of: store).holdsWritten = true

    await store.load()

    XCTAssertEqual(store.screen, .notWritten(outline))
    XCTAssertEqual(visit(of: store).writing, .written)
  }

  func testAVisitorsStartWritesTheLessonOnceTheirGuestSessionOpensIt() async {
    let session = SessionStore.restored(
      api: SwitchingAccountAPI(), googleAuthentication: GoogleAuthenticationClient())
    let cache = AppCache(session: session)
    let outline = LessonOutline(id: "lesson", title: "Swarms", description: "")
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      .notGenerated(outline)
    }
    let limit = #"{"error":{"code":"USAGE_LIMIT_REACHED","message":""}}"#
    let store = player(
      cache: cache, content: content,
      transport: JSONTransport(body: limit, status: .init(code: 402)))
    let learner = visit(of: store)
    await store.load()
    XCTAssertEqual(store.screen, .notWritten(outline))
    XCTAssertEqual(learner.writing, .notStarted)

    await store.follow(learner.writeLesson())
    // As the screen does when the session changes.
    await store.load()

    XCTAssertEqual(store.screen, .notWritten(outline))
    guard case .refused = learner.writing else {
      return XCTFail("The start never reached the server: \(learner.writing)")
    }
  }

  func testOpeningALessonItsChecksSetAsideSaysWhyInsteadOfOfferingToTryAgain() async {
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    let outline = LessonOutline(id: "lesson", title: "Swarms", description: "")
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      .notGenerated(outline)
    }
    let store = player(cache: cache, content: content, transport: SetAsideLessonTransport())

    await store.load()

    XCTAssertEqual(store.screen, .notWritten(outline))
    XCTAssertEqual(visit(of: store).writing, .setAside)
  }

  /// The first screen's miss reached the server but its reply didn't; the second screen's miss and
  /// its retry never did.
  func testKeptAnswersGoOutBeforeTheRunAndPlaceTheLearnerWithIt() async throws {
    let defaults = ownDefaults()
    let kept = HeldLessonAnswers(
      learnerId: CurrentAccount.planTestAccount.user.id, lessonId: "lesson", defaults: defaults)
    let someoneElses = HeldLessonAnswers(
      learnerId: "someone-else", lessonId: "lesson", defaults: defaults)
    let lostReply = heldAnswer("one", attemptId: "lost-reply", isCorrect: false)
    let miss = heldAnswer("two", attemptId: "miss", isCorrect: false)
    let retry = heldAnswer("two", attemptId: "retry", isCorrect: true)
    let theirs = heldAnswer("three", attemptId: "theirs", isCorrect: true)
    let guest = HeldLessonAnswers(learnerId: "guest", lessonId: "lesson", defaults: defaults)
    guest.keep(lostReply)
    [miss, retry].forEach(kept.keep)
    someoneElses.keep(theirs)

    let transport = HeldAnswersTransport(
      runAnswers: #"""
        [{"stepId": "one", "isCorrect": false, "answeredAt": "2026-11-07T10:00:00.000Z",
          "answer": {"kind": "check", "optionId": "wrong"},
          "result": {"answerText": "Lyon", "checked": true, "correctAnswer": "Paris",
            "corrections": [], "expected": null, "feedback": "That's Lyon.", "isCorrect": false,
            "keyPoints": null, "savedMistake": false, "score": null,
            "spelling": null}}]
        """#
    )
    await transport.failChecks(on: ["two"])
    let store = try checksPlayer(
      defaults: defaults, transport: transport, guestRuns: ["run": "guest"])

    await store.load()

    XCTAssertTrue(guest.read().isEmpty)
    let requests = await transport.requests
    let start = try XCTUnwrap(requests.firstIndex(of: "start"))
    XCTAssertEqual(
      Set(requests[..<start]), ["check lost-reply", "check miss"],
      "the run starts once they went, whatever happened")
    XCTAssertTrue(
      requests[(start + 1)...].allSatisfy { $0 == "check miss" },
      "once the run starts, only the held miss goes again")
    XCTAssertEqual(store.held, [miss, retry], "a screen stops at its first failure")
    XCTAssertEqual(kept.read(), [miss, retry])
    XCTAssertEqual(someoneElses.read(), [theirs])
    XCTAssertTrue(store.hasUnsavedAnswers)

    let state = try XCTUnwrap(store.state)
    XCTAssertEqual(state.currentStep?.id, "three", "the held miss and retry answered the second")
    XCTAssertEqual(state.queue.last, "one", "the run has the first miss once, so it comes back")
  }

  func testALinkOpensOnAnAnswerOnlyThisDeviceHas() async throws {
    let defaults = ownDefaults()
    let transport = HeldAnswersTransport(runAnswers: "[]")
    let first = try checksPlayer(defaults: defaults, transport: transport)
    await first.load()
    await transport.failChecks(on: ["one"])
    first.select(.check(optionId: "right"))
    await first.check()
    XCTAssertEqual(first.held.count, 1)

    let opened = try checksPlayer(defaults: defaults, transport: transport, activated: false)
    await opened.load()

    XCTAssertEqual(opened.state?.results["one"]?.isCorrect, true)
    XCTAssertNotEqual(opened.state?.currentStep?.id, "one")
  }

  /// A guest answers and writes while the start is on its way, it fails, they leave and sign up.
  func testAnswersGivenBeforeAStartThatFailedComeBackAndGoToTheNextRun() async throws {
    let defaults = ownDefaults()
    let transport = HeldAnswersTransport(runAnswers: "[]")
    await transport.failNextStart()
    let left = try checksPlayer(
      steps: ["one", "read", "two"], explanations: ["read"], typed: ["two"], defaults: defaults,
      transport: transport, activated: false, account: .guestTestAccount)
    await left.load()
    left.select(.check(optionId: "right"))
    await left.check()
    left.continueLesson()
    left.continueLesson()
    left.select(.typedAnswer(text: "It grew there"))
    await left.check()
    await waitUntil { left.hasUnsavedAnswers }
    left.leave()

    let opened = try checksPlayer(
      steps: ["one", "read", "two"], explanations: ["read"], typed: ["two"], defaults: defaults,
      transport: transport, activated: false,
      guestIds: [CurrentAccount.guestTestAccount.user.id])
    await opened.load()

    XCTAssertEqual(opened.state?.results["one"]?.isCorrect, true)
    XCTAssertEqual(opened.state?.currentStep?.id, "two")
    XCTAssertEqual(opened.state?.answers["two"], .typedAnswer(text: "It grew there"))

    opened.act()
    _ = try await waitForTestCondition("The kept answer never reached the run") {
      await transport.requests.count >= 3
    }

    let requests = await transport.requests
    XCTAssertEqual(requests.prefix(2), ["start", "start"])
    XCTAssertTrue(requests[2].hasPrefix("check "))
    XCTAssertEqual(opened.state?.currentStep?.id, "two")
    XCTAssertEqual(opened.state?.answers["two"], .typedAnswer(text: "It grew there"))
  }

  /// A guest's answer goes on as their account's once it signs up, and is held once.
  func testAGuestsAnswerWithoutARunMovesToTheAccountTheyBecame() async throws {
    let defaults = ownDefaults()
    let guest = HeldLessonAnswers(learnerId: "guest", lessonId: "lesson", defaults: defaults)
    var early = heldAnswer("one", attemptId: "early", isCorrect: false)
    early.runId = nil
    guest.keep(early)
    let account = HeldLessonAnswers(
      learnerId: "account", lessonId: "lesson", defaults: defaults, guestIds: ["guest"])
    XCTAssertEqual(account.read(), [early])

    early.runId = "run"
    account.keep(early)

    XCTAssertEqual(account.read(), [early])
    XCTAssertEqual(guest.read(), [])
  }

  func testALinkCountsAMissTheServerAlreadyHasOnce() async throws {
    let defaults = ownDefaults()
    let transport = HeldAnswersTransport(runAnswers: "[]")
    let first = try checksPlayer(defaults: defaults, transport: transport)
    await first.load()
    await transport.failChecks(on: ["one"])
    first.select(.check(optionId: "wrong"))
    await first.check()
    let saved = try XCTUnwrap(first.held.first).runAnswer

    let opened = try checksPlayer(
      defaults: defaults, transport: transport, resume: [saved], activated: false)
    await opened.load()

    XCTAssertEqual(opened.state?.queue.last, "one", "one miss, so it comes back")
  }

  /// The retry waits behind the miss to be sent, but not to be kept.
  func testAMissAndItsRetryAreBothKeptOnTheDeviceWhileSavesFail() async throws {
    let defaults = ownDefaults()
    let kept = HeldLessonAnswers(
      learnerId: CurrentAccount.planTestAccount.user.id, lessonId: "lesson", defaults: defaults)
    let transport = HeldAnswersTransport(runAnswers: "[]")
    let store = try checksPlayer(steps: ["one"], defaults: defaults, transport: transport)
    await store.load()
    await transport.failChecks(on: ["one"])

    store.select(.check(optionId: "wrong"))
    await store.check()
    store.continueLesson()
    store.select(.check(optionId: "right"))
    await store.check()

    XCTAssertEqual(kept.read().map(\.grade.isCorrect), [false, true])
    XCTAssertEqual(kept.read(), store.held)
  }

  func testAnAnswerThatFailedToSaveIsKeptUntilFinishingSendsIt() async throws {
    let defaults = ownDefaults()
    let kept = HeldLessonAnswers(
      learnerId: CurrentAccount.planTestAccount.user.id, lessonId: "lesson", defaults: defaults)
    let transport = HeldAnswersTransport(runAnswers: "[]")
    let store = try checksPlayer(steps: ["one"], defaults: defaults, transport: transport)
    await store.load()
    await transport.failChecks(on: ["one"])

    store.select(.check(optionId: "right"))
    await store.check()
    store.continueLesson()

    await waitUntil { store.state?.completion?.status != .saving }

    XCTAssertEqual(store.state?.completion?.status, .failed)
    XCTAssertEqual(kept.read(), store.held)
    XCTAssertEqual(store.held.count, 1)
    XCTAssertTrue(store.hasUnsavedAnswers)

    let attemptId = try XCTUnwrap(store.held.first?.attemptId)
    await transport.failChecks(on: [])
    await store.finish()

    let requests = await transport.requests
    XCTAssertEqual(requests.suffix(2), ["check \(attemptId)", "complete"])
    XCTAssertEqual(store.state?.completion?.status, .saved)
    XCTAssertEqual(store.held, [])
    XCTAssertEqual(kept.read(), [])
    XCTAssertFalse(store.hasUnsavedAnswers)
  }

  /// A screen this build can't play, such as an activity drawn by a canvas added after it or a step
  /// kind it doesn't know (answered on the web, in an answer this build can't read either), opens as
  /// one the learner passes, and the finish names it so the server completes the lesson without it.
  func testScreensThisBuildCantPlayArePassedAndNamedWhenTheLessonFinishes() async throws {
    let transport = HeldAnswersTransport(
      runAnswers: #"""
        [{"stepId":"future","isCorrect":true,"answeredAt":"2026-11-07T08:00:00.000Z",
          "answer":{"kind":"futureKind","picked":[1,2]},
          "result":{"answerText":null,"checked":true,"correctAnswer":null,"corrections":[],
           "expected":null,"feedback":null,"isCorrect":true,"keyPoints":null,
           "savedMistake":false,"score":null,"spelling":null}}]
        """#)
    let lesson = try checkLesson(
      ["one", "canvas", "future"], code: ["canvas"], codeTemplate: "futureCanvas",
      unknown: ["future"])
    let store = openingPlayer(lesson, transport: transport)
    await store.load()

    XCTAssertEqual(store.screen, .playing)
    store.select(.check(optionId: "right"))
    await store.check()
    store.continueLesson()

    for id in ["canvas", "future"] {
      XCTAssertEqual(store.state?.currentStep?.id, id)
      XCTAssertEqual(store.state?.currentStep?.kind, .unsupported)
      store.continueLesson()
    }

    await waitUntil { store.state?.completion?.status == .saved }
    let unplayable = await transport.unplayableSent
    XCTAssertEqual(unplayable, [["canvas", "future"]])
  }

  /// A value added to a kind of screen this build knows, such as a new hook variant, makes only
  /// that screen one the learner passes; it keeps its place and the rest of the lesson opens.
  func testANewValueInsideAKnownScreenLeavesOnlyThatScreenUnplayable() async throws {
    let api = LessonPlayerAPI(
      clients: .test(
        JSONTransport(
          body: #"""
            {"status": "ready", "tutorSuggestions": [], "lesson": {
              "id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a5b", "title": "Adding numbers",
              "description": "", "language": "en", "canDo": null,
              "chapter": null, "level": "beginner", "skills": [], "summary": null,
              "targetLanguage": null, "readingScript": null, "scriptChoices": [], "steps": [
                {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a51", "position": 0,
                 "skillId": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a59", "kind": "hook",
                 "content": {"variant": "poll", "text": "Which do you use most?"}},
                {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a52", "position": 1,
                 "kind": "explanation", "content": {"title": null, "text": "Sums add up."}}]}}
            """#)))

    guard case .ready(let lesson) = try await api.getLesson(id: "lesson", token: "token") else {
      return XCTFail("Expected a ready lesson")
    }

    XCTAssertEqual(lesson.steps.map(\.kind), [.unsupported, .explanation])
    XCTAssertEqual(lesson.steps.map(\.position), [0, 1])
    XCTAssertEqual(lesson.steps.first?.id, "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a51")
    XCTAssertEqual(lesson.steps.first?.skillId, "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a59")
  }

  /// A lesson that settles part of the learner's narrow goal offers its tutor's "Why am I studying
  /// this?"; any other lesson doesn't.
  func testALessonTheGoalNeedsOffersItsTutorsWhy() async throws {
    for (goalConnection, asksWhy) in [
      (#""It settles part of your question.""#, true), ("null", false),
    ] {
      let api = LessonPlayerAPI(
        clients: .test(
          JSONTransport(
            body: #"""
              {"status": "ready", "goalConnection": \#(goalConnection), "tutorSuggestions": [],
               "lesson": {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a5b", "title": "Ferritin",
                 "description": "", "language": "en", "canDo": null,
                 "chapter": null, "level": "beginner", "skills": [], "summary": null,
                 "targetLanguage": null, "readingScript": null, "scriptChoices": [],
                 "steps": []}}
              """#)))

      guard case .ready(let lesson) = try await api.getLesson(id: "lesson", token: "token") else {
        return XCTFail("Expected a ready lesson")
      }

      XCTAssertEqual(lesson.tutorAsksWhy, asksWhy)
    }
  }

  func testAFinishThatFailedTriesAgainWhenTheLearnerComesBack() async throws {
    let transport = HeldAnswersTransport(runAnswers: "[]")
    let store = try checksPlayer(
      steps: ["one"], transport: transport)
    await store.load()
    await transport.failChecks(on: ["one"])

    store.select(.check(optionId: "right"))
    await store.check()
    store.continueLesson()

    await waitUntil { store.state?.completion?.status != .saving }

    XCTAssertEqual(store.state?.completion?.status, .failed)

    await transport.failChecks(on: [])
    await store.retryFailedFinish()

    XCTAssertEqual(store.state?.completion?.status, .saved)
    let requests = await transport.requests
    XCTAssertEqual(requests.last, "complete")
  }

  /// The second answer is held while the first one's save is still on its way.
  func testFinishingWaitsForEveryHeldAnswer() async throws {
    let transport = HeldAnswersTransport(runAnswers: "[]")
    let store = try checksPlayer(
      steps: ["one", "two"], transport: transport)
    await store.load()
    await transport.holdChecks()

    store.select(.check(optionId: "right"))
    await store.check()
    store.continueLesson()
    store.select(.check(optionId: "right"))
    await store.check()
    store.continueLesson()

    let first = try XCTUnwrap(store.held.first?.attemptId)
    let second = try XCTUnwrap(store.held.last?.attemptId)
    await transport.release(first)

    await waitUntil { store.held.count <= 1 }

    await transport.release(second)

    await waitUntil { store.state?.completion?.status != .saving }

    let requests = await transport.requests
    XCTAssertEqual(requests.suffix(2), ["answered \(second)", "complete"])
    XCTAssertEqual(store.state?.completion?.status, .saved)
  }

  /// Two windows play the same lesson: the other one's miss couldn't be saved, and this one
  /// finishes.
  func testFinishingSendsAnotherWindowsHeldAnswersInTheOrderTheyWereGiven() async throws {
    let defaults = ownDefaults()
    let kept = HeldLessonAnswers(
      learnerId: CurrentAccount.planTestAccount.user.id, lessonId: "lesson", defaults: defaults)
    let transport = HeldAnswersTransport(runAnswers: "[]")
    let other = try checksPlayer(steps: ["one"], defaults: defaults, transport: transport)
    let store = try checksPlayer(steps: ["one"], defaults: defaults, transport: transport)
    await other.load()
    await store.load()
    await transport.failChecks(on: ["one"])

    other.select(.check(optionId: "wrong"))
    await other.check()
    let miss = try XCTUnwrap(other.held.first?.attemptId)
    await waitUntil { other.hasUnsavedAnswers }
    store.select(.check(optionId: "right"))
    await store.check()
    let right = try XCTUnwrap(store.held.first?.attemptId)
    store.continueLesson()
    await waitUntil { store.state?.completion?.status == .failed }

    await transport.failChecks(on: [])
    await store.finish()

    let requests = await transport.requests
    XCTAssertEqual(requests.suffix(3), ["check \(miss)", "check \(right)", "complete"])
    XCTAssertEqual(store.state?.completion?.status, .saved)
    XCTAssertEqual(kept.read(), [])
  }

  /// The server saves a spoken answer as it grades it.
  func testASpokenAnswerSendsTheHeldAnswersAgain() async throws {
    let defaults = ownDefaults()
    let kept = HeldLessonAnswers(
      learnerId: CurrentAccount.planTestAccount.user.id, lessonId: "lesson", defaults: defaults)
    kept.keep(heldAnswer("one", attemptId: "held", isCorrect: true))
    let transport = HeldAnswersTransport(runAnswers: "[]")
    await transport.failChecks(on: ["one"])
    let store = try checksPlayer(
      steps: ["one", "spoken"], spoken: ["spoken"], defaults: defaults, transport: transport)
    await store.load()
    XCTAssertEqual(store.state?.currentStep?.id, "spoken")
    _ = try await waitForTestCondition("The held answer didn't go again once the run started") {
      await transport.requests.filter { $0 == "check held" }.count == 2
    }
    await transport.failChecks(on: [])

    store.resolveSpoken(
      SpokenAnswerVerdict(
        isCorrect: true, score: 1, transcript: "Bonjour", feedback: nil,
        heard: SpokenHeard(words: [], wordsToPractice: [])),
      stepId: "spoken")
    await waitUntil { store.held.isEmpty }

    let requests = await transport.requests
    XCTAssertEqual(requests.last, "check held")
  }

  func testAnAnswerSavedWhileAHeldAnswerIsSendingSendsItAgainWhenThatSendFails() async throws {
    let defaults = ownDefaults()
    let kept = HeldLessonAnswers(
      learnerId: CurrentAccount.planTestAccount.user.id, lessonId: "lesson", defaults: defaults)
    kept.keep(heldAnswer("one", attemptId: "held", isCorrect: true))
    let transport = HeldAnswersTransport(runAnswers: "[]")
    await transport.failChecks(numbered: [1, 2])
    await transport.holdCheck(2)
    let store = try checksPlayer(
      steps: ["one", "spoken"], spoken: ["spoken"], defaults: defaults, transport: transport)
    await store.load()
    _ = try await waitForTestCondition("The held answer wasn't sent again") {
      await transport.isHoldingCheck
    }

    store.resolveSpoken(
      SpokenAnswerVerdict(
        isCorrect: true, score: 1, transcript: "Bonjour", feedback: nil,
        heard: SpokenHeard(words: [], wordsToPractice: [])),
      stepId: "spoken")
    await transport.releaseHeldCheck()
    await waitUntil { store.held.isEmpty }

    let requests = await transport.requests
    XCTAssertEqual(requests.filter { $0 == "check held" }.count, 3)
  }

  /// Opened from Today with the learner's tap: the start goes out as the lesson opens.
  private func openingPlayer(_ lesson: PlayableLesson, transport: any ClientTransport)
    -> LessonPlayerStore
  {
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in .ready(lesson) }
    return player(
      cache: cache, content: content, transport: transport,
      activated: true)
  }

  /// Right answers from an earlier sitting.
  private func runAnswers(_ stepIds: [String]) -> String {
    "["
      + stepIds.map {
        #"""
        {"stepId":"\#($0)","isCorrect":true,"answeredAt":"2026-11-07T08:00:00.000Z","answer":null,
         "result":{"answerText":null,"checked":true,"correctAnswer":null,"corrections":[],
         "expected":null,"feedback":null,"isCorrect":true,"keyPoints":null,
         "savedMistake":false,"score":null,"spelling":null}}
        """#
      }.joined(separator: ",") + "]"
  }

  private func startRequested(_ transport: OpeningStartTransport, count: Int = 1) async {
    let deadline = Date.now.addingTimeInterval(5)
    while await transport.count < count, Date.now < deadline { await Task.yield() }
  }

  private func clocksSent(_ count: Int, _ transport: OpeningStartTransport) async {
    let deadline = Date.now.addingTimeInterval(5)
    while await transport.clocks.count < count, Date.now < deadline { await Task.yield() }
  }

  private func waitUntil(
    file: StaticString = #filePath, line: UInt = #line, _ condition: () -> Bool
  ) async {
    _ = try? await waitForTestCondition("The state did not arrive", file: file, line: line) {
      condition()
    }
  }

  private func heldAnswer(_ stepId: String, attemptId: String, isCorrect: Bool) -> HeldAnswer {
    HeldAnswer(
      stepId: stepId, answer: .check(optionId: isCorrect ? "right" : "wrong"),
      attemptId: attemptId, runId: "run", durationMs: 1000, usedHelp: false,
      grade: LocalGrade(
        isCorrect: isCorrect, answerText: nil, correctAnswer: nil, feedback: nil),
      answeredAt: Date(timeIntervalSince1970: 1_800_000_000))
  }

  private func checksPlayer(
    steps: [String] = ["one", "two", "three"], spoken: Set<String> = [],
    explanations: Set<String> = [], typed: Set<String> = [], defaults: UserDefaults? = nil,
    transport: HeldAnswersTransport, guestRuns: [String: String] = [:],
    resume: [LessonRunAnswer] = [], activated: Bool = true,
    account: CurrentAccount = .planTestAccount, guestIds: [String] = []
  ) throws -> LessonPlayerStore {
    let cache = AppCache(session: SessionStore.preview(account: account))
    var loaded = try checkLesson(
      steps, spoken: spoken, explanations: explanations, typed: typed)
    loaded.guestRuns = guestRuns
    loaded.guestIds = guestIds
    loaded.resume = resume
    let lesson = loaded
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in .ready(lesson) }
    return player(
      cache: cache, content: content, transport: transport, defaults: defaults,
      activated: activated)
  }

  /// The day's choices live in a throwaway store, so the test never changes the device's.
  private func spokenPlayer(cantTalk: Bool = false, canRecord: Bool = true) throws -> (
    LessonPlayerStore, LessonTodayChoices
  ) {
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    let lesson = try checkLesson(["speak", "check"], spoken: ["speak"])
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in .ready(lesson) }
    nonisolated(unsafe) let defaults = ownDefaults()
    let choices = LessonTodayChoices(
      today: { "today" }, read: { defaults.string(forKey: $0.rawValue) },
      write: { defaults.set($1, forKey: $0.rawValue) })
    choices.setChosenToday(.cantTalk, cantTalk)
    let store = player(
      cache: cache, content: content, transport: OfflineTransport(), choices: choices,
      canRecord: canRecord)
    return (store, choices)
  }

  /// "I can't listen now" is kept in memory, so the test never changes the device's choice.
  private func dictationPlayer(cantListen: Bool) throws -> LessonPlayerStore {
    let cache = AppCache(session: SessionStore.preview(account: .planTestAccount))
    let lesson = try dictationLesson()
    let content: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in .ready(lesson) }
    return player(
      cache: cache, content: content, transport: OfflineTransport(),
      choices: LessonTodayChoices(
        today: { "today" }, read: { $0 == .cantListen && cantListen ? "today" : nil },
        write: { _, _ in }))
  }

  private func visit(of store: LessonPlayerStore) -> LearnerLessonVisit {
    store.services as! LearnerLessonVisit
  }

  private func player(
    cache: AppCache, content: Resource<LessonLoad>,
    transport: any ClientTransport = UnexpectedLessonTransport(),
    defaults: UserDefaults? = nil, activated: Bool = true, firstAnswer: String? = nil,
    choices: LessonTodayChoices = LessonTodayChoices(
      today: { "today" }, read: { _ in nil }, write: { _, _ in }),
    canRecord: Bool = true,
    saveReadingScript: @escaping @MainActor (ReadingScript, String) async -> Bool = { _, _ in false
    },
    opensStop: (@MainActor () async -> MutationResult<StudyDestination>)? = nil,
    opensElsewhere: @escaping @MainActor (StudyDestination) -> Void = { _ in }
  ) -> LessonPlayerStore {
    let preferences: Resource<LearningPreferences> = cache.resource(audience: .signedIn) { _ in nil
    }
    return LessonPlayerStore(
      lessonId: "lesson",
      services: LearnerLessonVisit(
        lessonID: "lesson", studySessionID: nil, fromCatalog: firstAnswer != nil,
        dependencies: LessonPlayerDependencies(
          api: LessonPlayerAPI(clients: .test(transport)),
          cache: cache, preferences: preferences, saveSounds: { _ in false },
          saveReadingScript: saveReadingScript, blockFinished: { _, _ in },
          runStarting: { _ in { _ in } }, startStop: { _ in .obsolete }),
        opensStop: opensStop, opensElsewhere: opensElsewhere),
      lessonResource: content, firstAnswer: firstAnswer, activated: activated, choices: choices,
      canRecord: canRecord, defaults: defaults ?? ownDefaults())
  }
}

extension CurrentAccount {
  fileprivate static let guestTestAccount = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
    user: AccountUser(
      email: "guest@zoonk.test", id: "guest", image: nil, name: "Guest", username: nil))
}

private func checkLesson(
  _ ids: [String], spoken: Set<String> = [], explanations: Set<String> = [], code: Set<String> = [],
  typed: Set<String> = [], codeTemplate: String = "codeRunner", unknown: Set<String> = []
) throws -> PlayableLesson {
  let check = """
    "kind": "check", "content": {"question": "Capital of France?", "basis": null, "options": [
      {"id": "right", "isCorrect": true, "reason": "It is.", "text": "Paris"},
      {"id": "wrong", "isCorrect": false, "reason": "That's Lyon.", "text": "Lyon"}]}
    """
  let speak = """
    "kind": "spokenAnswer", "content": {"language": "fr", "prompt": "Say hello.",
      "targetText": "Bonjour", "romanization": null, "translation": null}
    """
  let explanation = """
    "kind": "explanation", "content": {"title": null, "text": "Paris is the capital."}
    """
  let codeStep = #"""
    "kind":"activity","content":{"template":"\#(codeTemplate)","prompt":"Fix it","check":{"kind":"interaction","explanation":"Why"},"fields":{"editableLines":[1],"expectedOutput":"1","language":"python","mistakes":[],"solution":"print(1)","starterCode":"print(0)"}}
    """#
  let unknownStep = """
    "kind": "futureKind", "content": {"prompt": "Something this build has never seen"}
    """
  let typedAnswer = """
    "kind": "typedAnswer", "content": {"question": "Why Paris?", "sampleAnswer": "It grew there.",
      "keyPoints": [], "acceptedAnswers": null}
    """
  let steps = try ids.enumerated().map { index, id in
    try JSONDecoder().decode(
      LessonStep.self,
      from: Data(
        """
        {"id": "\(id)", "position": \(index), "pictureWaitStartedAt": 0,
         \(typed.contains(id) ? typedAnswer : unknown.contains(id) ? unknownStep : code.contains(id) ? codeStep : spoken.contains(id) ? speak : explanations.contains(id) ? explanation : check)}
        """.utf8))
  }

  return PlayableLesson(
    id: "lesson", title: "A lesson", language: "en", targetLanguage: nil, chapterTitle: nil,
    steps: steps, summary: nil, tutorSuggestions: [])
}

/// A sentence to hear in the learner's own language, so its translation is the sentence itself,
/// then a check.
private func dictationLesson() throws -> PlayableLesson {
  let dictation = try JSONDecoder().decode(
    LessonStep.self,
    from: Data(
      """
      {"id": "dictation", "position": 0, "skillId": null, "kind": "listening", "wordHints": null,
       "exercise": {"id": "dictation", "position": 0, "kind": "listening", "content": {},
         "sentence": {"id": "s", "sentence": "How much is the rent?",
           "translation": "How much is the rent?", "explanation": null,
           "audioUrl": "https://example.com/rent.mp3", "romanization": null, "distractors": [],
           "translationDistractors": [], "ordersPending": false, "otherSentenceOrders": [],
           "otherTranslationOrders": [], "readsItself": true},
         "word": null, "wordBankOptions": [], "sentenceWordOptions": [], "readingPromptWords": [],
         "fillBlankOptions": [], "translationOptions": [], "vocabularyOptions": [],
         "matchColumnsRightItems": []}}
      """.utf8))

  return PlayableLesson(
    id: "lesson", title: "A lesson", language: "en", targetLanguage: "en", chapterTitle: nil,
    steps: [dictation] + (try checkLesson(["check"])).steps, summary: nil, tutorSuggestions: [])
}

/// The picture's wait started long ago, so following it reads once instead of polling.
private func pictureLesson(isDrawn: Bool) throws -> PlayableLesson {
  let image =
    isDrawn
    ? #"{"id": "img", "url": "https://example.com/a.png", "alt": "A", "width": 4, "height": 3}"#
    : "null"
  let step = try JSONDecoder().decode(
    LessonStep.self,
    from: Data(
      """
      {"id": "check", "position": 0, "skillId": null, "citation": null, "image": \(image),
       "imagePending": \(!isDrawn), "pictureWaitStartedAt": 0, "kind": "check",
       "content": {"question": "Capital of France?", "basis": null, "options": [
         {"id": "right", "isCorrect": true, "reason": "It is.", "text": "Paris"},
         {"id": "wrong", "isCorrect": false, "reason": "That's Lyon.", "text": "Lyon"}]}}
      """.utf8))

  return PlayableLesson(
    id: "lesson", title: "A lesson", language: "en", targetLanguage: nil, chapterTitle: nil,
    steps: [step], summary: nil, tutorSuggestions: [])
}

/// A screen to press and watch, then the endings, from a lesson main's own tests read.
private func drawnLesson() throws -> PlayableLesson {
  struct Sent: Decodable {
    let drawing: LessonDrawing
    let steps: [LessonStep]
  }

  let file = testSourceURL().deletingLastPathComponent().appending(
    path: "../../../packages/core/fixtures/drawn-lessons/marchas-da-bicicleta.json")
  let sent = try JSONDecoder().decode(Sent.self, from: Data(contentsOf: file))
  let watch = try XCTUnwrap(
    sent.steps.first { if case .watch = $0.drawnExplanation { true } else { false } })
  let board = try XCTUnwrap(sent.steps.last)

  return PlayableLesson(
    id: "lesson", title: "Gears", language: "pt", targetLanguage: nil, chapterTitle: nil,
    steps: [watch, board], drawing: sent.drawing, summary: nil, tutorSuggestions: [])
}

private func markedLesson() throws -> PlayableLesson {
  let steps = try ["first", "second"].enumerated().map { index, id in
    try JSONDecoder().decode(
      LessonStep.self,
      from: Data(
        """
        {"id": "\(id)", "position": \(index), "pictureWaitStartedAt": 0, "kind": "explanation",
         "content": {"title": null, "text": "Cells make up living things."},
         "marks": {"ideaIndex": \(index)}}
        """.utf8))
  }

  return PlayableLesson(
    id: "lesson", title: "A lesson", language: "en", targetLanguage: nil, chapterTitle: nil,
    steps: steps, summary: nil,
    tutorSuggestions: [.init(id: .simpler, label: "Explain it more simply")])
}

/// The goal's first lesson is being written, then is written; any other request, such as starting
/// the lesson, fails the test.
private actor FirstLessonWritingTransport: ClientTransport {
  private var readinessReads = 0

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    switch operationID {
    case "getLibraryLessonReadiness":
      readinessReads += 1
      let status = readinessReads == 1 ? "generating" : "ready"
      return jsonResponse(
        #"{"alternative": null, "generationId": "run-1", "setAside": false, "status": "\#(status)"}"#
      )
    case "streamGenerationEvents":
      return (
        HTTPResponse(status: .ok, headerFields: [.contentType: "text/event-stream"]),
        HTTPBody(#"data: {"status":"completed","step":"lessonReady"}"# + "\n\n")
      )
    default:
      XCTFail("Unexpected player request: \(operationID)")
      throw APIError.network
    }
  }
}

/// Readiness says the lesson's checks set it aside; any other request fails the test.
private actor SetAsideLessonTransport: ClientTransport {
  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard operationID == "getLibraryLessonReadiness" else {
      XCTFail("Unexpected player request: \(operationID)")
      throw APIError.network
    }

    return jsonResponse(
      #"{"alternative": null, "generationId": null, "setAside": true, "status": "failed"}"#)
  }
}

/// Starts a run with `runAnswers` and records each request in order; a check on a step in
/// `failingSteps` finds the network down.
private actor HeldAnswersTransport: ClientTransport {
  private let runAnswers: String
  private var failingSteps: Set<String> = []
  private var holdsChecks = false
  private var gates: [String: TestContinuation<Void>] = [:]
  private var released: Set<String> = []
  private var checks = 0
  private var failingChecks: Set<Int> = []
  private var heldCheck: Int?
  private var heldCheckGate: TestContinuation<Void>?
  private var failsNextStart = false
  private(set) var requests: [String] = []
  private(set) var isHoldingCheck = false
  /// Each finish's `unplayableStepIds`.
  private(set) var unplayableSent: [[String]] = []

  init(runAnswers: String) {
    self.runAnswers = runAnswers
  }

  func failNextStart() {
    failsNextStart = true
  }

  func failChecks(on stepIds: Set<String>) {
    failingSteps = stepIds
  }

  /// Each check then waits for `release(_:)` before the server answers it.
  func holdChecks() {
    holdsChecks = true
  }

  /// The checks with these numbers, counted from 1 in the order they arrive, fail.
  func failChecks(numbered numbers: Set<Int>) {
    failingChecks = numbers
  }

  /// The check with this number waits for `releaseHeldCheck()` before the server answers it.
  func holdCheck(_ number: Int) {
    heldCheck = number
  }

  func releaseHeldCheck() {
    heldCheck = nil
    isHoldingCheck = false
    heldCheckGate?.resume()
    heldCheckGate = nil
  }

  func release(_ attemptId: String) {
    released.insert(attemptId)
    gates.removeValue(forKey: attemptId)?.resume()
  }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    switch operationID {
    case "updateLibraryLessonPlace":
      return jsonResponse(#"{"status":"updated"}"#)
    case "createLibraryLessonStart":
      requests.append("start")
      if failsNextStart {
        failsNextStart = false
        throw URLError(.networkConnectionLost)
      }
      return jsonResponse(
        #"{"answers": \#(runAnswers), "hyperdrive": {"knownStepIds": [], "streak": 0}, "optionalStepIds": [], "replay": false, "saved": false, "sessionId":null, "runId": "run", "startedAt": "2026-11-07T09:00:00.000Z"}"#,
        status: .created)
    case "createStepCheck":
      checks += 1
      let number = checks

      if number == heldCheck {
        isHoldingCheck = true
        await withTestVoidContinuation { heldCheckGate = $0 }
      }

      let input = try JSONDecoder().decode(
        CheckInput.self, from: try await Data(collecting: try XCTUnwrap(body), upTo: 1 << 20))
      let stepId = try XCTUnwrap(request.path?.split(separator: "/").dropLast().last)
      requests.append("check \(input.attemptId)")

      if holdsChecks {
        if !released.contains(input.attemptId) {
          await withTestVoidContinuation { gates[input.attemptId] = $0 }
        }

        requests.append("answered \(input.attemptId)")
      }

      if failingSteps.contains(String(stepId)) || failingChecks.contains(number) {
        throw APIError.network
      }

      return jsonResponse(
        #"{"checked": true, "correctAnswer": null, "corrections": [], "expected": null, "feedback": null, "isCorrect": \#(input.answer.optionId == "right"), "keyPoints": null, "savedMistake": false, "score": null, "spelling": null}"#
      )
    case "createLibraryLessonCompletion":
      requests.append("complete")
      let input = try JSONDecoder().decode(
        CompletionInput.self,
        from: try await Data(collecting: try XCTUnwrap(body), upTo: 1 << 20))
      unplayableSent.append(input.unplayableStepIds ?? [])
      return jsonResponse(sessionLessonCompletion)
    default:
      XCTFail("Unexpected player request: \(operationID)")
      throw APIError.network
    }
  }

  private struct CheckInput: Decodable {
    struct Answer: Decodable {
      let optionId: String
    }

    let answer: Answer
    let attemptId: String
  }

  private struct CompletionInput: Decodable {
    let unplayableStepIds: [String]?
  }
}

private struct UnexpectedLessonTransport: ClientTransport {
  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    XCTFail("Unexpected player request: \(operationID)")
    throw APIError.network
  }
}

private struct JSONTransport: ClientTransport {
  let body: String
  var status: HTTPResponse.Status = .ok

  func send(
    _ request: HTTPRequest, body _: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    return jsonResponse(body, status: status)
  }
}

private let sessionLessonCompletion = #"""
  {"brainPower": 62, "ceremony": null, "certificates": [], "correctCount": 1, "energyDelta": 0.5, "incorrectCount": 0,
   "isFirstCompletion": true, "seconds": 120, "totalBrainPower": 3501, "finishedChapter": null, "planReveal": null,
   "reached": {"energy": null, "level": {"brainPower": 3501, "color": "yellow", "level": 3}},
   "studyBlock": {
     "blockId": "0192f8a4-3c2b-7d1e-8f00-000000000001", "brainPower": 62, "capsulesOpened": 0,
     "ceremony": null, "certificates": [], "checkpoint": null, "sessionId": "s1", "goalId": null,
     "finishedChapter": null, "held": null, "completedMissions": ["somethingNew"],
     "correct": 1, "milestones": [],
     "missions": [{"kind": "somethingNew", "status": "done", "done": 1, "total": 1}],
     "netScore": null,
     "reached": {"energy": null, "level": {"brainPower": 3501, "color": "yellow", "level": 3}},
     "story": {"completionId": "0192f8a4-3c2b-7d1e-8f00-000000000001", "version": 1, "beats": [
       {"id": "done:b", "brainPower": 62, "correct": 1, "kind": "done", "netScore": null,
        "seconds": 120, "taskKind": "learn", "total": 1},
       {"id": "week:b", "kind": "week", "today": "2026-09-30",
        "reminder": {"channel": "push", "time": "07:15", "timeZone": "America/Sao_Paulo"},
        "days": [
          {"date": "2026-09-28", "studied": false}, {"date": "2026-09-29", "studied": false},
          {"date": "2026-09-30", "studied": true}, {"date": "2026-10-01", "studied": false},
          {"date": "2026-10-02", "studied": false}, {"date": "2026-10-03", "studied": false},
          {"date": "2026-10-04", "studied": false}]}]},
     "topHyperdrive": 0, "total": 1}}
  """#

/// Core's `play-sets.json` "voice" set, played four times over.
private let setStep = #"""
  {"id":"set","position":0,"kind":"activity","content":{"template":"play",
   "prompt":"Play what you see.","check":{"kind":"explore","explanation":"Slow and steady."},
   "practice":{"bridge":{"title":"Put the phone where you can see it","text":"Take your time."},"hints":[]},
   "fields":{"instrument":"voice","parts":[{"beatsPerBar":4,"key":"three-notes/down","pace":"free",
     "tempo":60,"times":4,"tonality":"C","view":"blocks","steps":[
       {"beats":1,"sound":{"kind":"note","note":"E4"}},{"beats":1,"sound":{"kind":"note","note":"D4"}},
       {"beats":2,"sound":{"kind":"note","note":"C4"}}]}]}},
   "score":{"instrument":{"id":"voice","program":52,"drawing":{"kind":"height"}},
    "limits":{"anyOctave":true,"earlyMs":200,"inTuneCents":8,"help":{"hintAfterTries":3,
     "passAfterTries":6,"pauseAfterMs":120000,"playAfterMs":8000,"switchAfterPassed":2}},
    "parts":[{"beatsPerBar":4,"key":"three-notes/down","pace":"free","tempo":60,"times":4,
     "view":"blocks","abc":null,"tonicMidi":60,"steps":[
      {"beats":1,"kind":"note","midi":64,"written":"E4",
       "position":{"degree":3,"kind":"height","semitones":4}},
      {"beats":1,"kind":"note","midi":62,"written":"D4",
       "position":{"degree":2,"kind":"height","semitones":2}},
      {"beats":2,"kind":"note","midi":60,"written":"C4",
       "position":{"degree":1,"kind":"height","semitones":0}}]}]}}
  """#

private final class SilentSpeaker: PlaySpeaker {
  func click(at times: [Double]) {}
  func play(_ notes: [PlayNote]) {}
  func stop() {}
}

private actor OpeningStartTransport: ClientTransport {
  struct ClockInput: Decodable {
    let clockId: String
    let runId: String
    let sequence: Int
    let state: String
  }

  let holds: Bool
  let failsPlaces: Bool
  private(set) var places: [Components.Schemas.LessonPlaceInput] = []
  /// By their place among the start requests, from 1: the ones answered only on `release()`, as
  /// every one is with `holds`.
  let heldStarts: Set<Int>
  /// By their place among the start requests, from 1: the ones that don't get through.
  let failingStarts: Set<Int>
  let runAnswers: String
  let clockIds: [String?]
  /// By their place among the clock requests, from 1: the ones that don't get through.
  let failingClocks: Set<Int>
  let clockStatus: String
  /// By their place among the clock requests, from 1: the ones answered only on `releaseClock(_:)`.
  let heldClocks: Set<Int>
  private var gate: TestContinuation<Void>?
  private var clockGates: [Int: TestContinuation<Void>] = [:]
  private(set) var count = 0
  private(set) var inputs: [String] = []
  private(set) var clocks: [ClockInput] = []
  private(set) var operations: [String] = []
  /// Each check as "step in run".
  private(set) var checks: [String] = []

  init(
    holds: Bool, failsPlaces: Bool = false, heldStarts: Set<Int> = [],
    failingStarts: Set<Int> = [], runAnswers: String = "[]", clockIds: [String?] = [nil],
    failingClocks: Set<Int> = [], clockStatus: String = "updated", heldClocks: Set<Int> = []
  ) {
    self.holds = holds
    self.failsPlaces = failsPlaces
    self.heldStarts = heldStarts
    self.failingStarts = failingStarts
    self.runAnswers = runAnswers
    self.clockIds = clockIds
    self.failingClocks = failingClocks
    self.clockStatus = clockStatus
    self.heldClocks = heldClocks
  }

  func release() {
    gate?.resume()
    gate = nil
  }

  func releaseClock(_ place: Int) {
    clockGates.removeValue(forKey: place)?.resume()
  }

  func send(_ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String)
    async throws -> (HTTPResponse, HTTPBody?)
  {
    operations.append(operationID)

    if operationID == "getLibraryLessonProgress" {
      guard !checks.isEmpty else { throw APIError.network }
      return jsonResponse(#"{"started":true}"#)
    }

    if operationID == "createStepCheck" {
      return try await check(request, body: body)
    }

    if operationID == "updateLibraryLessonPlace" {
      places.append(
        try JSONDecoder().decode(
          Components.Schemas.LessonPlaceInput.self,
          from: try await Data(collecting: try XCTUnwrap(body), upTo: 1 << 20)))
      if failsPlaces { throw APIError.network }
      return jsonResponse(#"{"status":"updated"}"#)
    }

    if operationID == "updateLibraryLessonClock" {
      let input = try JSONDecoder().decode(
        ClockInput.self, from: try await Data(collecting: try XCTUnwrap(body), upTo: 1 << 20))
      clocks.append(input)
      let place = clocks.count
      if failingClocks.contains(place) { throw APIError.network }
      if heldClocks.contains(place) {
        await withTestVoidContinuation { clockGates[place] = $0 }
      }
      return jsonResponse(#"{"status":"\#(clockStatus)"}"#)
    }

    if operationID == "createLibraryLessonCompletion" {
      return jsonResponse(sessionLessonCompletion)
    }

    guard operationID == "createLibraryLessonStart" else { throw APIError.network }
    inputs.append(
      String(
        decoding: try await Data(collecting: try XCTUnwrap(body), upTo: 1 << 20), as: UTF8.self))
    count += 1
    if holds || heldStarts.contains(count) { await withTestVoidContinuation { gate = $0 } }
    if failingStarts.contains(count) {
      throw APIError.network
    }
    let saved = try places.last.map {
      String(decoding: try JSONEncoder().encode($0.place), as: UTF8.self)
    }
    let place = saved.map { #""place":\#($0),"# } ?? ""
    return jsonResponse(
      #"{\#(place)"answers":\#(runAnswers),"clockId":\#(clockIds[min(count - 1, clockIds.count - 1)].map { "\"\($0)\"" } ?? "null"),"hyperdrive":{"knownStepIds":[],"streak":0},"replay":false,"runId":"run","saved":false,"sessionId":"canonical","startedAt":"2026-11-07T09:00:00.000Z"}"#,
      status: .created)
  }

  private func check(_ request: HTTPRequest, body: HTTPBody?) async throws -> (
    HTTPResponse, HTTPBody?
  ) {
    let data = try await Data(collecting: try XCTUnwrap(body), upTo: 1 << 20)
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .custom {
      try ISO8601DateTranscoder(options: [.withInternetDateTime, .withFractionalSeconds])
        .decode($0.singleValueContainer().decode(String.self))
    }
    let input = try decoder.decode(Components.Schemas.LessonStepCheckInput.self, from: data)
    let stepId = try XCTUnwrap(request.path?.split(separator: "/").dropLast().last)
    checks.append("\(stepId) in \(input.runId)")
    if stepId == "practice" {
      let detail: String
      switch input.practiceAction {
      case .prepare: detail = #""practiceStatus":"ready""#
      case ._defer: detail = #""practiceStatus":"deferred""#
      case .record:
        XCTAssertEqual(input.recording, "AQID")
        detail =
          #""readings":{"kind":"speak","transcript":"Testamos hoje?","feedback":{"kind":"strength","quote":"hoje","explanation":"Define quando começar."}}"#
      default: throw APIError.network
      }
      return jsonResponse(
        #"{"checked":false,"isCorrect":false,"savedMistake":false,"corrections":[],\#(detail)}"#)
    }
    if stepId == "message" {
      let note =
        input.retryRound == nil
        ? #","feedback":{"kind":"revision","quote":"can you help","explanation":"Ask for the price list by name."}"#
        : ""
      return jsonResponse(
        #"{"checked":false,"isCorrect":false,"savedMistake":false,"corrections":[],"readings":{"kind":"shortWriting","parts":[]\#(note)}}"#
      )
    }
    return jsonResponse(
      #"{"checked": true, "correctAnswer": null, "corrections": [], "expected": null, "feedback": null, "isCorrect": true, "keyPoints": null, "savedMistake": false, "score": null, "spelling": null}"#
    )
  }
}
