import XCTest

@testable import Zoonk

@MainActor
final class LearnStoreTests: XCTestCase {
  func testLearnOnlyLoadsWrittenLessonsThatCanOpen() throws {
    var home = try StudyFixtures.learn("first-visit")
    XCTAssertEqual(Set(home.writtenLessonIDs), Set(home.lessonStatus.keys))

    home = try StudyFixtures.learn("lesson-held")
    XCTAssertFalse(home.writtenLessonIDs.contains(try XCTUnwrap(home.next?.lessonId)))
  }

  func testStartingAStopSendsTheSetTheScreenReadAndOpensWhatCameBack() async throws {
    let view = try StudyFixtures.learn("mid-stage")
    let stop = try nextStop(of: view)
    let after = try StudyFixtures.next("lesson-under-way")
    let api = StudyAPIStub(
      home: .goal(view), starts: [.success(.started(try lessonOpening(), next: after))])
    let store = LearnStore(api: api, cache: signedInCache())
    await store.learn.load()

    let opened = await store.start(StopPlace(stop, goalID: view.goal.id))

    XCTAssertEqual(
      opened.destination, .lesson(lessonID: "l1", sessionID: "s1", blockID: "b1"))
    let sent = await api.started
    XCTAssertEqual(
      sent, [StopPlace(goalID: view.goal.id, stopKey: stop.key)])
    XCTAssertEqual(store.view?.sessionNext, after, "Learn shows the stop under way at once")
  }

  func testAStopThatsGoneOpensNothingAndDrawsWhatCameBack() async throws {
    let view = try StudyFixtures.learn("mid-stage")
    let stop = try nextStop(of: view)
    let there = try StudyFixtures.next("review-next")
    let store = LearnStore(
      api: StudyAPIStub(home: .goal(view), starts: [.success(.changed(there))]),
      cache: signedInCache())
    let router = AppRouter()
    await store.learn.load()

    let result = await store.start(StopPlace(stop, goalID: view.goal.id))
    router.openStudy(try XCTUnwrap(result.destination))

    XCTAssertEqual(store.view?.sessionNext, there)
    XCTAssertEqual(router.tasks, [])
  }

  func testAStopThatIsntWrittenWaitsOnTheSessionUntilItStarts() async throws {
    let view = try StudyFixtures.learn("mid-stage")
    let stop = try nextStop(of: view)
    let request = StopPlace(stop, goalID: view.goal.id)
    let api = StudyAPIStub(
      home: .goal(view),
      starts: [
        .success(.waiting(.writing(.lesson, run: "r1"))),
        .success(.started(try lessonOpening(), next: view.sessionNext)),
      ])
    let store = LearnStore(api: api, cache: signedInCache())
    await store.learn.load()

    let waiting = await store.start(request)
    XCTAssertEqual(waiting.destination, .upNext(request))
    XCTAssertEqual(store.sessionState(for: request), .loaded(.goal(view)))
    XCTAssertEqual(store.writing(request), .writing(.lesson, run: "r1"))

    _ = await store.start(request, afterWriting: true)
    XCTAssertNil(store.writing(request), "Once it starts, nothing waits")
    let afterWriting = await api.startedAfterWriting
    XCTAssertEqual(afterWriting, [false, true])
  }

  func testSearchCanStartAStepMissingFromCachedLearnAndRetryOnlyTheRead() async throws {
    let day = try StudyFixtures.learn("mid-stage")
    let stop = try nextStop(of: day)
    let request = StopPlace(stop, goalID: day.goal.id)
    let api = StudyAPIStub(
      home: .goal(try StudyFixtures.learn("lessons-not-outlined")),
      starts: [.success(.waiting(.writing(.lesson, run: "run")))])
    let store = LearnStore(api: api, cache: signedInCache())
    await store.learn.load()

    let started = await store.start(request)
    XCTAssertEqual(started.destination, .upNext(request))
    XCTAssertEqual(store.sessionState(for: request), .loading)

    await api.failLearnReads()
    await store.learn.show()
    XCTAssertEqual(store.sessionState(for: request), .failed(.network))

    await api.serve(.goal(day))
    await store.learn.refresh()
    XCTAssertEqual(store.sessionState(for: request), .loaded(.goal(day)))
    let starts = await api.started
    XCTAssertEqual(starts, [request])
  }

  func testAWrittenAnswersTapAlsoAdmitsItsGrading() async throws {
    let view = try StudyFixtures.learn("mid-stage")
    let stop = try nextStop(of: view)
    let essay = try opening(#"{"blockId":"b1","kind":"essay","sessionId":"s1"}"#)
    let store = LearnStore(
      api: StudyAPIStub(
        home: .goal(view), starts: [.success(.started(essay, next: view.sessionNext))]),
      cache: signedInCache())

    let opened = await store.start(StopPlace(stop, goalID: view.goal.id))

    XCTAssertEqual(
      opened.destination, .essay(blockID: "b1", start: .ready(admissionId: "admission-b1")))
  }

  func testAStartAnsweredAfterItsLearnerLeftOpensNothing() async throws {
    let view = try StudyFixtures.learn("mid-stage")
    let stop = try nextStop(of: view)
    let api = StudyAPIStub(
      home: .goal(view), starts: [.success(.waiting(.setAside))], holdsStarts: true)
    let cache = signedInCache()
    let store = LearnStore(api: api, cache: cache)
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
    let view = try StudyFixtures.learn("mid-stage")
    let stop = try nextStop(of: view)
    let cache = signedInCache()
    let store = LearnStore(api: StudyAPIStub(starts: [.failure(.unauthorized)]), cache: cache)

    guard
      case .obsolete = await store.start(StopPlace(stop, goalID: view.goal.id))
    else {
      return XCTFail("a 401 signs out; nothing opens and nothing fails on screen")
    }

    XCTAssertNil(cache.session.authenticatedSession)
  }

  func testViewingAndMovingAPaperDoesNotStartOrSkipIt() async throws {
    let view = try StudyFixtures.learn("mock-next")
    let stop = try nextStop(of: view)
    let request = StopPlace(stop, goalID: view.goal.id)
    let after = try StudyFixtures.next("first-block")
    let api = StudyAPIStub(home: .goal(view), prepared: after)
    let store = LearnStore(api: api, cache: signedInCache())
    await store.learn.load()

    _ = await store.deferMock(request, day: nil)
    let starts = await api.started
    let skips = await api.skipped
    XCTAssertTrue(starts.isEmpty)
    XCTAssertTrue(skips.isEmpty)
    XCTAssertEqual(store.view?.sessionNext, after)
  }

  /// A skipped lesson leaves the path, so Undo is offered for it, and only for a lesson.
  func testSkippingALessonOffersUndo() async throws {
    let view = try StudyFixtures.learn("mock-next")
    let stop = try nextStop(of: view)
    let api = StudyAPIStub(
      home: .goal(view),
      skips: StopSkip(next: try StudyFixtures.next("first-block"), skipped: true, story: nil))
    let store = LearnStore(api: api, cache: signedInCache())
    await store.learn.load()
    let request = StopPlace(stop, goalID: view.goal.id)

    _ = await store.skip(request, kind: .mock)
    XCTAssertNil(store.undoableSkip)

    _ = await store.skip(request, kind: .lesson)
    XCTAssertEqual(store.undoableSkip?.place, request)
  }

  func testSkippingALongTaskShowsWhatFollowsIt() async throws {
    let view = try StudyFixtures.learn("mock-next")
    let stop = try nextStop(of: view)
    let after = try StudyFixtures.next("preparing")
    let api = StudyAPIStub(
      home: .goal(view), starts: [.success(.waiting(.writing(.mock, run: "run")))],
      skips: StopSkip(next: after, skipped: true, story: nil))
    let store = LearnStore(api: api, cache: signedInCache())
    await store.learn.load()

    XCTAssertTrue(stop.isLongTask)
    let request = StopPlace(stop, goalID: view.goal.id)
    _ = await store.start(request)
    store.learn.beginViewing()
    defer { store.learn.endViewing() }
    await api.holdNextLearnRead()
    _ = await store.skip(request, kind: stop.kind)
    try await api.heldLearnRead.waitUntilHeld()

    let skipped = await api.skipped
    XCTAssertEqual(skipped.map(\.stopKey), [stop.key])
    XCTAssertEqual(store.view?.sessionNext, after)
    XCTAssertNil(
      store.view?.coverStop, "The mock came back while the next lessons were being prepared")
    XCTAssertEqual(store.sessionState(for: request), store.learn.state)

    await api.failLearnReads()
    store.learn.invalidate()
    api.heldLearnRead.release()
    await store.learn.refresh()
    XCTAssertEqual(store.learn.freshState, .failed(.network))
    XCTAssertEqual(store.view?.sessionNext, after)
    XCTAssertNil(
      store.view?.coverStop, "The mock came back while the next lessons were being prepared")
    XCTAssertEqual(store.sessionState(for: request), store.learn.state)
  }

  func testAFinishedStopShowsWhatComesNextOverAReadThatStartedBeforeIt() async throws {
    let view = try StudyFixtures.learn("mid-stage")
    let after = try StudyFixtures.next("review-next")
    let api = StudyAPIStub(home: .goal(view))
    let store = LearnStore(api: api, cache: signedInCache())
    await store.learn.load()

    await api.holdNextLearnRead()
    let pull = Task { await store.learn.refresh() }
    try await api.heldLearnRead.waitUntilHeld()
    store.show(after, goalID: view.goal.id)
    store.show(.finished(FinishedNext()), goalID: "another-goal")
    api.heldLearnRead.release()
    await pull.value

    XCTAssertEqual(store.view?.sessionNext, after)
  }

  func testGettingLessonsShowsThemOnTheirWay() async throws {
    let view = try StudyFixtures.learn("lessons-not-outlined")
    let api = StudyAPIStub(home: .goal(view), prepared: .preparing(writing: true))
    let store = LearnStore(api: api, cache: signedInCache())
    await store.learn.load()
    XCTAssertFalse(view.sessionNext.isWriting)

    _ = await store.prepareNext(goalID: view.goal.id)

    let asked = await api.preparedGoals
    XCTAssertEqual(asked, [view.goal.id])
    XCTAssertEqual(store.view?.sessionNext, .preparing(writing: true))
  }

  private func outlining() async throws -> (LearnView, StudyAPIStub, LearnStore) {
    var view = try StudyFixtures.learn("lessons-not-outlined")
    view.sessionUpdate = .preparing(writing: true)
    let api = StudyAPIStub(home: .goal(view))
    let store = LearnStore(api: api, cache: signedInCache())
    await store.learn.load()
    return (view, api, store)
  }

  func testOutlineWaitSkipsUnchangedReadsAndOffersRetryWhenTheWriterStops() async throws {
    let (writing, api, store) = try await outlining()
    var view = writing
    var polls = 0

    await store.followOutline(goalID: view.goal.id) {
      polls += 1
      if polls == 4 {
        view.sessionUpdate = .preparing(writing: false)
        await api.serve(.goal(view))
      }
      if polls > 4 { throw CancellationError() }
    }

    let reads = await api.learnReads
    XCTAssertEqual(reads, 3)
    XCTAssertEqual(store.view?.sessionNext, .preparing(writing: false))
  }

  func testOutlineWaitOffersRetryAfterThreeFailedReadsOrChecks() async throws {
    for firstFailure in [1, 2] {
      try await checkOutlineFailures(startingAt: firstFailure)
    }
  }

  private func checkOutlineFailures(startingAt firstFailure: Int) async throws {
    let (view, api, store) = try await outlining()
    var polls = 0

    await store.followOutline(goalID: view.goal.id) {
      polls += 1
      if polls == firstFailure { await api.failLearnReads() }
      if polls > 4 { throw CancellationError() }
    }

    let checks = await api.learnChecks
    XCTAssertEqual(checks, firstFailure == 1 ? 0 : 3)
    XCTAssertEqual(polls, firstFailure + 2)
    XCTAssertEqual(store.view?.sessionNext, .preparing(writing: false))
  }

  func testALinkToAFinishedStopTellsItsStoryAndOneThatsGoneShowsLearn() async throws {
    var view = try StudyFixtures.learn("mid-stage")
    view.sessionUpdate = try StudyFixtures.next("mid-block-review-later")
    let done = try XCTUnwrap(view.sessionNext.stops.first { $0.status == .done })
    let blockID = try XCTUnwrap(done.blockId)
    let api = StudyAPIStub(home: .goal(view))
    let store = LearnStore(api: api, cache: signedInCache())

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
      home: .goal(try underWay()), starts: [.failure(.network), .failure(.network)],
      holdsStarts: true)
    let router = AppRouter(
      openBlock: AppRouter.openingStudyBlocks(
        home: LearnStore(api: api, cache: signedInCache())))

    let stayed = Task { await router.open(blockID: "b1") }
    try await api.waitForHeldCall()
    await api.releaseHeldCall()

    guard case .failed = await stayed.value else {
      return XCTFail("the answer the learner tapped in says the step didn't open")
    }

    let left = Task { await router.open(blockID: "b1") }
    try await api.waitForHeldCall()
    router.select(.practice)
    await api.releaseHeldCall()

    guard case .obsolete = await left.value else {
      return XCTFail("a screen the learner left says nothing")
    }
  }

  private func nextStop(of view: LearnView) throws -> GoalStop {
    try XCTUnwrap(view.sessionNext.open?.next)
  }

  private func opening(_ json: String) throws -> StudyBlockOpening {
    try JSONDecoder().decode(StudyBlockOpening.self, from: Data(json.utf8))
  }

  private func lessonOpening() throws -> StudyBlockOpening {
    try opening(#"{"blockId":"b1","kind":"lesson","lessonId":"l1","sessionId":"s1"}"#)
  }
}

extension XCTestCase {
  /// Learn mid-block with the lesson under way served by block `b1`.
  func underWay() throws -> LearnView {
    var view = try StudyFixtures.learn("mid-stage")
    let json = String(
      decoding: try JSONSerialization.data(
        withJSONObject: XCTUnwrap(
          (JSONSerialization.jsonObject(with: StudyFixtures.data("goal-next")) as? [String: Any])?[
            "lesson-under-way"])), as: UTF8.self)
    let blockID = try XCTUnwrap(StudyFixtures.study("lesson-under-way").next?.blockId)
    view.sessionUpdate = try JSONDecoder().decode(
      GoalNext.self, from: Data(json.replacingOccurrences(of: blockID, with: "b1").utf8))
    return view
  }
}

extension MutationResult {
  fileprivate var destination: Value? {
    if case .done(let value) = self { value } else { nil }
  }
}
