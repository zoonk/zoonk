import XCTest

@testable import Zoonk

@MainActor
final class TodayStoreTests: XCTestCase {
  func testTodayOnlyLoadsWrittenLessonsThatCanOpen() throws {
    var today = try StudyFixtures.today("first-day")
    let first = try XCTUnwrap(nextStop(of: today).lessonId)
    XCTAssertEqual(Set(today.writtenLessonIDs), Set(today.lessonStatus.keys))

    today.next = try StudyFixtures.next("lesson-held")
    XCTAssertEqual(today.writtenLessonIDs, [first])
  }

  func testStartingAStopSendsTheSetTheScreenReadAndOpensWhatCameBack() async throws {
    let view = try StudyFixtures.today("mid-block")
    let stop = try nextStop(of: view)
    let after = try StudyFixtures.next("lesson-under-way")
    let api = StudyAPIStub(
      today: .goal(view), starts: [.success(.started(try lessonOpening(), next: after))])
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    let opened = await store.start(StopPlace(stop, goalID: view.goal.id))

    XCTAssertEqual(
      opened.destination, .lesson(lessonID: "l1", sessionID: "s1", blockID: "b1"))
    let sent = await api.started
    XCTAssertEqual(
      sent, [StopPlace(goalID: view.goal.id, stopKey: stop.key)])
    XCTAssertEqual(store.view?.next, after, "Today shows the stop under way at once")
  }

  func testAStopThatsGoneOpensNothingAndDrawsWhatCameBack() async throws {
    let view = try StudyFixtures.today("mid-block")
    let stop = try nextStop(of: view)
    let there = try StudyFixtures.next("review-next")
    let store = TodayStore(
      api: StudyAPIStub(today: .goal(view), starts: [.success(.changed(there))]),
      cache: signedInCache())
    let router = AppRouter()
    await store.today.load()

    let result = await store.start(StopPlace(stop, goalID: view.goal.id))
    router.openStudy(try XCTUnwrap(result.destination))

    XCTAssertEqual(store.view?.next, there)
    XCTAssertEqual(router.tasks, [])
  }

  func testAStopThatIsntWrittenWaitsOnTheSessionUntilItStarts() async throws {
    let view = try StudyFixtures.today("mid-block")
    let stop = try nextStop(of: view)
    let request = StopPlace(stop, goalID: view.goal.id)
    let api = StudyAPIStub(
      today: .goal(view),
      starts: [
        .success(.waiting(.writing(.lesson, run: "r1"))),
        .success(.started(try lessonOpening(), next: view.next)),
      ])
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    let waiting = await store.start(request)
    XCTAssertEqual(waiting.destination, .upNext(request))
    XCTAssertEqual(store.sessionState(for: request), .loaded(.goal(view)))
    XCTAssertEqual(store.writing(request), .writing(.lesson, run: "r1"))

    _ = await store.start(request, afterWriting: true)
    XCTAssertNil(store.writing(request), "Once it starts, nothing waits")
    let afterWriting = await api.startedAfterWriting
    XCTAssertEqual(afterWriting, [false, true])
  }

  func testSearchCanStartAStepMissingFromCachedTodayAndRetryOnlyTheRead() async throws {
    let day = try StudyFixtures.today("mid-block")
    let stop = try nextStop(of: day)
    let request = StopPlace(stop, goalID: day.goal.id)
    let api = StudyAPIStub(
      today: .goal(try StudyFixtures.today("preparing")),
      starts: [.success(.waiting(.writing(.lesson, run: "run")))])
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    let started = await store.start(request)
    XCTAssertEqual(started.destination, .upNext(request))
    XCTAssertEqual(store.sessionState(for: request), .loading)

    await api.failTodayReads()
    await store.today.show()
    XCTAssertEqual(store.sessionState(for: request), .failed(.network))

    await api.serve(.goal(day))
    await store.today.refresh()
    XCTAssertEqual(store.sessionState(for: request), .loaded(.goal(day)))
    let starts = await api.started
    XCTAssertEqual(starts, [request])
  }

  func testAWrittenAnswersTapAlsoAdmitsItsGrading() async throws {
    let view = try StudyFixtures.today("mid-block")
    let stop = try nextStop(of: view)
    let essay = try opening(#"{"blockId":"b1","kind":"essay","sessionId":"s1"}"#)
    let store = TodayStore(
      api: StudyAPIStub(
        today: .goal(view), starts: [.success(.started(essay, next: view.next))]),
      cache: signedInCache())

    let opened = await store.start(StopPlace(stop, goalID: view.goal.id))

    XCTAssertEqual(
      opened.destination, .essay(blockID: "b1", start: .ready(admissionId: "admission-b1")))
  }

  func testAStartAnsweredAfterItsLearnerLeftOpensNothing() async throws {
    let view = try StudyFixtures.today("mid-block")
    let stop = try nextStop(of: view)
    let api = StudyAPIStub(
      today: .goal(view), starts: [.success(.waiting(.setAside))], holdsStarts: true)
    let cache = signedInCache()
    let store = TodayStore(api: api, cache: cache)
    let request = StopPlace(stop, goalID: view.goal.id)

    let starting = Task { await store.start(request) }
    try await api.waitForHeldCall()
    await cache.session.expire(try XCTUnwrap(cache.session.authenticatedSession))
    await api.releaseHeldCall()

    guard case .obsolete = await starting.value else {
      return XCTFail("a destination for a learner who left must not open")
    }

    XCTAssertNil(store.writing(request))
  }

  func testAnExpiredSessionSignsOutInsteadOfFailingTheTap() async throws {
    let view = try StudyFixtures.today("mid-block")
    let stop = try nextStop(of: view)
    let cache = signedInCache()
    let store = TodayStore(api: StudyAPIStub(starts: [.failure(.unauthorized)]), cache: cache)

    guard
      case .obsolete = await store.start(StopPlace(stop, goalID: view.goal.id))
    else {
      return XCTFail("a 401 signs out; nothing opens and nothing fails on screen")
    }

    XCTAssertNil(cache.session.authenticatedSession)
  }

  func testViewingAndMovingAPaperDoesNotStartOrSkipIt() async throws {
    let view = try StudyFixtures.today("mock-next")
    let stop = try nextStop(of: view)
    let request = StopPlace(stop, goalID: view.goal.id)
    let after = try StudyFixtures.next("first-block")
    let api = StudyAPIStub(today: .goal(view), prepared: after)
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    let viewed = await store.startNext()
    XCTAssertEqual(viewed.destination, .upNext(request))
    _ = await store.deferMock(request, day: nil)
    let starts = await api.started
    let skips = await api.skipped
    XCTAssertTrue(starts.isEmpty)
    XCTAssertTrue(skips.isEmpty)
    XCTAssertEqual(store.view?.next, after)
  }

  /// A skipped lesson leaves the path, so Undo is offered for it, and only for a lesson.
  func testSkippingALessonOffersUndo() async throws {
    let view = try StudyFixtures.today("mock-next")
    let stop = try nextStop(of: view)
    let api = StudyAPIStub(
      today: .goal(view),
      skips: StopSkip(next: try StudyFixtures.next("first-block"), skipped: true, story: nil))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()
    let request = StopPlace(stop, goalID: view.goal.id)

    _ = await store.skip(request, kind: .mock)
    XCTAssertNil(store.undoableSkip)

    _ = await store.skip(request, kind: .lesson)
    XCTAssertEqual(store.undoableSkip?.place, request)
  }

  func testSkippingALongTaskShowsWhatFollowsIt() async throws {
    let view = try StudyFixtures.today("mock-next")
    let stop = try nextStop(of: view)
    let after = try StudyFixtures.next("first-block")
    let api = StudyAPIStub(
      today: .goal(view), starts: [.success(.waiting(.writing(.mock, run: "run")))],
      skips: StopSkip(next: after, skipped: true, story: nil))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    XCTAssertTrue(stop.isLongTask)
    let request = StopPlace(stop, goalID: view.goal.id)
    _ = await store.start(request)
    store.today.beginViewing()
    defer { store.today.endViewing() }
    await api.holdNextTodayRead()
    _ = await store.skip(request, kind: stop.kind)
    await api.waitForHeldTodayRead()

    let skipped = await api.skipped
    XCTAssertEqual(skipped.map(\.stopKey), [stop.key])
    XCTAssertEqual(store.view?.next, after)
    XCTAssertEqual(store.sessionState(for: request), store.today.state)

    await api.failTodayReads()
    store.today.invalidate()
    await api.releaseTodayRead()
    await store.today.refresh()
    XCTAssertEqual(store.today.freshState, .failed(.network))
    XCTAssertEqual(store.view?.next, after)
    XCTAssertEqual(store.sessionState(for: request), store.today.state)
  }

  func testAFinishedStopShowsWhatComesNextOverAReadThatStartedBeforeIt() async throws {
    let view = try StudyFixtures.today("mid-block")
    let after = try StudyFixtures.next("review-next")
    let api = StudyAPIStub(today: .goal(view))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    await api.holdNextTodayRead()
    let pull = Task { await store.today.refresh() }
    await api.waitForHeldTodayRead()
    store.show(after, goalID: view.goal.id)
    store.show(.finished(FinishedNext()), goalID: "another-goal")
    await api.releaseTodayRead()
    await pull.value

    XCTAssertEqual(store.view?.next, after)
  }

  func testGettingLessonsShowsThemOnTheirWay() async throws {
    let view = try StudyFixtures.today("preparing")
    let api = StudyAPIStub(today: .goal(view), prepared: .preparing(writing: true))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()
    XCTAssertFalse(view.next.isWriting)

    _ = await store.prepareNext(goalID: view.goal.id)

    let asked = await api.preparedGoals
    XCTAssertEqual(asked, [view.goal.id])
    XCTAssertEqual(store.view?.next, .preparing(writing: true))
  }

  func testOutlineWaitSkipsUnchangedReadsAndOffersRetryWhenTheWriterStops() async throws {
    var view = try StudyFixtures.today("preparing")
    view.next = .preparing(writing: true)
    let api = StudyAPIStub(today: .goal(view))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()
    var polls = 0

    await store.followOutline(goalID: view.goal.id) {
      polls += 1
      if polls == 4 {
        view.next = .preparing(writing: false)
        await api.serve(.goal(view))
      }
      if polls > 4 { throw CancellationError() }
    }

    let reads = await api.todayReads
    XCTAssertEqual(reads, 3)
    XCTAssertEqual(store.view?.next, .preparing(writing: false))
  }

  func testOutlineWaitOffersRetryAfterThreeFailedReadsOrChecks() async throws {
    for firstFailure in [1, 2] {
      try await checkOutlineFailures(startingAt: firstFailure)
    }
  }

  private func checkOutlineFailures(startingAt firstFailure: Int) async throws {
    var view = try StudyFixtures.today("preparing")
    view.next = .preparing(writing: true)
    let api = StudyAPIStub(today: .goal(view))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()
    var polls = 0

    await store.followOutline(goalID: view.goal.id) {
      polls += 1
      if polls == firstFailure { await api.failTodayReads() }
      if polls > 4 { throw CancellationError() }
    }

    let checks = await api.todayChecks
    XCTAssertEqual(checks, firstFailure == 1 ? 0 : 3)
    XCTAssertEqual(polls, firstFailure + 2)
    XCTAssertEqual(store.view?.next, .preparing(writing: false))
  }

  func testALinkToAFinishedStopTellsItsStoryAndOneThatsGoneShowsToday() async throws {
    let view = try StudyFixtures.today("mid-block")
    let done = try XCTUnwrap(view.next.stops.first { $0.status == .done })
    let blockID = try XCTUnwrap(done.blockId)
    let api = StudyAPIStub(today: .goal(view))
    let store = TodayStore(api: api, cache: signedInCache())

    let finished = await store.open(blockID: blockID)
    XCTAssertEqual(
      finished.destination,
      .blockStory(StudyBlockPlace(sessionID: try XCTUnwrap(done.sessionId), blockID: blockID)))
    let gone = await store.open(blockID: "elsewhere")
    XCTAssertEqual(gone.destination, .changed(nil))
    let started = await api.started
    XCTAssertEqual(started, [])
  }

  func testABlockLinkThatFailsSaysSoOnlyWhileTheLearnerStaysWhereTheyTapped() async throws {
    let api = StudyAPIStub(
      today: .goal(try underWay()), starts: [.failure(.network), .failure(.network)],
      holdsStarts: true)
    let router = AppRouter(
      openBlock: AppRouter.openingTodayBlocks(
        today: TodayStore(api: api, cache: signedInCache())))

    let stayed = Task { await router.open(blockID: "b1") }
    try await api.waitForHeldCall()
    await api.releaseHeldCall()

    guard case .failed = await stayed.value else {
      return XCTFail("the answer the learner tapped in says the step didn't open")
    }

    let left = Task { await router.open(blockID: "b1") }
    try await api.waitForHeldCall()
    router.select(.plan)
    await api.releaseHeldCall()

    guard case .obsolete = await left.value else {
      return XCTFail("a screen the learner left says nothing")
    }
  }

  private func nextStop(of view: TodayView) throws -> GoalStop {
    try XCTUnwrap(view.next.open?.next)
  }

  private func opening(_ json: String) throws -> StudyBlockOpening {
    try JSONDecoder().decode(StudyBlockOpening.self, from: Data(json.utf8))
  }

  private func lessonOpening() throws -> StudyBlockOpening {
    try opening(#"{"blockId":"b1","kind":"lesson","lessonId":"l1","sessionId":"s1"}"#)
  }
}

extension XCTestCase {
  /// Today mid-block with the lesson under way served by block `b1`.
  func underWay() throws -> TodayView {
    var view = try StudyFixtures.today("mid-block")
    let json = String(
      decoding: try JSONSerialization.data(
        withJSONObject: XCTUnwrap(
          (JSONSerialization.jsonObject(with: StudyFixtures.data("goal-next")) as? [String: Any])?[
            "lesson-under-way"])), as: UTF8.self)
    let blockID = try XCTUnwrap(StudyFixtures.study("lesson-under-way").next?.blockId)
    view.next = try JSONDecoder().decode(
      GoalNext.self, from: Data(json.replacingOccurrences(of: blockID, with: "b1").utf8))
    return view
  }
}

extension MutationResult {
  fileprivate var destination: Value? {
    if case .done(let value) = self { value } else { nil }
  }
}
