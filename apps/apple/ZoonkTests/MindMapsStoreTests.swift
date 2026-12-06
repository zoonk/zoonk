import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class MindMapsStoreTests: XCTestCase {
  func testMapAlreadyBeingDrawnIsFollowedUntilTheListShowsItReady() async {
    let api = MindMapsAPIStub(server: .drawing, statuses: [.success(.drawing), .success(.ready)])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()

    await store.follow(goalId: "goal", chapterId: "chapter")

    let calls = await api.calls
    XCTAssertNil(store.failure(goalId: "goal", chapterId: "chapter"))
    XCTAssertEqual(list.value?.chapters.first?.status, .ready)
    XCTAssertEqual(calls.status, 2)
    XCTAssertEqual(calls.create, 0)
  }

  func testDroppedConnectionKeepsFollowingTheMap() async {
    let api = MindMapsAPIStub(
      server: .drawing,
      statuses: [.success(.drawing), .failure(.network), .success(.drawing), .success(.failed)])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()

    await store.follow(goalId: "goal", chapterId: "chapter")

    let calls = await api.calls
    XCTAssertNil(store.failure(goalId: "goal", chapterId: "chapter"))
    XCTAssertEqual(list.value?.chapters.first?.status, .failed)
    XCTAssertEqual(calls.status, 4)
  }

  func testThreeBeatsInARowThatDontComeThroughSaySo() async {
    let api = MindMapsAPIStub(
      server: .writingLessons,
      statuses: [
        .success(.writingLessons), .failure(.network), .failure(.unavailable),
        .failure(.network), .success(.ready),
      ])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()

    await store.follow(goalId: "goal", chapterId: "chapter")

    let calls = await api.calls
    XCTAssertEqual(store.failure(goalId: "goal", chapterId: "chapter"), .unreachable)
    XCTAssertEqual(calls.status, 4)
  }

  func testANewerReadClearsTheConnectionErrorSoFollowingCanStartAgain() async {
    let api = MindMapsAPIStub(
      server: .writingLessons,
      statuses: [
        .success(.writingLessons), .failure(.network), .failure(.network), .failure(.network),
        .success(.drawing),
      ])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await store.follow(goalId: "goal", chapterId: "chapter")
    XCTAssertEqual(store.failure(goalId: "goal", chapterId: "chapter"), .unreachable)

    await list.refresh()

    XCTAssertNil(store.failure(goalId: "goal", chapterId: "chapter"))
  }

  func testAReadAlreadyOnItsWayKeepsTheRefusalAndANewerOneClearsIt() async {
    let limit = MindMapLimit(limit: .limitReached(period: .day, tier: .free), resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [], request: .refused(limit))
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()

    await api.holdNextList()
    let earlier = Task { await list.refresh() }
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingList)
    }

    await store.create(goalId: "goal", chapterId: "chapter")
    await api.releaseList()
    await earlier.value
    XCTAssertEqual(store.failure(goalId: "goal", chapterId: "chapter"), .refused(limit))

    await list.refresh()

    XCTAssertNil(store.failure(goalId: "goal", chapterId: "chapter"))
  }

  func testAReadyMapWhoseReadFailsIsFollowedUntilTheListShowsIt() async {
    let api = MindMapsAPIStub(server: .drawing, statuses: [.success(.ready)])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.failLists(1)

    await store.follow(goalId: "goal", chapterId: "chapter")

    XCTAssertNil(store.failure(goalId: "goal", chapterId: "chapter"))
    XCTAssertEqual(list.value?.chapters.first?.status, .ready)
  }

  func testRowSaysTheDrawingStartedOnceTheLessonsAreWritten() async {
    let api = MindMapsAPIStub(
      server: .writingLessons,
      statuses: [
        .success(.writingLessons), .success(.drawing), .success(.drawing), .success(.ready),
      ])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()

    await store.follow(goalId: "goal", chapterId: "chapter")

    let calls = await api.calls
    XCTAssertEqual(list.value?.chapters.first?.status, .ready)
    XCTAssertEqual(calls.status, 4)
    XCTAssertEqual(calls.list, 3)
  }

  func testAnotherRowKeepsFollowingWhenTheFirstOneCloses() async {
    let api = MindMapsAPIStub(
      server: .drawing, statuses: [.success(.drawing), .success(.ready)], holdsFirstStatus: true)
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()

    let first = Task { await store.follow(goalId: "goal", chapterId: "chapter") }
    _ = try? await waitForTestCondition("Fixture state did not arrive") { await !(!api.isHolding) }

    let second = Task { await store.follow(goalId: "goal", chapterId: "chapter") }
    first.cancel()
    await api.release()
    await first.value

    await second.value
    XCTAssertNil(store.failure(goalId: "goal", chapterId: "chapter"))
    XCTAssertEqual(list.value?.chapters.first?.status, .ready)
  }

  func testStartedMapShowsOnItsWay() async {
    let api = MindMapsAPIStub(server: .available, statuses: [], startsAs: .drawing)
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()

    await store.create(goalId: "goal", chapterId: "chapter")

    let calls = await api.calls
    XCTAssertNil(store.failure(goalId: "goal", chapterId: "chapter"))
    XCTAssertEqual(list.value?.chapters.first?.status, .drawing)
    XCTAssertEqual(calls.create, 1)
    XCTAssertEqual(calls.status, 0)
    XCTAssertFalse(store.requesting.contains("chapter"))
  }

  func testAListReadOnItsWayWhenAMapStartsCantUndoIt() async throws {
    let api = MindMapsAPIStub(
      server: .available, statuses: [.success(.ready)], startsAs: .drawing)
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.holdNextList()
    let earlier = Task { await list.refresh() }
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingList)
    }

    let created = expectation(description: "The tap reads the list without the read before it")
    let creating = Task {
      await store.create(goalId: "goal", chapterId: "chapter")
      created.fulfill()
    }
    await fulfillment(of: [created], timeout: 5)
    await api.releaseList()
    await creating.value
    await earlier.value
    XCTAssertEqual(list.value?.chapters.first?.status, .drawing)

    // The map is drawn meanwhile, and the list's follower reads it.
    _ = try await api.status(token: "", goalId: "goal", chapterId: "chapter")
    await store.followList(goalId: "goal")

    XCTAssertEqual(list.value?.chapters.first?.status, .ready)
  }

  func testLessonMapsReadBeforeCreateReadAgainOnceTheListShowsTheLessonsItWrote() async {
    let api = MindMapsAPIStub(
      server: .available, statuses: [.success(.drawing), .success(.ready)],
      startsAs: .writingLessons, lessonIds: ["first"])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    let lessons = store.lessonMaps(goalId: "goal", chapterId: "chapter")
    await list.load()
    await lessons.load()

    await store.create(goalId: "goal", chapterId: "chapter")
    await api.writeLessons(["first", "second"])
    await store.follow(goalId: "goal", chapterId: "chapter")
    await lessons.load()

    XCTAssertEqual(list.value?.lessonGroups.first?.lessonIds, ["first", "second"])
    XCTAssertEqual(lessons.value?.lessons.map(\.lessonId), ["first", "second"])
  }

  func testLessonMapsReadOnTheirWayWhenTheListShowsMoreReadAgain() async {
    let api = MindMapsAPIStub(server: .writingLessons, statuses: [], lessonIds: ["first"])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    let lessons = store.lessonMaps(goalId: "goal", chapterId: "chapter")
    await list.load()
    await api.holdNextChapterRead()

    let firstRead = Task { await lessons.load() }
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingChapterRead)
    }

    await api.writeLessons(["first", "second"])
    await list.refresh()
    await api.releaseChapterRead()
    await firstRead.value
    await lessons.load()

    XCTAssertEqual(lessons.value?.lessons.map(\.lessonId), ["first", "second"])
  }

  func testStartedMapWhoseReadFailsSaysTheServerWasntReached() async {
    let api = MindMapsAPIStub(server: .available, statuses: [], startsAs: .drawing)
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.failLists(1)

    await store.create(goalId: "goal", chapterId: "chapter")

    XCTAssertEqual(store.failure(goalId: "goal", chapterId: "chapter"), .unreachable)
  }

  /// The page's stop gives each map its Create back once its day has come, and the page reads its
  /// offer again then, so its counts and Create all are today's; Create asks the server.
  func testAStopWhoseDayCameLetsAMapStartAgain() async {
    let opens = Date.now.addingTimeInterval(3600)
    let stop = MindMapAllowanceStop(
      availableAt: opens, period: "rolling30Days", reason: .limitReached, resource: .mindMap)
    XCTAssertFalse(stop.isOver(at: opens.addingTimeInterval(-60)))
    XCTAssertTrue(stop.isOver(at: opens))

    let api = MindMapsAPIStub(server: .available, statuses: [], startsAs: .drawing)
    await api.stopNewMaps(stop)
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()

    await store.readOfferAgain(goalId: "goal", now: opens.addingTimeInterval(-60))
    var calls = await api.calls
    XCTAssertEqual(calls.list, 1, "before its day the stop holds and nothing is read")

    await api.stopNewMaps(nil)
    await store.readOfferAgain(goalId: "goal", now: opens)
    calls = await api.calls
    XCTAssertEqual(calls.list, 2)
    XCTAssertNil(list.value?.createOffer.stop)

    await store.create(goalId: "goal", chapterId: "chapter")

    calls = await api.calls
    XCTAssertEqual(calls.create, 1)
    XCTAssertNil(store.failure(goalId: "goal", chapterId: "chapter"))
  }

  /// As main's row: a refusal takes Create's place while it holds (a short break keeps Create, as
  /// the learner may tap again), and once its day comes it goes and Create is back.
  func testARowsRefusalTakesCreatesPlaceUntilItsDay() {
    let opens = Date(timeIntervalSince1970: 1_795_339_800)
    let monthly = MindMapRequestFailure.refused(
      MindMapLimit(limit: .usedUp(tier: .free, availableAt: opens), resource: .mindMap))
    let shortBreak = MindMapRequestFailure.refused(
      MindMapLimit(limit: .slowDown(until: .now.addingTimeInterval(30)), resource: .mindMap))

    XCTAssertNotNil(monthly.holdingLimit(at: opens.addingTimeInterval(-60)))
    XCTAssertTrue(monthly.hidesCreate(at: opens.addingTimeInterval(-60)))
    XCTAssertNil(monthly.holdingLimit(at: opens))
    XCTAssertFalse(monthly.hidesCreate(at: opens))

    XCTAssertNotNil(shortBreak.holdingLimit(at: opens))
    XCTAssertFalse(shortBreak.hidesCreate(at: opens))
    XCTAssertNil(MindMapRequestFailure.unreachable.holdingLimit(at: opens))
  }

  func testRefusedMapSaysWhatRanOut() async {
    let limit = MindMapLimit(limit: .usedUp(tier: .free, availableAt: nil), resource: .lessons)
    let api = MindMapsAPIStub(server: .available, statuses: [], request: .refused(limit))
    let store = makeStore(api: api)

    await store.create(goalId: "goal", chapterId: "chapter")

    XCTAssertEqual(store.failure(goalId: "goal", chapterId: "chapter"), .refused(limit))
    let calls = await api.calls
    XCTAssertEqual(calls.status, 0)
    XCTAssertEqual(calls.list, 0)
  }

  func testSavingShowsAtOnceAndEveryCopyOfTheMapSaysSoOnceDone() async {
    let api = MindMapsAPIStub(server: .ready, statuses: [])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.holdNextSave()

    store.saves.set(true, Self.chapterTarget, goalId: "goal")
    XCTAssertTrue(store.saves.isSaved(Self.chapterKey, server: false))
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingSave)
    }

    await api.releaseSave()
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      !(!store.saves.pending.isEmpty)
    }

    XCTAssertEqual(list.value?.chapters.first?.saved, true)
    XCTAssertEqual(list.value?.saved.map(\.targetId), ["chapter"])
  }

  func testAFailedSaveGoesBackAndSaysSoToTheVisitThatAsked() async {
    let api = MindMapsAPIStub(server: .ready, statuses: [])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.failSaves(1)
    let visit = SaveVisit<SaveTarget>()

    visit.set(true, Self.chapterTarget, goalId: "goal", in: store.saves)
    _ = try? await waitForTestCondition("The failure did not arrive") { visit.failure != nil }

    XCTAssertFalse(
      store.saves.isSaved(Self.chapterKey, server: list.value?.chapters.first?.saved ?? true))
    XCTAssertEqual(visit.failure?.saved, true, "says it couldn't save")
    XCTAssertNil(SaveVisit<SaveTarget>().failure, "another screen says nothing")
  }

  func testASaveThatFailsAfterItsVisitEndedSaysNothingThereOrOnTheNextVisit() async {
    let api = MindMapsAPIStub(server: .ready, statuses: [])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.failSaves(1)
    await api.holdNextSave()
    let visit = SaveVisit<SaveTarget>()

    visit.set(true, Self.chapterTarget, goalId: "goal", in: store.saves)
    _ = try? await waitForTestCondition("The save was not sent") { await api.isHoldingSave }

    visit.leave()
    await api.releaseSave()
    _ = try? await waitForTestCondition("The save did not end") { store.saves.pending.isEmpty }
    await Task.yield()

    let calls = await api.calls
    XCTAssertEqual(calls.saves, [true], "leaving never cancels the write itself")
    XCTAssertNil(visit.failure)
    XCTAssertFalse(store.saves.isSaved(Self.chapterKey, server: false))
  }

  func testATapOnAnotherMapNeverHidesTheFirstOnesFailure() async {
    let api = MindMapsAPIStub(server: .ready, statuses: [])
    let store = makeStore(api: api)
    await store.list(goalId: "goal").load()
    await api.failSaves(1)
    await api.holdNextSave()
    let visit = SaveVisit<SaveTarget>()
    let other = SaveTarget(
      key: MindMapKey(kind: .chapter, targetId: "other chapter"), title: "Other",
      chapterId: "other chapter")

    visit.set(true, Self.chapterTarget, goalId: "goal", in: store.saves)
    _ = try? await waitForTestCondition("The save was not sent") { await api.isHoldingSave }

    visit.set(true, other, goalId: "goal", in: store.saves)
    _ = try? await waitForTestCondition("The other save did not end") {
      store.saves.pending.count == 1
    }

    await api.releaseSave()
    _ = try? await waitForTestCondition("The failure did not arrive") { visit.failure != nil }

    XCTAssertEqual(visit.failure?.saved, true)
  }

  func testTapsFasterThanTheSaveEndInTheLastOneAskedFor() async {
    let api = MindMapsAPIStub(server: .ready, statuses: [])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.holdNextSave()

    store.saves.set(true, Self.chapterTarget, goalId: "goal")
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingSave)
    }

    store.saves.set(false, Self.chapterTarget, goalId: "goal")
    store.saves.set(true, Self.chapterTarget, goalId: "goal")
    store.saves.set(false, Self.chapterTarget, goalId: "goal")
    await api.releaseSave()
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      !(!store.saves.pending.isEmpty)
    }

    let calls = await api.calls
    XCTAssertEqual(calls.saves, [true, false])
    XCTAssertEqual(list.value?.chapters.first?.saved, false)
    XCTAssertEqual(list.value?.saved, [])
  }

  func testASaveInOneGoalIsReadAgainInEveryOtherGoalAlreadyRead() async {
    let api = MindMapsAPIStub(server: .ready, statuses: [])
    let store = makeStore(api: api)
    let other = store.list(goalId: "other goal")
    let otherMap = store.map(goalId: "other goal", chapterId: "chapter")
    await store.list(goalId: "goal").load()
    await other.load()
    await otherMap.load()

    store.saves.set(true, Self.chapterTarget, goalId: "goal")
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      !(!store.saves.pending.isEmpty)
    }

    await other.load()
    await otherMap.load()
    XCTAssertEqual(other.value?.saved.map(\.targetId), ["chapter"])
    XCTAssertEqual(otherMap.value?.saved, true)
  }

  func testASaveTheServerTookIsReadAgainInEveryOtherGoalWhenALaterTapFails() async {
    let api = MindMapsAPIStub(server: .ready, statuses: [])
    let store = makeStore(api: api)
    let other = store.list(goalId: "other goal")
    await store.list(goalId: "goal").load()
    await other.load()
    await api.holdNextSave()

    store.saves.set(true, Self.chapterTarget, goalId: "goal")
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingSave)
    }

    store.saves.set(false, Self.chapterTarget, goalId: "goal")
    await api.failSaves(1)
    await api.releaseSave()
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      !(!store.saves.pending.isEmpty)
    }

    await other.load()
    let calls = await api.calls
    XCTAssertEqual(calls.saves, [true, false])
    XCTAssertEqual(other.value?.saved.map(\.targetId), ["chapter"])
  }

  func testASaveOnItsWayStaysWithTheLearnerWhoAskedForIt() async {
    let accounts = SwitchingAccountAPI()
    let session = await accounts.signedIn(as: "learner-a")
    let cache = AppCache(session: session)
    let api = MindMapsAPIStub(server: .ready, statuses: [])
    let store = MindMapsStore(api: api, cache: cache, drawingPoll: .zero, writingPoll: .zero)
    await api.holdNextSave()

    store.saves.set(true, Self.chapterTarget, goalId: "goal")
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingSave)
    }

    await accounts.signIn(session, as: "learner-b")
    cache.followSession()
    XCTAssertFalse(store.saves.isSaved(Self.chapterKey, server: false), "B never sees A's tap")

    store.saves.set(true, Self.chapterTarget, goalId: "goal")
    await api.releaseSave()
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      !(!store.saves.pending.isEmpty)
    }

    let calls = await api.calls
    XCTAssertEqual(calls.saveTokens, ["token-learner-a", "token-learner-b"])
  }

  /// With this device's clock ahead of the server, "Create all"'s stop is already past here: the
  /// offer still gates the page, and its notice shows no day.
  func testCreateAllsStopPastByThisClockShowsNoDay() async {
    let behind = MindMapAllowanceStop(
      availableAt: .now.addingTimeInterval(-60), period: "rolling30Days", reason: .limitReached,
      resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [])
    await api.stopNewMaps(behind)
    await api.stopCreatingAll(behind)
    let store = makeStore(api: api)
    await store.list(goalId: "goal").load()

    await store.createAll(goalId: "goal")

    let calls = await api.calls
    XCTAssertEqual(calls.list, 2, "the list is read again after the answer")
    let shown = store.shownStop(goalId: "goal")
    XCTAssertNotNil(shown, "the offer's stop gates the page whatever this device's clock says")
    XCTAssertNil(shown?.limit(tier: .free).limit.availableAt, "no day can be told on this device")
  }

  /// The list's own stop, already past by this device's clock: it still gates the page, with no
  /// day, and the next read that allows a map lifts it.
  func testAListStopPastByThisClockGatesUntilAReadAllows() async {
    let behind = MindMapAllowanceStop(
      availableAt: .now.addingTimeInterval(-60), period: "rolling30Days", reason: .limitReached,
      resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [])
    await api.stopNewMaps(behind)
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()

    XCTAssertNotNil(store.shownStop(goalId: "goal"))
    XCTAssertNil(store.shownStop(goalId: "goal")?.limit(tier: .free).limit.availableAt)

    // Its day was past when it arrived, so no read is scheduled for it; the next read lifts it.
    await store.readOfferAgain(goalId: "goal", now: .now)
    var calls = await api.calls
    XCTAssertEqual(calls.list, 1)
    XCTAssertNotNil(store.shownStop(goalId: "goal"))

    await api.stopNewMaps(nil)
    await list.refresh()
    calls = await api.calls
    XCTAssertNil(store.shownStop(goalId: "goal"))
    XCTAssertEqual(calls.create + calls.createAll, 0, "no request but the reads")
  }

  /// A later read of the list that allows a map replaces the stop "Create all" wrote.
  func testALaterReadThatAllowsLiftsCreateAllsStop() async {
    let behind = MindMapAllowanceStop(
      availableAt: .now.addingTimeInterval(-60), period: "rolling30Days", reason: .limitReached,
      resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [])
    await api.stopNewMaps(behind)
    await api.stopCreatingAll(behind)
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await store.createAll(goalId: "goal")
    XCTAssertNotNil(store.shownStop(goalId: "goal"))

    await api.stopNewMaps(nil)
    await list.refresh()

    XCTAssertNil(list.value?.createOffer.stop)
    XCTAssertNil(store.shownStop(goalId: "goal"), "an allowed offer lifts the stop")
  }

  /// A row refused for the maps cap stops the page's other Creates too, since each
  /// would be refused; a later read of the list replaces it.
  func testARowRefusedForTheCapBecomesThePagesStop() async {
    let opens = Date.now.addingTimeInterval(3600)
    let limit = MindMapLimit(limit: .usedUp(tier: .free, availableAt: opens), resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [], request: .refused(limit))
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()

    await store.create(goalId: "goal", chapterId: "chapter")

    let stop = store.shownStop(goalId: "goal")
    XCTAssertEqual(stop?.availableAt, opens)
    XCTAssertFalse(stop?.isOver(at: .now) ?? true)

    await list.refresh()
    XCTAssertNil(store.shownStop(goalId: "goal"))
  }

  /// A row's own limits (its lessons, a short break) stop only that row.
  func testARowsOwnLimitDoesntStopThePage() async {
    for limit in [
      MindMapLimit(limit: .usedUp(tier: .free, availableAt: nil), resource: .lessons),
      MindMapLimit(limit: .slowDown(until: .now.addingTimeInterval(30)), resource: .mindMap),
    ] {
      let api = MindMapsAPIStub(server: .available, statuses: [], request: .refused(limit))
      let store = makeStore(api: api)
      await store.list(goalId: "goal").load()

      await store.create(goalId: "goal", chapterId: "chapter")

      XCTAssertNil(store.shownStop(goalId: "goal"), "\(limit)")
    }
  }

  func testCreatingAllReadsTheListAgainToShowWhatStarted() async {
    let api = MindMapsAPIStub(server: .available, statuses: [])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()

    await store.createAll(goalId: "goal")

    XCTAssertEqual(list.value?.chapters.first?.status, .drawing)
    XCTAssertNil(store.createAllFailures["goal"])
    XCTAssertFalse(store.creatingAll.contains("goal"))
  }

  func testAListReadOnItsWayWhenCreatingAllCantUndoIt() async {
    let api = MindMapsAPIStub(server: .available, statuses: [])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.holdNextList()
    let earlier = Task { await list.refresh() }
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingList)
    }

    let created = expectation(description: "Create all reads the list without the read before it")
    let creating = Task {
      await store.createAll(goalId: "goal")
      created.fulfill()
    }
    await fulfillment(of: [created], timeout: 5)
    await api.releaseList()
    await creating.value
    await earlier.value

    XCTAssertEqual(list.value?.chapters.first?.status, .drawing)
    XCTAssertNil(store.createAllFailures["goal"])
  }

  func testAMapReadBeforeCreatingAllReadsAgainOnceTheListSaysItStarted() async {
    let api = MindMapsAPIStub(server: .available, statuses: [])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    let map = store.map(goalId: "goal", chapterId: "chapter")
    await list.load()
    await map.load()

    await store.createAll(goalId: "goal")
    await map.load()

    XCTAssertEqual(map.value?.status, .drawing)
  }

  func testAMapReadOnItsWayWhenCreatingAllReadsAgainOnceTheListSaysItStarted() async {
    let api = MindMapsAPIStub(server: .available, statuses: [])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    let map = store.map(goalId: "goal", chapterId: "chapter")
    await list.load()
    await api.holdNextChapterRead()

    let firstRead = Task { await map.load() }
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingChapterRead)
    }

    await store.createAll(goalId: "goal")
    await api.releaseChapterRead()
    await firstRead.value
    await map.load()

    XCTAssertEqual(map.value?.status, .drawing)
  }

  func testCreatingAllThatDoesntReachTheServerSaysSo() async {
    let api = MindMapsAPIStub(server: .available, statuses: [])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.failCreateAll(1)

    await store.createAll(goalId: "goal")

    XCTAssertEqual(store.createAllFailures["goal"], .unreachable)
    XCTAssertEqual(list.value?.chapters.first?.status, .available)
  }

  func testCreatingAllWhoseReadFailsSaysTheServerWasntReached() async {
    let api = MindMapsAPIStub(server: .available, statuses: [])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.failLists(1)

    await store.createAll(goalId: "goal")

    let calls = await api.calls
    XCTAssertEqual(store.createAllFailures["goal"], .unreachable)
    XCTAssertEqual(calls.createAll, 1)
  }

  func testANewerReadOfTheListClearsTheCreateAllError() async {
    let api = MindMapsAPIStub(server: .available, statuses: [])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.failCreateAll(1)
    await store.createAll(goalId: "goal")
    XCTAssertEqual(store.createAllFailures["goal"], .unreachable)

    await list.refresh()

    XCTAssertNil(store.createAllFailures["goal"])
  }

  func testSavesNoLongerAvailableShowWhenNoChapterIsLeft() async {
    let gone = SavedMindMap(
      available: false, chapterId: nil, kind: .chapter, targetId: "gone", title: "Gone")
    let api = MindMapsAPIStub(server: .available, statuses: [])
    await api.answerLists(chapters: [], saved: [gone])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")

    await list.load()

    XCTAssertEqual(list.value?.saved, [gone])
  }

  func testTheListIsFollowedUntilNothingIsOnItsWay() async throws {
    let api = MindMapsAPIStub(server: .drawing, statuses: [.success(.ready)])
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    // The stub's list says what its status route last answered: the map is drawn meanwhile.
    _ = try await api.status(token: "", goalId: "goal", chapterId: "chapter")

    await store.followList(goalId: "goal")

    let calls = await api.calls
    XCTAssertEqual(list.value?.chapters.first?.status, .ready)
    XCTAssertEqual(calls.list, 2)
  }

  func testReviewDropsMissingMapsWithoutDroppingFailedReads() {
    let first = MindMapCard.chapter(chapterId: "first")
    let missing = MindMapCard.lesson(chapterId: "missing", lessonId: "one")
    let alsoMissing = MindMapCard.lesson(chapterId: "missing", lessonId: "two")
    let retry = MindMapCard.lesson(chapterId: "retry", lessonId: "three")
    let cards = [first, missing, alsoMissing, retry]
    let unavailable = MindMapDeck.unavailable(
      in: cards, lessons: ["missing": .failed(.notFound), "retry": .failed(.network)])

    let remaining = MindMapDeck.remaining(in: cards, afterDropping: unavailable, at: missing)
    XCTAssertEqual(remaining.cards, [first, retry])
    XCTAssertEqual(remaining.current, retry)
  }

  func testReviewKeepsItsMapOrFallsBackWhenTheLastMapDisappears() {
    let first = MindMapCard.lesson(chapterId: "first", lessonId: "one")
    let current = MindMapCard.lesson(chapterId: "current", lessonId: "two")
    let cards = [first, current]

    XCTAssertEqual(
      MindMapDeck.remaining(in: cards, afterDropping: [first], at: current).current, current)
    XCTAssertEqual(
      MindMapDeck.remaining(in: cards, afterDropping: [current], at: current).current, first)
    XCTAssertNil(MindMapDeck.remaining(in: cards, afterDropping: Set(cards), at: current).current)
  }

  func testAPlaceInADeckIsEachLearnersAndEachTabs() throws {
    let defaults = try XCTUnwrap(UserDefaults(suiteName: "MindMapPositionsTests"))
    defaults.removePersistentDomain(forName: "MindMapPositionsTests")
    let positions = MindMapPositions(defaults: defaults)
    let place = MindMapPosition(chapterId: "c2", key: MindMapKey(kind: .lesson, targetId: "l3"))

    positions.save(place, userId: "ana", goalId: "goal", source: .library(.lessons))

    XCTAssertEqual(
      positions.position(userId: "ana", goalId: "goal", source: .library(.lessons)), place)
    XCTAssertNil(positions.position(userId: "ana", goalId: "goal", source: .library(.saved)))
    XCTAssertNil(positions.position(userId: "bia", goalId: "goal", source: .library(.lessons)))
    XCTAssertNil(positions.position(userId: "ana", goalId: "other", source: .library(.lessons)))
  }

  func testARowOnlyRefusalCantEraseThePagesStop() async {
    let cap = MindMapLimit(
      limit: .usedUp(tier: .free, availableAt: .now.addingTimeInterval(3600)),
      resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [], request: .refused(cap))
    await api.offerTwoRows()
    let store = makeStore(api: api)
    await store.list(goalId: "goal").load()
    await api.holdRowOnlyRefusal()
    let older = Task { await store.create(goalId: "goal", chapterId: "older") }
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingRow)
    }
    await store.create(goalId: "goal", chapterId: "chapter")
    XCTAssertNotNil(store.shownStop(goalId: "goal"))
    await api.releaseRow()
    await older.value
    XCTAssertNotNil(
      store.shownStop(goalId: "goal"),
      "A pending row-only refusal must not erase another row's page-wide cap")
  }

  func testCreateAllsStopHoldsWhileItsOwnReadIsOnItsWay() async {
    let stop = MindMapAllowanceStop(
      availableAt: .now.addingTimeInterval(3600), period: "rolling30Days",
      reason: .limitReached, resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [])
    await api.stopCreatingAll(stop)
    await api.offerTwoRows()
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.holdNextList()
    let create = Task { await store.createAll(goalId: "goal") }
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingList)
    }
    XCTAssertEqual(
      store.shownStop(goalId: "goal"), stop,
      "The POST refusal must gate rows while its own follow-up is pending")
    await api.releaseList()
    await create.value
  }

  func testANewerReadThatAllowsWinsOverCreateAllsOlderRead() async {
    let stop = MindMapAllowanceStop(
      availableAt: .now.addingTimeInterval(-60), period: "rolling30Days",
      reason: .limitReached, resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [])
    await api.stopCreatingAll(stop)
    await api.offerTwoRows()
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.holdNextList()
    let create = Task { await store.createAll(goalId: "goal") }
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingList)
    }
    list.invalidate()
    await list.refresh()
    XCTAssertNil(list.value?.createOffer.stop)
    await api.releaseList()
    await create.value
    XCTAssertNil(list.value?.createOffer.stop)
    XCTAssertNil(
      store.shownStop(goalId: "goal"),
      "A later successful allowed read must not be masked when the old follow-up finishes")
  }

  func testAFailedReadKeepsTheStopUntilAReadComesThrough() async {
    let stop = MindMapAllowanceStop(
      availableAt: .now.addingTimeInterval(-60), period: "rolling30Days",
      reason: .limitReached, resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [])
    await api.stopCreatingAll(stop)
    await api.offerTwoRows()
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.failLists(1)
    await store.createAll(goalId: "goal")
    XCTAssertNotNil(store.shownStop(goalId: "goal"))
    await store.list(goalId: "other").load()
    XCTAssertNotNil(store.shownStop(goalId: "goal"))
    await list.refresh()
    XCTAssertNil(store.shownStop(goalId: "goal"))
  }

  func testARefusalDropsAnOlderReadAndALaterReadReplacesIt() async {
    let cap = MindMapLimit(limit: .usedUp(tier: .free, availableAt: nil), resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [], request: .refused(cap))
    await api.offerTwoRows()
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    await api.holdNextList()
    let older = Task { await list.refresh() }
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingList)
    }
    await store.create(goalId: "goal", chapterId: "chapter")
    XCTAssertEqual(list.value?.createOffer.stop, cap.pageStop)
    await api.releaseList()
    await older.value
    XCTAssertEqual(list.value?.createOffer.stop, cap.pageStop)
    await list.refresh()
    XCTAssertNil(list.value?.createOffer.stop)
  }

  func testAStopPastOnArrivalStartsNoRead() async {
    let stop = MindMapAllowanceStop(
      availableAt: .now.addingTimeInterval(-60), period: "rolling30Days",
      reason: .limitReached, resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [])
    await api.stopNewMaps(stop)
    let store = makeStore(api: api)
    await store.list(goalId: "goal").load()
    // MindMapCreateSection's initial task runs this branch for a past-on-arrival stop.
    let now = Date.now
    if store.shownStop(goalId: "goal")?.isOver(at: now) == true {
      await store.readOfferAgain(goalId: "goal", now: now)
    }
    let calls = await api.calls
    XCTAssertEqual(calls.list, 1, "A stop already past on arrival must not schedule an expiry read")
    XCTAssertEqual(calls.create + calls.createAll, 0)
  }

  func testAnEmptyListKeepsItsOfferStop() async {
    let stop = MindMapAllowanceStop(
      availableAt: nil, period: "rolling30Days", reason: .limitReached, resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [])
    await api.answerLists(chapters: [], saved: [])
    await api.stopNewMaps(stop)
    let store = makeStore(api: api)
    let list = store.list(goalId: "goal")
    await list.load()
    XCTAssertEqual(
      list.value?.createOffer.stop, stop, "The empty page must retain its stop to hide the promise")
    XCTAssertNotEqual(
      list.state, .empty, "The unconditional empty-page description must not be selected")
  }

  func testDoubleTapsStartOneRequestEach() async {
    let api = MindMapsAPIStub(server: .available, statuses: [])
    await api.offerTwoRows()
    let store = makeStore(api: api)
    await store.list(goalId: "goal").load()
    await api.holdRowOnlyRefusal()
    let row = Task { await store.create(goalId: "goal", chapterId: "chapter") }
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingRow)
    }
    await store.create(goalId: "goal", chapterId: "chapter")
    var calls = await api.calls
    XCTAssertEqual(calls.create, 1)
    await api.holdNextList()
    let bulk = Task { await store.createAll(goalId: "goal") }
    _ = try? await waitForTestCondition("Fixture state did not arrive") {
      await !(!api.isHoldingList)
    }
    await store.createAll(goalId: "goal")
    calls = await api.calls
    XCTAssertEqual(calls.createAll, 1)
    await api.releaseRow()
    await api.releaseList()
    await row.value
    await bulk.value
  }

  /// What stops the learner outranks what's in progress: with a map on its way under a stop, the
  /// line is the stop's notice (the map shows its progress on its own row), never both. The same
  /// for a stop a tap's refusal wrote while its read is out.
  func testAStopOutranksAMapOnItsWay() {
    let stop = MindMapAllowanceStop(
      availableAt: nil, period: "rolling30Days", reason: .limitReached, resource: .mindMap)
    let drawing = ChapterMindMap(
      chapterId: "drawing", image: nil, lessonsToWrite: 0, outline: nil, position: 1,
      saved: false, status: .drawing, subject: nil, title: "Drawn now")
    let maps = GoalMindMaps(
      chapters: [drawing], createOffer: MindMapCreateOffer(eligible: 1, startable: 0, stop: stop),
      firstTab: .chapters, lessonGroups: [], saved: [])

    let line = MindMapsCreateLine(
      maps: maps, stop: stop, canStart: false, unreachable: false, tier: .free)

    guard case .stopped(let limit) = line else {
      return XCTFail("Expected the stop's notice, got \(String(describing: line))")
    }

    XCTAssertEqual(limit, stop.limit(tier: .free))
    XCTAssertEqual(
      MindMapsCreateLine(
        maps: maps.stopped(by: stop), stop: stop, canStart: false, unreachable: false,
        tier: .free),
      line)
  }

  /// The web's `NotMadeLine` counts every map on its way: each row shows only a spinner, so the
  /// line says once that they're being made. A failed map has its own Try again instead.
  func testTheLineCountsEveryMapOnItsWay() {
    let failed = ChapterMindMap(
      chapterId: "failed-1", image: nil, lessonsToWrite: 0, outline: nil, position: 1,
      saved: false, status: .failed, subject: nil, title: "Failed")
    let writing = ChapterMindMap(
      chapterId: "writing-1", image: nil, lessonsToWrite: 2, outline: nil, position: 2,
      saved: false, status: .writingLessons, subject: nil, title: "Writing")
    let drawing = ChapterMindMap(
      chapterId: "drawing-1", image: nil, lessonsToWrite: 0, outline: nil, position: 3,
      saved: false, status: .drawing, subject: nil, title: "Drawing")
    let offer = MindMapCreateOffer(eligible: 1, startable: 1, stop: nil)

    func line(_ chapters: [ChapterMindMap]) -> MindMapsCreateLine? {
      MindMapsCreateLine(
        maps: GoalMindMaps(
          chapters: chapters, createOffer: offer, firstTab: .chapters, lessonGroups: [], saved: []),
        stop: nil, canStart: true, unreachable: false, tier: .free)
    }

    // The web: "1 on the way. You can leave while it's made."
    XCTAssertEqual(line([failed, writing]), .onTheWay(1))
    XCTAssertEqual(line([drawing]), .onTheWay(1))
    XCTAssertEqual(line([failed, writing, drawing]), .onTheWay(2))
  }

  /// As main's `needsAttention`: a map on its way, and one that didn't finish with its row's Try
  /// again, lead "No map yet".
  func testAMapOnItsWayOrOneThatDidntFinishNeedsAttention() {
    func map(_ status: ChapterMindMap.Status) -> ChapterMindMap {
      ChapterMindMap(
        chapterId: status.rawValue, image: nil, lessonsToWrite: 3, outline: nil, position: 1,
        saved: false, status: status, subject: nil, title: "Chapter")
    }

    XCTAssertTrue(map(.writingLessons).needsAttention)
    XCTAssertTrue(map(.drawing).needsAttention)
    XCTAssertTrue(map(.failed).needsAttention)
    XCTAssertFalse(map(.available).needsAttention)
  }

  /// As main's `orderNotMade`: maps on their way or failed, then chapters whose lessons are
  /// written, then chapters the learner finished a lesson in, then the rest; five show and the
  /// rest fold by subject, unless only a few more would.
  func testNotMadeShowsTheLikeliestFiveAndFoldsTheRestBySubject() {
    func map(
      _ id: String, lessons: Int = 2, status: ChapterMindMap.Status = .available,
      subject: String? = nil
    ) -> ChapterMindMap {
      ChapterMindMap(
        chapterId: id, image: nil, lessonsToWrite: lessons, outline: nil, position: 1,
        saved: false, status: status,
        subject: subject.map { ChapterMindMap.Subject(key: $0, name: $0.capitalized) }, title: id)
    }

    let few = (1...7).map { map("c\($0)") }
    XCTAssertEqual(NotMadeOrder(few, studied: []).next.map(\.chapterId), few.map(\.chapterId))
    XCTAssertTrue(NotMadeOrder(few, studied: []).restGroups.isEmpty)

    let chapters = [
      map("a"), map("b"), map("studied"), map("written", lessons: 0), map("c"),
      map("drawing", lessons: 0, status: .drawing), map("d"), map("e"),
    ]
    let order = NotMadeOrder(chapters, studied: ["studied"])

    XCTAssertEqual(order.next.map(\.chapterId), ["drawing", "written", "studied", "a", "b"])
    XCTAssertEqual(order.restGroups.map(\.name), [nil])
    XCTAssertEqual(order.restGroups.first?.chapters.map(\.chapterId), ["c", "d", "e"])

    let subjects = (1...9).map { map("s\($0)", subject: $0 <= 6 ? "general" : "organic") }
    let folded = NotMadeOrder(subjects, studied: [])

    XCTAssertEqual(folded.restGroups.map(\.name), ["General", "Organic"])
    XCTAssertEqual(folded.restGroups.map(\.chapters.count), [1, 3])
  }

  /// A list with no chapters keeps its stop, so the page itself reads it again at the stop's
  /// day, whichever tab is shown, as main's `useReadWhenOfferOpens` does.
  func testAnEmptyStoppedListReadsAgainAtItsStop() async throws {
    let stop = MindMapAllowanceStop(
      availableAt: .now.addingTimeInterval(0.5), period: "rolling30Days",
      reason: .limitReached, resource: .mindMap)
    let api = MindMapsAPIStub(server: .available, statuses: [])
    await api.answerLists(chapters: [], saved: [])
    await api.stopNewMaps(stop)
    let session = SessionStore.preview(account: .mindMapsTestAccount)
    let cache = AppCache(session: session)
    let store = MindMapsStore(api: api, cache: cache, drawingPoll: .zero, writingPoll: .zero)
    let learner = LearnerSummaryStore(api: OneGoalSummaryStub(), cache: cache)
    await learner.summary.load()
    await store.list(goalId: "goal").load()

    try show(
      MindMapsScreen()
        .environment(store)
        .environment(learner)
        .environment(session)
        .environment(AppRouter())
        .zoonkStyles())

    try await waitForTestCondition("The stop did not trigger the list read") {
      await api.calls.list == 2
    }

    let calls = await api.calls
    XCTAssertEqual(calls.list, 2, "The page reads the list again once, at the stop's day")
  }

  private static let chapterKey = MindMapKey(kind: .chapter, targetId: "chapter")
  private static let chapterTarget = SaveTarget(
    key: chapterKey, title: "Chapter", chapterId: "chapter")

  private func makeStore(api: MindMapsAPIStub) -> MindMapsStore {
    MindMapsStore(
      api: api, cache: AppCache(session: .preview(account: .mindMapsTestAccount)),
      drawingPoll: .zero, writingPoll: .zero)
  }
}

/// A server whose reads agree: the list shows the status its status route last answered. The last
/// status answers every read after it.
private actor MindMapsAPIStub: MindMapsAPIClient {
  private var offerCount = 0
  func offerTwoRows() {
    offerCount = 2
    answered = (
      [
        chapter,
        ChapterMindMap(
          chapterId: "older", image: nil, lessonsToWrite: 0, outline: nil, position: 2,
          saved: false, status: .available, subject: nil, title: "Other chapter"),
      ], []
    )
  }
  private var heldRow: TestContinuation<Void>?
  private var holdsRow = false
  var isHoldingRow: Bool { heldRow != nil }
  func holdRowOnlyRefusal() { holdsRow = true }
  func releaseRow() {
    heldRow?.resume()
    heldRow = nil
  }
  private var stop: MindMapAllowanceStop?
  private var createAllStop: MindMapAllowanceStop?
  struct Calls {
    var create = 0
    var createAll = 0
    var list = 0
    var saves: [Bool] = []
    var saveTokens: [String] = []
    var status = 0
  }

  private(set) var calls = Calls()
  private var server: ChapterMindMap.Status
  private var statuses: [Result<ChapterMindMap.Status, APIError>]
  private let request: MindMapRequest
  private let startsAs: ChapterMindMap.Status?
  private var holdsFirstStatus: Bool
  private var held: TestContinuation<Void>?
  /// The next list read answers with what the server had when it was asked, once released.
  private var holdsNextList = false
  private var heldList: TestContinuation<Void>?
  private var listFailures = 0
  private var saved = false
  private var saveFailures = 0
  private var holdsNextSave = false
  private var heldSave: TestContinuation<Void>?
  /// The next read of a chapter's map or lesson maps answers with what the server had when it was
  /// asked, once released.
  private var holdsNextChapterRead = false
  private var heldChapterRead: TestContinuation<Void>?
  private var createAllFailures = 0
  private var answered: (chapters: [ChapterMindMap], saved: [SavedMindMap])?
  /// The chapter's written lessons, every one open.
  private var lessonIds: [String]

  init(
    server: ChapterMindMap.Status, statuses: [Result<ChapterMindMap.Status, APIError>],
    request: MindMapRequest = .read, startsAs: ChapterMindMap.Status? = nil,
    holdsFirstStatus: Bool = false, lessonIds: [String] = []
  ) {
    self.server = server
    self.statuses = statuses
    self.request = request
    self.startsAs = startsAs
    self.holdsFirstStatus = holdsFirstStatus
    self.lessonIds = lessonIds
  }

  var isHolding: Bool { held != nil }

  func release() {
    held?.resume()
    held = nil
  }

  func failLists(_ count: Int) {
    listFailures = count
  }

  var isHoldingList: Bool { heldList != nil }

  func holdNextList() {
    holdsNextList = true
  }

  func releaseList() {
    heldList?.resume()
    heldList = nil
  }

  func failSaves(_ count: Int) {
    saveFailures = count
  }

  func answerLists(chapters: [ChapterMindMap], saved: [SavedMindMap]) {
    answered = (chapters, saved)
  }

  func stopNewMaps(_ stop: MindMapAllowanceStop?) {
    self.stop = stop
  }

  /// "Create all" starts nothing and answers with this stop.
  func stopCreatingAll(_ stop: MindMapAllowanceStop?) {
    createAllStop = stop
  }

  func failCreateAll(_ count: Int) {
    createAllFailures = count
  }

  func writeLessons(_ ids: [String]) {
    lessonIds = ids
  }

  var isHoldingSave: Bool { heldSave != nil }

  var isHoldingChapterRead: Bool { heldChapterRead != nil }

  func holdNextChapterRead() {
    holdsNextChapterRead = true
  }

  func releaseChapterRead() {
    heldChapterRead?.resume()
    heldChapterRead = nil
  }

  func holdNextSave() {
    holdsNextSave = true
  }

  func releaseSave() {
    heldSave?.resume()
    heldSave = nil
  }

  func list(token: String, goalId: String) async throws -> GoalMindMaps {
    calls.list += 1
    let read = GoalMindMaps(
      chapters: answered?.chapters ?? [chapter],
      createOffer: MindMapCreateOffer(
        eligible: offerCount, startable: stop == nil ? offerCount : 0, stop: stop),
      firstTab: .chapters,
      lessonGroups: lessonIds.isEmpty
        ? []
        : [
          LessonMapGroup(
            chapterId: "chapter", count: lessonIds.count, lessonIds: lessonIds)
        ],
      saved: answered?.saved
        ?? (saved
          ? [
            SavedMindMap(
              available: true, chapterId: "chapter", kind: .chapter, targetId: "chapter",
              title: "Chapter")
          ] : []))

    if holdsNextList {
      holdsNextList = false
      await withTestVoidContinuation { heldList = $0 }
    }

    if listFailures > 0 {
      listFailures -= 1
      throw APIError.network
    }

    return read
  }

  func lessonMaps(token: String, goalId: String, chapterId: String) async throws
    -> ChapterLessonMaps
  {
    let written = lessonIds
    await holdChapterRead()

    return ChapterLessonMaps(
      chapter: .init(id: chapterId, position: 1, title: "Chapter"),
      lessons: written.enumerated().map { index, id in
        .init(
          lessonId: id, map: emptyLessonMap, position: index + 1, saved: false, title: id)
      })
  }

  func save(token: String, goalId: String, key: MindMapKey, saved: Bool) async throws -> Bool {
    calls.saves.append(saved)
    calls.saveTokens.append(token)
    let fails = saveFailures > 0

    if fails {
      saveFailures -= 1
    }

    if holdsNextSave {
      holdsNextSave = false
      await withTestVoidContinuation { heldSave = $0 }
    }

    if fails {
      throw APIError.network
    }

    self.saved = saved
    return saved
  }

  func createAll(token: String, goalId: String) async throws -> MindMapAllowanceStop? {
    calls.createAll += 1

    if createAllFailures > 0 {
      createAllFailures -= 1
      throw APIError.network
    }

    if let createAllStop {
      return createAllStop
    }

    server = .drawing
    return nil
  }

  func map(token: String, goalId: String, chapterId: String) async throws -> ChapterMindMap {
    let read = chapter
    await holdChapterRead()
    return read
  }

  func status(token: String, goalId: String, chapterId: String) async throws
    -> ChapterMindMap.Status
  {
    calls.status += 1

    if holdsFirstStatus {
      holdsFirstStatus = false
      await withTestVoidContinuation { held = $0 }
    }

    let next = statuses.count > 1 ? statuses.removeFirst() : statuses.first ?? .success(server)
    let status = try next.get()
    server = status
    return status
  }

  func create(token: String, goalId: String, chapterId: String) async throws -> MindMapRequest {
    calls.create += 1
    if holdsRow {
      holdsRow = false
      await withTestVoidContinuation { heldRow = $0 }
      return .refused(
        MindMapLimit(limit: .slowDown(until: .now.addingTimeInterval(30)), resource: .mindMap))
    }

    if let startsAs {
      server = startsAs
    }

    return request
  }

  private func holdChapterRead() async {
    if holdsNextChapterRead {
      holdsNextChapterRead = false
      await withTestVoidContinuation { heldChapterRead = $0 }
    }
  }

  private var chapter: ChapterMindMap {
    ChapterMindMap(
      chapterId: "chapter", image: nil, lessonsToWrite: 0, outline: nil, position: 1,
      saved: saved, status: server, subject: nil, title: "Chapter")
  }
}

extension CurrentAccount {
  fileprivate static let mindMapsTestAccount = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false),
      subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test",
      id: "mind-maps-test-user",
      image: nil,
      name: "Learner",
      username: "learner"))
}

private let emptyLessonMap = try! JSONDecoder().decode(
  LessonSummary.self, from: Data(#"{"shape":"hub","ideas":[]}"#.utf8))

/// One goal, "goal", which the Mind maps page shows.
private struct OneGoalSummaryStub: LearnerSummaryAPIClient {
  func getSummary(token: String) async throws -> LearnerSummary {
    LearnerSummary(
      activeGoalID: "goal",
      analytics: LearnerAnalytics(
        disabled: false, goalKind: nil, plan: "free", planPhase: nil, usageDataSharing: nil,
        username: nil),
      buddy: BuddyLook(), buddyName: nil,
      goals: [
        LearnerGoal(
          dailyMinutes: 15, id: "goal", kind: .learn, language: "en", status: .active,
          targetDate: nil, displayName: "Finance", title: "Finance")
      ],
      identity: LearnerIdentity(isAnonymous: false, signedInAt: .now, userID: "learner"),
      level: nil, nextChangeAt: .distantFuture,
      places: LearnerPlaces(
        certificates: false, completedLessons: false, exam: false, mindMaps: true,
        readyMistakes: 0, savedLessons: false, speaking: false),
      readAt: .now, tier: .free, timeZone: "America/Sao_Paulo", todayBlocksLeft: nil)
  }

  func switchGoal(token: String, goalID: String) async throws {}
  func setTargetRegion(token: String, goalID: String, region: String?) async throws -> Bool {
    true
  }
  func setContentCountry(token: String, goalID: String, country: String?) async throws
    -> ContentCountryChange
  {
    .notOffered
  }
  func retryRebuild(token: String, goalID: String) async throws {}
  func setAudience(token: String, goalID: String, audience: String) async throws {}
}
