import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class TodayStoreTests: XCTestCase {
  func testFutureDayStateKeepsTheRestOfTodayReadable() throws {
    let session = dayJSON(
      blocks: [], nextPosition: nil, id: nil, emptyDay: nil, localDate: "2026-10-28",
      goalID: "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d00", state: "future",
      missions:
        #"[{"done":0,"kind":"future","status":"todo","opens":{"kind":"listening"},"total":1},{"done":0,"kind":"review","status":"todo","opens":{"kind":"listening"},"total":1}]"#
    )
    let futureSession = session.replacingOccurrences(
      of: #""status":"unstarted""#, with: #""status":"archived""#)
    let wire = try decodeToday(session: futureSession)
    let today: TodayView = try StudyJSON.recode(wire)

    XCTAssertEqual(today.session.state, .unrecognized)
    XCTAssertEqual(today.session.status, .unrecognized)
    XCTAssertNil(today.progress)
    XCTAssertNil(today.session.missions.first?.opens)
    XCTAssertEqual(today.session.localDate, "2026-10-28")
    XCTAssertEqual(today.session.missions.map(\.kind), [.review])
  }

  func testSavedTodayAcceptsAdditiveFieldsInItsResponseAndMission() throws {
    let id = "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d00"
    let session = dayJSON(
      blocks: [], nextPosition: nil, id: id, emptyDay: nil, localDate: "2026-10-28",
      goalID: id, state: "underway",
      missions:
        #"[{"done":0,"kind":"review","status":"todo","opens":{"kind":"pronunciation","hint":"new"},"total":1}]"#
    )
    let wire = try decodeToday(
      session: session, extraFields: #","nextLevel":2"#)
    let today: TodayView = try StudyJSON.recode(wire)

    XCTAssertEqual(today.session.id, id)
    XCTAssertEqual(today.session.missions.first?.opens?.kind, "pronunciation")
  }

  func testSavedTodayRejectsAMissingOrMistypedSessionId() {
    let id = "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d00"
    let session = dayJSON(
      blocks: [], nextPosition: nil, id: nil, emptyDay: nil, localDate: "2026-10-28",
      goalID: id, state: "underway")
    XCTAssertThrowsError(
      try decodeToday(
        session: session.replacingOccurrences(
          of: #""status":"unstarted""#, with: #""status":"active""#)))
    XCTAssertThrowsError(
      try decodeToday(
        session: session.replacingOccurrences(
          of: #""status":"unstarted""#, with: #""status":"paused","id":3"#)))
  }

  func testAnAdditiveIdDoesNotTurnAPreviewIntoASavedDay() throws {
    let id = "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d00"
    let session = dayJSON(
      blocks: [], nextPosition: nil, id: nil, emptyDay: nil, localDate: "2026-10-28",
      goalID: id, state: "underway")
    let wire = try decodeToday(
      session: session.replacingOccurrences(
        of: #""status":"unstarted""#, with: #""status":"unstarted","id":"preview""#))
    let today: TodayView = try StudyJSON.recode(wire)

    XCTAssertEqual(today.session.status, .unstarted)
    XCTAssertNil(today.session.id)
  }

  func testKnownMissionRejectsAMistypedTargetInsteadOfBecomingUnknown() {
    XCTAssertThrowsError(
      try decode(#"{"kind":"block","blockId":3,"hint":"new"}"#)
        as Components.Schemas.StudyMissionOpens)
  }

  func testMalformedKnownMissionStillFailsDecoding() {
    let session = dayJSON(
      blocks: [], nextPosition: nil, id: nil, emptyDay: nil, localDate: "2026-10-28",
      goalID: "goal", state: "underway",
      missions: #"[{"done":0,"kind":"review","status":"todo","total":"invalid"}]"#)
    XCTAssertThrowsError(try decode(session) as StudyDay) { error in
      guard case DecodingError.typeMismatch(_, let context) = error else {
        return XCTFail("Expected a type mismatch for the mission total")
      }
      XCTAssertEqual(context.codingPath.last?.stringValue, "total")
    }
  }

  func testReservedLessonTimeUsesTheServersRemainingMinutes() throws {
    let session = try timedDay(left: 240, coming: true, estimates: [61])

    XCTAssertEqual(session.minutes.left, 240)
    XCTAssertEqual(session.blocks.map(\.estimatedMinutes), [61])
    XCTAssertEqual(session.daySegments.count, 2)
    XCTAssertEqual(
      session.daySegments.last?.mark, .ahead, "Reserved lessons take one equal ahead part")
  }

  func testASkippedBlockIsNeitherDoneNorCountedNorDrawn() throws {
    var session = try timedDay(left: 30, coming: false, estimates: [8, 8, 8])
    session.blocks[0].status = .completed
    session.blocks[1].status = .skipped

    XCTAssertEqual(session.sessionBar, SessionBar(completed: 1, total: 2))
    XCTAssertEqual(session.daySegments.count, 2)
    XCTAssertEqual(session.daySegments.first?.mark, .done)
  }

  func testPuttingABlockBackUsesItsRevisionAndShowsTheRereadDay() async throws {
    let skipped = try skipBlock(status: "skipped", id: "b1", skip: "putBack", revision: "r1")
    let pending = try skipBlock(status: "pending", id: "b1", skip: "offer", revision: "r2")
    let gone = try today(
      session: day(blocks: [skipped], nextPosition: nil, id: "s1", state: "ahead"))
    let returned = try today(session: day(blocks: [pending], nextPosition: 0, id: "s1"))
    let api = StudyAPIStub(today: .day(gone))
    let store = TodayStore(api: api, cache: signedInCache())

    await store.today.load()
    XCTAssertEqual(store.day?.hasOnlySkippedBlocks, true)
    XCTAssertTrue(gone.session.daySegments.isEmpty)
    let request = try XCTUnwrap(
      StudySkipRequest(skipped, on: gone.session, goalID: gone.goal.id, timeZone: "UTC"))
    await api.answerSkip(.applied, with: .day(returned))

    guard case .done(let response) = await store.setBlockSkipped(request) else {
      return XCTFail("Expected put back to apply")
    }

    XCTAssertEqual(response.status, .applied)
    let sent = await api.skipRequests
    XCTAssertEqual(sent, [request])
    XCTAssertEqual(sent.first?.target, .block("b1"))
    XCTAssertEqual(sent.first?.skipRevision, "r1")
    XCTAssertEqual(sent.first?.skipped, false)
    XCTAssertEqual(sent.first?.timeZone, "UTC")
    XCTAssertEqual(store.day?.hasOnlySkippedBlocks, false)
    XCTAssertEqual(store.day?.session.nextBlock?.skip, .offer)
    XCTAssertEqual(store.day?.session.nextBlock?.skipRevision, "r2")
  }

  func testAChangedUnopenedBlockRereadsAndKeepsTheNewOffer() async throws {
    let pending = try skipBlock(status: "pending", id: nil, skip: "offer")
    let replaced = try skipBlock(status: "pending", id: "b2", skip: "offer", revision: "r2")
    let held = try today(session: day(blocks: [pending], nextPosition: 0))
    let latest = try today(session: day(blocks: [replaced], nextPosition: 0, id: "s2"))
    let api = StudyAPIStub(today: .day(held))
    let store = TodayStore(api: api, cache: signedInCache())

    await store.today.load()
    let request = try XCTUnwrap(
      StudySkipRequest(pending, on: held.session, goalID: held.goal.id, timeZone: "UTC"))
    await api.answerSkip(.changed, with: .day(latest))

    guard case .done(let response) = await store.setBlockSkipped(request) else {
      return XCTFail("Expected the server's changed result")
    }

    XCTAssertFalse(response.removedBlock)
    let sent = await api.skipRequests
    XCTAssertEqual(sent.first?.target, .ref(DayBlockRef(pending)))
    XCTAssertEqual(sent.first?.goalID, "g1")
    XCTAssertEqual(sent.first?.shownDate, "2026-10-28")
    XCTAssertEqual(sent.first?.skipped, true)
    XCTAssertNil(sent.first?.skipRevision)
    let encoded = try JSONEncoder().encode(request)
    let body = try XCTUnwrap(JSONSerialization.jsonObject(with: encoded) as? [String: Any])
    let target = try XCTUnwrap(body["target"] as? [String: Any])
    let ref = try XCTUnwrap(target["ref"] as? [String: Any])
    XCTAssertEqual(target["kind"] as? String, "ref")
    XCTAssertTrue(ref["planItemKey"] is NSNull)
    XCTAssertEqual(store.day?.session.nextBlock?.id, "b2")
    XCTAssertEqual(store.day?.session.nextBlock?.skip, .offer)
  }

  func testFailedSkipKeepsTheOfferForRetry() async throws {
    let pending = try skipBlock(status: "pending", id: "b1", skip: "offer", revision: "r1")
    let skipped = try skipBlock(status: "skipped", id: "b1", skip: "putBack", revision: "r2")
    let before = try today(session: day(blocks: [pending], nextPosition: 0, id: "s1"))
    let after = try today(session: day(blocks: [skipped], nextPosition: nil, id: "s1"))
    let api = StudyAPIStub(today: .day(before))
    let store = TodayStore(api: api, cache: signedInCache())

    await store.today.load()
    let request = try XCTUnwrap(
      StudySkipRequest(pending, on: before.session, goalID: before.goal.id, timeZone: "UTC"))
    guard case .failed(.unavailable) = await store.setBlockSkipped(request) else {
      return XCTFail("Expected a failed save")
    }
    XCTAssertEqual(store.freshDay?.session.nextBlock?.skip, .offer)
    XCTAssertEqual(store.freshDay?.session.nextBlock?.skipRevision, "r1")

    await api.answerSkip(.applied, with: .day(after))
    guard case .done = await store.setBlockSkipped(request) else {
      return XCTFail("Expected the retry to save")
    }
    XCTAssertEqual(store.day?.session.blocks.first?.skip, .putBack)
  }

  func testExtraWorkNeverLowersTheDaysCountMeterOrTimeLeft() throws {
    var session = try timedDay(left: 0, coming: false, estimates: [8, 8, 9], extras: [2])
    session.blocks[0].status = .completed
    session.blocks[1].status = .completed

    XCTAssertEqual(session.sessionBar, SessionBar(completed: 2, total: 2))
    XCTAssertEqual(session.daySegments.map(\.mark), [.done, .done])
    XCTAssertEqual(session.foldedMinutes(showing: []), 9, "A hidden extra keeps its own time")
  }

  func testFinishingTheDaysLastBlockMarksItDoneWhileAnExtraIsNext() throws {
    let session = try day(
      blocks: [
        block(position: 0, kind: "learn", id: "b0", lessonID: "l0"),
        block(position: 1, id: "b1"),
      ],
      nextPosition: 0, id: "s1")
    let lesson = blockJSON(
      position: 0, kind: "learn", status: "completed", id: "b0", lessonID: "l0", planItemID: nil,
      checkpoint: nil)
    let extra = blockJSON(
      position: 1, kind: "practice", status: "pending", id: "b1", lessonID: nil, planItemID: nil,
      checkpoint: nil
    )
    .replacingOccurrences(of: "\"extra\":false", with: "\"extra\":true")
    let moment: BlockMoment = try decode(
      """
      {"blockId":"b0","brainPower":10,"ceremony":null,"certificates":[],
      "blocks":[\(lesson),\(extra)],
      "dayProgress":{"catchUp":null,"lead":"complete","lessonsComing":false,"percent":100},
      "sessionBar":{"completed":1,"total":1},"sessionId":"s1","localDate":"2026-09-30","goalId":null,
      "finishedChapterId":null,"alternativePosition":null,"held":null,"deferredLessonsCount":0,
      "minutes":{"dailyGoal":30,"done":10,"left":0,"planned":30},
      "next":{"block":\(extra),"opensInPlayer":false,"target":{"kind":"block","blockId":"b1"}},
      "completedMissions":[],"correct":1,"fullMeal":{"bonus":0,"paid":false},"missions":[],
      "nextBlockId":"b1","reached":null,"sessionCompleted":false,"total":1}
      """)

    let finished = session.finishing(moment)

    XCTAssertEqual(finished.state, .done)
    XCTAssertEqual(finished.nextBlock?.id, "b1")
    XCTAssertEqual(moment.upNext?.id, "b1", "The lesson end's Continue opens the extra")
  }

  func testACompletionHoldingTheNextLessonKeepsItsCapAndFreeStepOnTheDay() throws {
    let session = try day(
      blocks: [
        block(position: 0, id: "b0"),
        block(position: 1, kind: "learn", id: "b1", lessonID: "l1"),
        block(position: 2, id: "b2"),
      ],
      nextPosition: 0, id: "s1")
    let moment = try heldPracticeCompletion()

    let finished = session.finishing(moment)

    XCTAssertEqual(finished.nextBlock?.id, "b1")
    XCTAssertEqual(finished.held?.helpLimit, .limitReached(period: .day, tier: .free))
    XCTAssertEqual(finished.alternative?.id, "b2", "Up next offers the step that stays free")
  }

  func testGoingOnAfterStoppingFromUpNextShowsTheDayNotTheStoryAgain() throws {
    let playback = SessionPlayback()
    playback.finish(try heldPracticeCompletion())

    playback.stop(sessionID: "s1")
    playback.resume(sessionID: "s1")

    XCTAssertNil(playback.moment)
    XCTAssertNil(playback.stoppedSessionID)
  }

  func testTheStoryEndsOnTheLatestReadAfterAnotherDeviceFinishesTheDay() throws {
    let playback = SessionPlayback()
    playback.finish(try heldPracticeCompletion())
    XCTAssertEqual(playback.moment?.sessionCompleted, false)

    let finished = try day(blocks: [], nextPosition: nil, id: "s1")
    XCTAssertEqual(SessionStoryEnding(.loaded(finished)), .dayEnd)
  }

  func testAStoryCanRetryAFailedSessionRead() {
    XCTAssertEqual(SessionStoryEnding(.loading), .waiting)
    XCTAssertEqual(SessionStoryEnding(.failed(.network)), .failed)
  }

  func testTheStorySkipsUpNextOnlyForStopsWithTheirOwnStartScreen() {
    for screen in [StudyBlock.Screen.challenge, .essay, .pattern] {
      XCTAssertTrue(screen.hasOwnStartScreen, screen.rawValue)
    }

    for screen in [StudyBlock.Screen.lesson, .mistakesPractice, .session, .unknown] {
      XCTAssertFalse(screen.hasOwnStartScreen, screen.rawValue)
    }
  }

  func testTodayCapsTheHeldNextLessonEvenWhenAWaitingCheckpointFollows() throws {
    let lesson = try block(position: 0, kind: "learn", id: "b0", lessonID: "l0")
    let checkpoint: StudyBlock = try decode(
      blockJSON(
        position: 1, kind: "checkpoint", status: "pending", id: "b1", lessonID: nil,
        planItemID: nil, checkpoint: nil
      ).replacingOccurrences(of: #""waitReason":null"#, with: #""waitReason":"lessons""#))
    var session = try day(blocks: [lesson], nextPosition: 0, id: "s1")
    session.blocks.append(checkpoint)
    session.held = StudyNextHold(
      limit: .init(availableAt: nil, period: "rolling30Days", tier: .free))

    XCTAssertEqual(try today(session: session, allowance: cappedLessons).cappedPositions, [0])
  }

  func testTodayKeepsAnAlreadyClaimedNextLessonOpenWithoutAHold() throws {
    let session = try day(
      blocks: [
        block(position: 0, kind: "learn", id: "b0", lessonID: "l0"),
        block(position: 1, kind: "learn", id: "b1", lessonID: "l1"),
      ],
      nextPosition: 0, id: "s1")

    XCTAssertEqual(try today(session: session, allowance: cappedLessons).cappedPositions, [1])
  }

  private var cappedLessons: LearnerAllowance {
    LearnerAllowance(
      tier: "free",
      items: [
        .init(
          kind: "lessonStart", remaining: 0, dailyLimit: nil, rollingLimit: 20, totalLimit: nil,
          usedToday: 0, usedLast30Days: 20, usedTotal: 20, availableAt: nil)
      ])
  }

  func testTheLastLessonKeepsItsEarnedTestOutOnTheLastBeat() throws {
    let earned = try moment(blockID: "b0", nextBlockID: nil, testOutChapterID: "c1")
    let ending = SessionStoryContinuation(moment: earned, next: nil)

    XCTAssertEqual(ending, .dayEnd)
    XCTAssertEqual(ending.lastTestOutChapter(for: earned), "c1")
  }

  func testTheStoryKeepsItsEarnedTestOutBeforeATaskWithItsOwnStart() throws {
    let earned = try moment(blockID: "b0", nextBlockID: "b1", testOutChapterID: "c1")

    for screen in [StudyBlock.Screen.challenge, .essay, .pattern] {
      let next = try storyNextBlock(screen)
      let ending = SessionStoryContinuation(moment: earned, next: next)

      XCTAssertEqual(ending, .ownStart(next))
      XCTAssertEqual(ending.lastTestOutChapter(for: earned), "c1", screen.rawValue)
    }
  }

  func testTheLastBeatAddsNoTestOutWithoutAnOfferOrWhenUpNextHoldsIt() throws {
    let final = try moment(blockID: "b0", nextBlockID: nil)
    XCTAssertNil(SessionStoryContinuation(moment: final, next: nil).lastTestOutChapter(for: final))

    let ongoing = try moment(blockID: "b0", nextBlockID: "b1")
    let challenge = try storyNextBlock(.challenge)
    let ending = SessionStoryContinuation(moment: ongoing, next: challenge)
    XCTAssertEqual(ending, .ownStart(challenge))
    XCTAssertNil(ending.lastTestOutChapter(for: ongoing))

    let earned = try moment(blockID: "b0", nextBlockID: "b1", testOutChapterID: "c1")
    let upNext = SessionStoryContinuation(moment: earned, next: try storyNextBlock(.lesson))
    XCTAssertEqual(upNext, .upNext)
    XCTAssertEqual(earned.testChapterID, "c1")
    XCTAssertNil(upNext.lastTestOutChapter(for: earned))
  }

  func testADuelStoryHasAnUpNextStepOnlyWhenTheDayHasOneForIt() throws {
    let continuing = try moment(blockID: "b0", nextBlockID: "b1")
    XCTAssertTrue(SessionStoryContinuation.hasUpNextAfterDuel(continuing))

    let done = try moment(blockID: "b0", nextBlockID: nil)
    XCTAssertFalse(SessionStoryContinuation.hasUpNextAfterDuel(done))
  }

  private func storyNextBlock(_ screen: StudyBlock.Screen) throws -> StudyBlock {
    try decode(
      blockJSON(
        position: 1, kind: "practice", status: "pending", id: "b1", lessonID: nil, planItemID: nil,
        checkpoint: nil
      ).replacingOccurrences(of: #""screen":"session""#, with: #""screen":"\#(screen.rawValue)""#))
  }

  func testALessonStoryKeepsItsSoundsPreferenceOnlyForThatLesson() throws {
    let moment = try heldPracticeCompletion()
    let playback = SessionPlayback()
    playback.finish(lesson: moment, beats: moment.storyBeats, soundsEnabled: false)

    XCTAssertEqual(playback.lessonStory?.soundsEnabled, false)
    playback.finish(moment)
    XCTAssertNil(playback.lessonStory)
  }

  func testAWeekDayFillsByItsListNeverByMinutes() throws {
    func day(completed: Int, total: Int, hitGoal: Bool, minutes: Int) throws -> StudyWeek.Day {
      try decode(
        """
        {"completed":\(completed),"date":"2026-11-20","goalMinutes":25,"hitGoal":\(hitGoal),
        "isToday":false,"kind":"study","minutes":\(minutes),"studied":\(minutes > 0),
        "total":\(total)}
        """)
    }

    XCTAssertEqual(try day(completed: 1, total: 4, hitGoal: false, minutes: 90).share, 0.25)
    XCTAssertEqual(try day(completed: 0, total: 0, hitGoal: false, minutes: 40).share, 0)
    XCTAssertEqual(try day(completed: 2, total: 3, hitGoal: true, minutes: 5).share, 1)
  }

  func testOnlyLessonsBeingWrittenOrAwaitingPreparationGetAReservedSegment() throws {
    for (coming, preparing) in [(false, false), (true, false), (false, true), (true, true)] {
      let session = try timedDay(
        left: 61.5, coming: coming, preparing: preparing, estimates: [61])
      XCTAssertEqual(session.daySegments.count, coming || preparing ? 2 : 1)
      XCTAssertEqual(session.showsDayProgress, coming || preparing)
    }

    let fullyListed = try timedDay(left: 61, coming: true, estimates: [61])
    XCTAssertFalse(fullyListed.showsDayProgress)
    let overListed = try timedDay(left: 60, coming: true, estimates: [61])
    XCTAssertFalse(overListed.showsDayProgress)
  }

  func testAWaitingDayHasNoMeterBeforeAnyLessonIsListed() throws {
    let session = try timedDay(left: 240, coming: true, estimates: [], state: "waiting")

    XCTAssertEqual(session.minutes.left, 240)
    XCTAssertFalse(session.showsDayProgress)
  }

  func testFoldedTimeIncludesReservedMinutesAndOnlySubtractsUnfinishedShownRows() throws {
    var session = try timedDay(left: 240.5, coming: true, estimates: [8, 8, 8, 8, 8, 8, 13])
    session.blocks[0].status = .completed

    XCTAssertEqual(session.foldedMinutes(showing: Array(session.blocks.prefix(3))), 224.5)
    XCTAssertEqual(session.foldedMinutes(showing: []), 240.5)
    session.minutes = .init(dailyGoal: 240, done: 8, left: 1, planned: 240)
    XCTAssertEqual(session.foldedMinutes(showing: Array(session.blocks.prefix(3))), 0)
  }

  func testWrittenLessonNavigatesWithoutOpeningRequest() async throws {
    let json = blockJSON(
      position: 0, kind: "learn", status: "pending", id: "b1", lessonID: "l1", planItemID: nil,
      checkpoint: nil
    )
    .replacingOccurrences(of: "\"opensInPlayer\":false", with: "\"opensInPlayer\":true")
    let lesson: StudyBlock = try decode(json)
    let view = try today(session: day(blocks: [lesson], nextPosition: 0, id: "s1"))
    let api = StudyAPIStub()
    let store = TodayStore(api: api, cache: signedInCache())
    for tap in [StudyTap.next, .block] {
      let result = await store.open(lesson, as: tap, in: view).destination
      XCTAssertEqual(result, .instantLesson(lessonID: "l1", sessionID: "s1", opening: .block("b1")))
    }
    let requests = await api.openedBlocks
    XCTAssertTrue(requests.isEmpty)
  }

  func testAWrittenLessonThatOpensTheDayShowsItsSessionOnTheSessionScreen() async throws {
    let json = blockJSON(
      position: 0, kind: "learn", status: "pending", id: nil, lessonID: "l1", planItemID: nil,
      checkpoint: nil
    )
    .replacingOccurrences(of: "\"opensInPlayer\":false", with: "\"opensInPlayer\":true")
    let lesson: StudyBlock = try decode(json)
    let view = try today(session: day(blocks: [lesson], nextPosition: 0))
    let store = TodayStore(api: StudyAPIStub(today: .day(view)), cache: signedInCache())
    await store.today.load()

    let destination = await store.open(lesson, as: .next, in: view).destination
    guard case .instantLesson(_, nil, _)? = destination else {
      return XCTFail("opens the lesson before its day: \(String(describing: destination))")
    }
    XCTAssertNil(store.sessionID)

    store.lessonStarted(in: "s1")

    XCTAssertEqual(store.sessionID, "s1")
  }

  func testStartOnADayNotOpenedYetOpensItWithTheShownStep() async throws {
    let view = try today(
      session: day(blocks: [block(position: 0, kind: "review")], nextPosition: 0))
    let api = StudyAPIStub(
      opened: OpenedStudyDay(
        opening: try opening(#"{"blockId":"b1","kind":"session","sessionId":"s1"}"#),
        sessionId: "s1"),
      today: .day(view))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    let destination = await store.open(view.session.blocks[0], as: .next, in: view).destination

    XCTAssertEqual(destination, .questionBlock(blockID: "b1"))
    XCTAssertEqual(store.sessionID, "s1")
    let targets = await api.openedTargets
    XCTAssertEqual(targets, ["next:0"])
    let openings = await api.openedBlocks
    XCTAssertEqual(openings, [], "opening the day opens its target in the same request")
  }

  func testADayWhoseTargetCantStartReadsTodayAgain() async throws {
    let view = try today(
      session: day(blocks: [block(position: 0, kind: "review")], nextPosition: 0))
    let api = StudyAPIStub(opened: OpenedStudyDay(opening: nil, sessionId: "s1"), today: .day(view))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    let destination = await store.open(view.session.blocks[0], as: .next, in: view).destination
    await store.today.load()

    XCTAssertEqual(destination, .changed)
    let reads = await api.todayReads
    XCTAssertEqual(reads, 2)
  }

  func testContinueOnASavedDayNamesTheStepTheLearnerSaw() async throws {
    let lesson = try block(position: 0, kind: "learn", id: "b1", lessonID: "l1")
    let view = try today(session: day(blocks: [lesson], nextPosition: 0, id: "s1"))
    let api = StudyAPIStub(
      openings: [try opening(#"{"blockId":"b1","kind":"lesson","lessonId":"l1","sessionId":"s1"}"#)]
    )
    let store = TodayStore(api: api, cache: signedInCache())

    let destination = await store.open(lesson, as: .next, in: view).destination

    XCTAssertEqual(destination, .lesson(lessonID: "l1", sessionID: "s1", blockID: "b1"))
    let openings = await api.openedBlocks
    XCTAssertEqual(openings, ["next:b1@s1"])
  }

  func testATapOnABlockOfASavedDayOpensThatBlock() async throws {
    let mock = try block(position: 0, kind: "checkpoint", id: "b1", planItemID: "p1")
    let view = try today(session: day(blocks: [mock], nextPosition: 0, id: "s1"))
    let api = StudyAPIStub(
      openings: [try opening(#"{"blockId":"b1","kind":"mock","sessionId":"s1"}"#)])
    let store = TodayStore(api: api, cache: signedInCache())

    let destination = await store.open(mock, as: .block, in: view).destination

    XCTAssertEqual(destination, .mock(blockID: "b1", sessionID: "s1"))
    let openings = await api.openedBlocks
    XCTAssertEqual(openings, ["block:b1"])
  }

  func testAMissionOpensOnlyABlockStillFreeToStart() async throws {
    let review = try block(position: 0, kind: "review", id: "b1")
    let view = try today(session: day(blocks: [review], nextPosition: 0, id: "s1"))
    let api = StudyAPIStub(
      openings: [
        try opening(#"{"blockId":"b1","kind":"session","sessionId":"s1"}"#),
        try opening(#"{"kind":"changed"}"#),
      ],
      today: .day(view))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    let free = await store.open(review, as: .mission, in: view).destination
    let taken = await store.open(blockID: "b1").destination

    XCTAssertEqual(free, .questionBlock(blockID: "b1"))
    XCTAssertEqual(taken, .changed)
    let openings = await api.openedBlocks
    XCTAssertEqual(openings, ["mission:b1", "mission:b1"])
  }

  func testAMissionLinkOpensItsSessionWhileTodayIsntRead() async throws {
    let api = StudyAPIStub(
      openings: [try opening(#"{"blockId":"b1","kind":"session","sessionId":"s9"}"#)])
    let store = TodayStore(api: api, cache: signedInCache())

    let destination = await store.open(blockID: "b1").destination

    XCTAssertEqual(destination, .questionBlock(blockID: "b1"))
    XCTAssertEqual(store.sessionID, "s9", "the session screen shows the session it opened in")
  }

  func testACompletedBlockLinkReadsItsStoryWithoutOpeningTheBlockAgain() async throws {
    let finished = try block(position: 0, kind: "learn", id: "b1", status: "completed")
    let next = try block(position: 1, kind: "review", id: "b2")
    let session = try day(blocks: [finished, next], nextPosition: 1, id: "s1")
    let view = try today(session: session)
    let saved = CompletionStory(beats: try heldPracticeCompletion().storyBeats)
    let api = StudyAPIStub(today: .day(view), session: session, blockStory: saved)
    let cache = signedInCache()
    let todayStore = TodayStore(api: api, cache: cache)
    let study = StudySessionStore(api: api, cache: cache, today: todayStore)
    let router = AppRouter(openBlock: AppRouter.openingTodayBlocks(today: todayStore))

    let destination = await router.open(blockID: "b1").destination
    let requested = CompletedStudyBlock(sessionID: "s1", blockID: "b1")
    XCTAssertEqual(destination, .blockStory(requested))
    XCTAssertEqual(router.playback.readback, requested)
    XCTAssertEqual(router.tasks.last, .session)

    let story = study.blockStory(requested)
    await story.load()
    XCTAssertEqual(story.value, saved)
    let openings = await api.openedBlocks
    let reads = await api.blockStoryReads
    XCTAssertEqual(openings, [])
    XCTAssertEqual(reads, [requested])
  }

  func testABlockLinkThatFailsSaysSoOnlyWhileTheLearnerStaysWhereTheyTapped() async throws {
    let api = StudyAPIStub(openError: .network, holdsOpening: true)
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

    let covered = Task { await router.open(blockID: "b1") }
    try await api.waitForHeldCall()
    router.present(.account())
    await api.releaseHeldCall()

    guard case .obsolete = await covered.value else {
      return XCTFail("a sheet the learner opened meanwhile hears nothing")
    }
  }

  func testAMissionLinksSessionWinsOverAnEarlierDayTodayStillShows() async throws {
    let yesterday = try today(
      session: day(blocks: [], nextPosition: nil, id: "s1", localDate: "2026-10-27"))
    let api = StudyAPIStub(
      openings: [try opening(#"{"blockId":"b1","kind":"session","sessionId":"s9"}"#)],
      today: .day(yesterday))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    _ = await store.open(blockID: "b1")

    XCTAssertEqual(store.sessionID, "s9", "not the session Today read yesterday")
  }

  func testAMissionLinksSessionDoesNotOutliveTheDayTodayShowed() async throws {
    let api = StudyAPIStub(
      openings: [try opening(#"{"blockId":"b1","kind":"session","sessionId":"s9"}"#)],
      today: .day(try today(session: day(blocks: [], nextPosition: nil))))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    _ = await store.open(blockID: "b1")
    XCTAssertEqual(store.sessionID, "s9")

    await api.serve(
      .day(try today(session: day(blocks: [], nextPosition: nil, localDate: "2026-10-29"))))
    await store.today.refresh()

    XCTAssertNil(store.sessionID, "tomorrow isn't opened yet")
  }

  func testTheSessionsContinueNamesItsNextStepAndWhileYouWaitTheBlock() async throws {
    let lesson = try block(position: 0, kind: "learn", id: "b1", lessonID: "l1")
    let review = try block(position: 1, kind: "review", id: "b2")
    let api = StudyAPIStub(
      openings: [
        try opening(#"{"blockId":"b1","kind":"lesson","lessonId":"l1","sessionId":"s1"}"#),
        try opening(#"{"blockId":"b2","kind":"session","sessionId":"s1"}"#),
      ])
    let store = TodayStore(api: api, cache: signedInCache())

    let next = await store.open(lesson, as: .next, sessionID: "s1").destination
    let instead = await store.open(review, as: .block, sessionID: "s1").destination

    XCTAssertEqual(next, .lesson(lessonID: "l1", sessionID: "s1", blockID: "b1"))
    XCTAssertEqual(instead, .questionBlock(blockID: "b2"))
    let openings = await api.openedBlocks
    XCTAssertEqual(openings, ["next:b1@s1", "block:b2"])
  }

  func testAnUnwrittenLessonOpenedForALearnerWhoLeftIsntAskedFor() async throws {
    let lesson = try block(position: 0, kind: "learn", id: "b1", lessonID: "l1")
    let view = try today(session: day(blocks: [lesson], nextPosition: 0, id: "s1"))
    let api = StudyAPIStub(
      openings: [try unwrittenLesson(block: "b1", lesson: "l1")], holdsOpening: true)
    let cache = signedInCache()
    let store = TodayStore(api: api, cache: cache)

    let opening = Task { await store.open(lesson, as: .block, in: view) }
    try await api.waitForHeldCall()
    await cache.session.expire(try XCTUnwrap(cache.session.authenticatedSession))
    await api.releaseHeldCall()
    let result = await opening.value

    guard case .obsolete = result else {
      return XCTFail("nothing opens for a learner who left")
    }

    let written = await api.writtenLessons
    XCTAssertEqual(written, [], "their lesson isn't asked for with their old token")
  }

  func testAMissionOnADayNotOpenedYetOpensTheDayWithItsBlock() async throws {
    let view = try today(
      session: day(blocks: [block(position: 0), block(position: 1)], nextPosition: 0))
    let api = StudyAPIStub(
      opened: OpenedStudyDay(
        opening: try opening(#"{"blockId":"b2","kind":"session","sessionId":"s1"}"#),
        sessionId: "s1"))
    let store = TodayStore(api: api, cache: signedInCache())

    let destination = await store.open(view.session.blocks[1], as: .mission, in: view).destination

    XCTAssertEqual(destination, .questionBlock(blockID: "b2"))
    let targets = await api.openedTargets
    XCTAssertEqual(targets, ["ref:1"])
  }

  func testMapReviewOpensTheFrozenDeckInsteadOfItsPreview() async throws {
    let preview = try block(
      position: 0, kind: "review", maps: [.init(chapterId: "preview", lessonId: nil)])
    let frozen = try block(
      position: 0, kind: "review", id: "b1", status: "active",
      maps: [.init(chapterId: "frozen", lessonId: "lesson")])
    let view = try today(session: day(blocks: [preview], nextPosition: 0))
    let api = StudyAPIStub(
      opened: OpenedStudyDay(
        opening: try opening(#"{"blockId":"b1","kind":"session","sessionId":"s1"}"#),
        sessionId: "s1"),
      session: try day(blocks: [frozen], nextPosition: 0, id: "s1"))
    let store = TodayStore(api: api, cache: signedInCache())

    XCTAssertFalse(view.session.waitsForStart(preview))
    XCTAssertFalse(view.session.waitsForStart(frozen))
    let reference = String(decoding: try JSONEncoder().encode(DayBlockRef(preview)), as: UTF8.self)
    XCTAssertTrue(reference.contains(#""mapReview":true"#))

    let destination = await store.open(preview, as: .next, in: view).destination
    let review = try XCTUnwrap(MindMapReview(block: frozen, goalId: "g1", sessionId: "s1"))
    XCTAssertEqual(destination, .mindMapReview(review))
  }

  func testExtraMapReviewUsesTheAlreadyStartedBlock() async throws {
    let view = try today(session: day(blocks: [], nextPosition: nil, id: "s1", state: "done"))
    let extra = try block(
      position: 3, kind: "review", id: "extra", status: "active",
      maps: [.init(chapterId: "map", lessonId: nil)])
    let api = StudyAPIStub(extraBlock: extra)
    let store = TodayStore(api: api, cache: signedInCache())

    let destination = await store.addExtraTime(in: view).destination
    let review = try XCTUnwrap(MindMapReview(block: extra, goalId: "g1", sessionId: "s1"))
    XCTAssertEqual(destination, .mindMapReview(review))
    let openings = await api.openedBlocks
    XCTAssertTrue(openings.isEmpty)
  }

  func testExtraTimeAddsABlockAndOpensIt() async throws {
    let view = try today(session: day(blocks: [], nextPosition: nil, id: "s1", state: "done"))
    let api = StudyAPIStub(
      openings: [try opening(#"{"blockId":"extra","kind":"session","sessionId":"s1"}"#)],
      extraBlock: try block(position: 3, id: "extra"))
    let store = TodayStore(api: api, cache: signedInCache())

    let destination = await store.addExtraTime(in: view).destination

    XCTAssertEqual(destination, .questionBlock(blockID: "extra"))
    let openings = await api.openedBlocks
    XCTAssertEqual(openings, ["block:extra"])
  }

  func testALessonsEndShowsOverAReadOfTodayThatStartedBeforeIt() async throws {
    let writing = try block(
      position: 0, kind: "learn", id: "b1", lessonID: "l1", lesson: .generating)
    let written = try block(position: 0, kind: "learn", id: "b1", lessonID: "l1", lesson: .ready)
    let api = StudyAPIStub(
      today: .day(try today(session: day(blocks: [writing], nextPosition: 0, id: "s1"))))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    await api.holdNextTodayRead()
    let pull = Task { await store.today.refresh() }
    await api.waitForHeldTodayRead()
    await api.serve(.day(try today(session: day(blocks: [written], nextPosition: 0, id: "s1"))))

    let followed = expectation(description: "the lesson's end doesn't wait on the older read")
    let follow = Task {
      await store.followWriting(lessonIDs: ["l1"])
      followed.fulfill()
    }
    await fulfillment(of: [followed], timeout: 10)
    await api.releaseTodayRead()
    await follow.value
    await pull.value

    let shown = try XCTUnwrap(store.day)
    XCTAssertEqual(shown.session.blocks.first?.lesson?.status, .ready)
    XCTAssertEqual(shown.writingLessonIDs, [])
  }

  func testAWrittenLessonStopsShowingAsBeingWrittenWhenTodayCantBeReadAgain() async throws {
    let lesson = try block(
      position: 0, kind: "learn", id: "b1", lessonID: "l1", lesson: .generating)
    let api = StudyAPIStub(
      today: .day(try today(session: day(blocks: [lesson], nextPosition: 0, id: "s1"))))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()
    await api.failTodayReads()

    await store.followWriting(lessonIDs: ["l1"])

    let shown = try XCTUnwrap(store.day)
    XCTAssertFalse(shown.isBeingWritten(try XCTUnwrap(shown.session.blocks.first)))
    XCTAssertEqual(shown.writingLessonIDs, [])
  }

  func testOnlyReadinessSaysALessonStoppedBeingWritten() async throws {
    let failed = try block(
      position: 0, kind: "learn", id: "b1", lessonID: "l1", lesson: .generating)
    let unread = try block(
      position: 1, kind: "learn", id: "b2", lessonID: "l2", lesson: .generating)
    let api = StudyAPIStub(
      today: .day(try today(session: day(blocks: [failed, unread], nextPosition: 0, id: "s1"))),
      unwrittenLessons: ["l1"], unreachableLessons: ["l2"])
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()
    await api.failTodayReads()

    await store.followWriting(lessonIDs: ["l1", "l2"])

    let shown = try XCTUnwrap(store.day)
    XCTAssertEqual(shown.session.blocks.map(\.lesson?.status), [.failed, .generating])
    XCTAssertEqual(shown.writingLessonIDs, ["l2"])
  }

  func testAnUnwrittenLessonIsAskedForByTheTap() async throws {
    let lesson = try block(position: 0, kind: "learn", id: "b1", lessonID: "l1")
    let view = try today(session: day(blocks: [lesson], nextPosition: 0, id: "s1"))
    let api = StudyAPIStub(openings: [try unwrittenLesson(block: "b1", lesson: "l1")])
    let store = TodayStore(api: api, cache: signedInCache())

    let destination = await store.open(lesson, as: .block, in: view).destination

    XCTAssertEqual(destination, .lessonWait(blockID: "b1", writing: .writing(run: "run-1")))
    XCTAssertEqual(store.writing(for: lesson), .writing(run: "run-1"))
    let written = await api.writtenLessons
    XCTAssertEqual(written, ["l1"])
    let openings = await api.openedBlocks
    XCTAssertEqual(openings, ["block:b1"])
  }

  func testALessonWrittenAtOnceOpensItsBlockAgain() async throws {
    let lesson = try block(position: 0, kind: "learn", id: "b1", lessonID: "l1")
    let view = try today(session: day(blocks: [lesson], nextPosition: 0, id: "s1"))
    let api = StudyAPIStub(
      openings: [
        try unwrittenLesson(block: "b1", lesson: "l1"),
        try opening(#"{"blockId":"b1","kind":"lesson","lessonId":"l1","sessionId":"s1"}"#),
      ],
      writeOutcome: .ready)
    let store = TodayStore(api: api, cache: signedInCache())

    let destination = await store.open(lesson, as: .next, in: view).destination

    XCTAssertEqual(destination, .lesson(lessonID: "l1", sessionID: "s1", blockID: "b1"))
    let openings = await api.openedBlocks
    XCTAssertEqual(openings, ["next:b1@s1", "block:b1"], "the server starts it once it's written")
  }

  func testALessonReadAnsweredAfterItsLearnerLeftIsDropped() async throws {
    let api = StudyAPIStub(
      readiness: try decode(
        #"{"alternative":null,"generationId":null,"kind":"lesson","setAside":true,"status":"failed"}"#
      ),
      holdsReadiness: true)
    let cache = signedInCache()
    let store = StudySessionStore(api: api, cache: cache, today: TodayStore(api: api, cache: cache))

    let read = Task { await store.lessonReadiness(lessonID: "l1") }
    await api.waitForHeldReadiness()
    await cache.session.expire(try XCTUnwrap(cache.session.authenticatedSession))
    await api.releaseReadiness()
    let lesson = await read.value

    XCTAssertNil(lesson, "another learner may be signed in by now")
  }

  func testAStopWhoseScreenClosedStillStopsAndLeavesWhatTheLearnerPlaysNext() async throws {
    let api = StudyAPIStub(holdsStop: true)
    let cache = signedInCache()
    let store = StudySessionStore(api: api, cache: cache, today: TodayStore(api: api, cache: cache))
    let playback = SessionPlayback()

    let stop = Task { await store.stop(sessionID: "s1", in: playback) }
    try await api.waitForHeldCall()
    playback.play(blockID: "b2")
    stop.cancel()
    await api.releaseHeldCall()
    let result = await stop.value

    XCTAssertEqual(playback.playingBlockID, "b2")
    XCTAssertNil(playback.stoppedSessionID)
    let stopped = await api.stoppedSessions
    XCTAssertEqual(stopped, ["s1"], "the learner stopped on purpose")
    guard case .obsolete = result else {
      return XCTFail("a closed screen's stop publishes nothing")
    }
  }

  func testALegacyPreparingLessonOpeningGoesBackToToday() async throws {
    let placeholder = try block(position: 0, kind: "learn", id: "b1")
    let view = try today(session: day(blocks: [placeholder], nextPosition: 0, id: "s1"))
    let api = StudyAPIStub(openings: [
      try opening(#"{"blockId":"b1","kind":"preparingLesson","sessionId":"s1"}"#)
    ])
    let store = TodayStore(api: api, cache: signedInCache())

    let destination = await store.open(placeholder, as: .block, in: view).destination

    XCTAssertEqual(destination, .today)
    XCTAssertNil(store.writing(for: placeholder))
  }

  func testGettingTodaysLessonsAsksForThemAndReadsTodayAgain() async throws {
    let view = try today(
      session: day(
        blocks: [], nextPosition: nil, emptyDay: "lessonsToPrepare", state: "prepare"))
    let api = StudyAPIStub(today: .day(view))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    let result = await store.prepareLessons(in: view)
    await store.today.load()

    guard case .done = result else {
      return XCTFail("asking for the day's lessons saves")
    }

    let prepared = await api.preparedGoals
    XCTAssertEqual(prepared, ["g1"])
    let reads = await api.todayReads
    XCTAssertEqual(reads, 2, "the next read says the lessons are coming")
  }

  func testAStepThatGoesBackToTodayReadsTodayAgain() async throws {
    let lesson = try block(position: 0, kind: "learn", id: "b1", lessonID: "l1")
    let view = try today(session: day(blocks: [lesson], nextPosition: 0, id: "s1"))
    let api = StudyAPIStub(openings: [try opening(#"{"kind":"today"}"#)], today: .day(view))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    let destination = await store.open(lesson, as: .next, in: view).destination
    await store.today.load()

    XCTAssertEqual(destination, .today)
    let reads = await api.todayReads
    XCTAssertEqual(reads, 2, "earlier work shows on Today")
  }

  func testStoppingForTodayEndsTheBlockAndShowsTheSummary() async {
    let api = StudyAPIStub()
    let cache = signedInCache()
    let store = StudySessionStore(api: api, cache: cache, today: TodayStore(api: api, cache: cache))
    let playback = SessionPlayback()
    playback.play(blockID: "b1")

    let stopped = await store.stop(sessionID: "s1", in: playback).destination != nil

    XCTAssertTrue(stopped)
    XCTAssertNil(playback.playingBlockID)
    XCTAssertEqual(playback.stoppedSessionID, "s1")
  }

  func testAnOpeningAnsweredAfterItsLearnerLeftOpensNothing() async throws {
    let api = StudyAPIStub(opened: try openedReview(), holdsOpening: true)
    let cache = signedInCache()
    let store = TodayStore(api: api, cache: cache)
    let view = try today(
      session: day(blocks: [block(position: 0, kind: "review")], nextPosition: 0))

    let opening = Task { await store.open(view.session.blocks[0], as: .next, in: view) }
    try await api.waitForHeldCall()
    await cache.session.expire(try XCTUnwrap(cache.session.authenticatedSession))
    await api.releaseHeldCall()
    let result = await opening.value

    guard case .obsolete = result else {
      return XCTFail("a destination for a learner who left must not open")
    }

    XCTAssertNil(store.sessionID)
  }

  func testAnOpenedSessionDoesNotOutliveItsDay() async throws {
    let review = try block(position: 0, kind: "review")
    let shown = try today(session: day(blocks: [review], nextPosition: 0))
    let api = StudyAPIStub(opened: try openedReview(), today: .day(shown))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    _ = await store.open(shown.session.blocks[0], as: .next, in: shown)
    XCTAssertEqual(store.sessionID, "s1", "the day it opened, before Today reads it again")

    let tomorrow = try today(
      session: day(blocks: [review], nextPosition: 0, localDate: "2026-10-29"))
    await api.serve(.day(tomorrow))
    await store.today.refresh()

    XCTAssertNil(store.sessionID, "tomorrow isn't opened yet")
  }

  func testAnExpiredSessionSignsOutInsteadOfFailingTheTap() async throws {
    let api = StudyAPIStub(openError: .unauthorized)
    let cache = signedInCache()
    let store = TodayStore(api: api, cache: cache)
    let lesson = try block(position: 0, kind: "learn", id: "b1", lessonID: "l1")
    let view = try today(session: day(blocks: [lesson], nextPosition: 0, id: "s1"))

    let result = await store.open(view.session.blocks[0], as: .next, in: view)

    guard case .obsolete = result else {
      return XCTFail("a 401 signs out; nothing opens and nothing fails on screen")
    }

    XCTAssertNil(cache.session.authenticatedSession)
  }

  func testAnAnsweredPlanChangeStaysWithItsAnswerWhileTodayReadsAgain() async throws {
    let proposed = try planChange(status: "proposed")
    let view = try today(session: day(blocks: [], nextPosition: nil), planChange: proposed)
    let api = StudyAPIStub(
      today: .day(view), decided: try planChange(status: "applied", canUndo: true))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    let result = await store.answer(proposed, with: .applied, in: view)
    await api.serve(.day(try today(session: day(blocks: [], nextPosition: nil))))
    await store.today.refresh()
    let shown = try store.shownPlanChange(in: XCTUnwrap(store.day))

    guard case .done = result else {
      return XCTFail("the answer saves")
    }

    XCTAssertEqual(shown?.decision, .applied)
    XCTAssertEqual(shown?.change.status, "applied")
    XCTAssertEqual(shown?.change.canUndo, true)
  }

  func testAnAcceptOrAnUndoOnTodayReadsTodayAgain() async throws {
    let proposed = try planChange(status: "proposed")
    let applied = try planChange(status: "applied", canUndo: true)
    let view = try today(session: day(blocks: [], nextPosition: nil), planChange: proposed)
    let api = StudyAPIStub(today: .day(view), decided: applied)
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    _ = await store.answer(proposed, with: .applied, in: view)
    await store.today.load()
    _ = await store.answer(applied, with: .undone, in: view)
    await store.today.load()

    let reads = await api.todayReads
    XCTAssertEqual(reads, 3, "the day's lessons follow each answer")
  }

  func testAPlanChangeSavedFromAnotherScreenReadsTodayAgain() async throws {
    let view = try today(session: day(blocks: [], nextPosition: nil))
    let api = StudyAPIStub(today: .day(view))
    let cache = signedInCache()
    let store = TodayStore(api: api, cache: cache)
    let plans = PlanStore(api: PlanAPIStub(), cache: cache)
    await store.today.load()

    // The Focus test's proposal, then the Plan's editor.
    _ = await plans.decide(try planChange(status: "proposed"), goalId: "g1", decision: .applied)
    await store.today.load()
    _ = await plans.change(goalId: "g1", edits: [.dailyMinutes(20)])
    await store.today.load()

    let reads = await api.todayReads
    XCTAssertEqual(reads, 3, "Today's lessons follow a change saved anywhere")
  }

  func testAnAcceptSendsTheQuoteShownAndAsksAgainWhenTheNumbersMoved() async throws {
    let proposed = try planChange(status: "proposed", quote: "q1")
    let view = try today(session: day(blocks: [], nextPosition: nil), planChange: proposed)
    let api = StudyAPIStub(
      today: .day(view), decided: try planChange(status: "proposed", quote: "q2"))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    _ = await store.answer(proposed, with: .applied, in: view)
    let shown = try XCTUnwrap(store.shownPlanChange(in: view))
    _ = await store.answer(shown.change, with: .applied, in: view)
    let sent = await api.sentQuotes

    XCTAssertNil(shown.decision, "it asks again")
    XCTAssertTrue(shown.repriced)
    XCTAssertEqual(shown.change.quote, "q2")
    XCTAssertEqual(sent, ["q1", "q2"])
  }

  func testAChangeThePlanMovedPastLeavesWithoutAnError() async throws {
    let applied = try planChange(status: "applied", canUndo: true)
    let view = try today(session: day(blocks: [], nextPosition: nil))
    let api = StudyAPIStub(today: .day(view))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    let result = await store.answer(applied, with: .undone, in: view)

    guard case .done = result else {
      return XCTFail("a change already out of date isn't a failure to show")
    }

    XCTAssertNil(store.shownPlanChange(in: view))
  }

  func testUndoingAnAnswerAsksAboutTheProposalAgain() async throws {
    let proposed = try planChange(status: "proposed")
    let view = try today(session: day(blocks: [], nextPosition: nil), planChange: proposed)
    let api = StudyAPIStub(today: .day(view), decided: try planChange(status: "applied"))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    _ = await store.answer(proposed, with: .applied, in: view)
    await api.decide(proposed)
    _ = await store.answer(proposed, with: .undone, in: view)

    XCTAssertEqual(store.shownPlanChange(in: view), AnsweredPlanChange(change: proposed))
  }

  func testAnAnsweredChangeStaysUntilTheLearnerAsksForTheNextSuggestion() async throws {
    let proposed = try planChange(status: "proposed")
    let view = try today(session: day(blocks: [], nextPosition: nil), planChange: proposed)
    let api = StudyAPIStub(today: .day(view), decided: try planChange(status: "declined"))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    _ = await store.answer(proposed, with: .declined, in: view)
    let newer = try planChange(status: "proposed", id: "c2")
    await api.serve(.day(try today(session: day(blocks: [], nextPosition: nil), planChange: newer)))
    await store.today.refresh()
    let reread = try XCTUnwrap(store.day)

    XCTAssertEqual(store.shownPlanChange(in: reread)?.decision, .declined)
    XCTAssertEqual(store.nextPlanChange(in: reread)?.id, "c2")

    store.dropAnsweredPlanChange()

    XCTAssertEqual(store.shownPlanChange(in: reread), AnsweredPlanChange(change: newer))
    XCTAssertNil(store.nextPlanChange(in: reread))
  }

  func testASeenNoticeThatThePlanFollowsTheGuideLeavesForWhatComesNext() async throws {
    let notice = try planChange(status: "applied", kind: "noticeChanged")
    let view = try today(session: day(blocks: [], nextPosition: nil), planChange: notice)
    let api = StudyAPIStub(
      today: .day(view), decided: try planChange(status: "applied", kind: "noticeChanged"))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    _ = await store.answer(notice, with: .seen, in: view)

    XCTAssertNil(store.shownPlanChange(in: view), "it leaves before Today is read again")

    let date = try planChange(status: "proposed", id: "c2")
    let reread = try today(session: day(blocks: [], nextPosition: nil), planChange: date)

    XCTAssertEqual(store.shownPlanChange(in: reread), AnsweredPlanChange(change: date))
    XCTAssertNil(store.nextPlanChange(in: reread))
  }

  func testAnAnswerStaysWithItsGoal() async throws {
    let proposed = try planChange(status: "proposed")
    let view = try today(session: day(blocks: [], nextPosition: nil), planChange: proposed)
    let api = StudyAPIStub(today: .day(view), decided: try planChange(status: "declined"))
    let store = TodayStore(api: api, cache: signedInCache())
    await store.today.load()

    _ = await store.answer(proposed, with: .declined, in: view)
    let other = try planChange(status: "proposed", id: "c2")
    let otherGoal = try today(
      session: day(blocks: [], nextPosition: nil, goalID: "g2"), planChange: other)

    XCTAssertEqual(store.shownPlanChange(in: otherGoal), AnsweredPlanChange(change: other))
    XCTAssertEqual(store.shownPlanChange(in: view)?.decision, .declined)
  }

  func testAFinishedBlockShowsTheServersNextOneAtOnceOnTodayAndTheSession() async throws {
    let session = try day(
      blocks: [
        block(position: 0, kind: "learn", id: "b0", lessonID: "l0"),
        block(position: 1, id: "b1"),
      ],
      nextPosition: 0, id: "s1")
    let api = StudyAPIStub(today: .day(try today(session: session)), session: session)
    let cache = signedInCache()
    let todayStore = TodayStore(api: api, cache: cache)
    let sessions = StudySessionStore(api: api, cache: cache, today: todayStore)
    await todayStore.today.load()
    await sessions.session(id: "s1").load()

    sessions.apply(try moment(blockID: "b0", nextBlockID: "b1"), sessionID: "s1")

    let shownSession = sessions.session(id: "s1").value
    XCTAssertEqual(shownSession?.nextBlock?.id, "b1")
    XCTAssertEqual(shownSession?.blocks.first?.isFinished, true)
    XCTAssertEqual(shownSession?.minutes.left, 20)
    XCTAssertEqual(shownSession?.minutes.dailyGoal, 30)
    guard case .day(let view)? = todayStore.today.value else {
      return XCTFail("Expected Today's day")
    }
    XCTAssertEqual(view.session.nextBlock?.id, "b1")
    XCTAssertEqual(view.session.minutes, shownSession?.minutes)
    let reads = await api.todayReads
    XCTAssertEqual(reads, 1, "the completion shows without reading Today again")
  }

  func testShownStepEncodesItsWorkAsCoreReadsIt() throws {
    let challenge = try block(
      position: 2, kind: "checkpoint",
      checkpoint:
        #"{"call":false,"kind":"weekly","mock":false,"phase":null,"rematch":false,"passMark":70}"#)
    let json =
      try JSONSerialization.jsonObject(
        with: JSONEncoder().encode(DayTarget.next(DayBlockRef(challenge)))) as? [String: Any]
    let shown = json?["shown"] as? [String: Any]
    let checkpoint = shown?["checkpoint"] as? [String: Any]

    XCTAssertEqual(json?["kind"] as? String, "next")
    XCTAssertEqual(shown?["position"] as? Int, 2)
    XCTAssertTrue(shown?["lessonId"] is NSNull)
    XCTAssertTrue(checkpoint?["phase"] is NSNull)
    XCTAssertNil(checkpoint?["mockIdentity"], "only a mock carries its identity")
  }
}

private func timedDay(
  left: Double, coming: Bool, preparing: Bool = false, estimates: [Int], extras: Set<Int> = [],
  state: String = "underway"
) throws -> StudyDay {
  let blocks = try estimates.indices.map { try block(position: $0, kind: "learn") }
  let json = dayJSON(
    blocks: blocks, nextPosition: blocks.isEmpty ? nil : 0, id: "s1", emptyDay: nil,
    localDate: "2026-11-08", goalID: "g1", state: state)
  var object = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any])
  var rows = try XCTUnwrap(object["blocks"] as? [[String: Any]])
  for index in rows.indices {
    rows[index]["estimatedMinutes"] = estimates[index]
    rows[index]["extra"] = extras.contains(index)
  }
  object["blocks"] = rows
  object["lessonsComing"] = coming
  object["lessonsToPrepare"] = preparing
  object["minutes"] = ["dailyGoal": 240, "done": 0, "left": left, "planned": 240]
  return try JSONDecoder().decode(
    StudyDay.self, from: JSONSerialization.data(withJSONObject: object))
}

@MainActor
private func signedInCache() -> AppCache {
  AppCache(
    session: .preview(
      account: CurrentAccount(
        account: AccountAccess(
          deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
        user: AccountUser(
          email: "learner@zoonk.test", id: "today-test-user",
          image: nil, name: "Learner", username: "learner"))))
}

private func decode<Value: Decodable>(_ json: String) throws -> Value {
  try JSONDecoder().decode(Value.self, from: Data(json.utf8))
}

private func decodeToday(session: String, extraFields: String = "") throws
  -> Components.Schemas.Today
{
  try decode(
    """
    {"earlierWork":[],"goal":{"dateEstimated":false,"displayName":"Goal","id":"5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d00","kind":"learn","title":"Goal"},
    "lessonStatus":{},"progress":{"measure":"mastery"},"session":\(session),"studiedToday":false,"userId":"5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d00"\(extraFields)}
    """)
}

private func json(_ value: String?) -> String {
  value.map { "\"\($0)\"" } ?? "null"
}

private func blockJSON(
  position: Int, kind: String, status: String, id: String?, lessonID: String?,
  planItemID: String?, checkpoint: String?, lesson: StudyBlock.Lesson? = nil,
  maps: [MindMapReference]? = nil
) -> String {
  let lessonJSON = lesson.map {
    #"{"setAside":\#($0.setAside),"status":"\#($0.status.rawValue)"}"#
  }

  let mapRefs = maps.map { references in
    "["
      + references.map {
        #"{"chapterId":"\#($0.chapterId)","lessonId":\#(json($0.lessonId))}"#
      }.joined(separator: ",") + "]"
  }

  return """
    {"maps":\(mapRefs ?? "null"),"answered":0,"lesson":\(lessonJSON ?? "null"),"areaId":null,"brainPower":0,"canDo":null,"areas": [], "topics": [], "canTestOut":false,"capsules":[],
    "chapterId":null,"checkpoint":\(checkpoint ?? "null"),"estimatedBrainPower":5,
    "estimatedMinutes":5,"extra":false,"fullReview":false,"kind":"\(kind)",
    "lessonId":\(json(lessonID)),"mistakesOnly":false,"netScored":false,"opensInPlayer":false,"oftenTested":false,
    "planItemId":\(json(planItemID)),"planItemKey":null,"position":\(position),"preparing":false,"questions":3,
    "refresh":false,"reinforcement":false,"screen":"session","status":"\(status)",
    "subject":null,"title":"Block",
    "waitReason":null,"weakest":false\(id.map { ",\"id\":\"\($0)\"" } ?? "")}
    """
}

private func block(
  position: Int, kind: String = "practice", id: String? = nil, lessonID: String? = nil,
  planItemID: String? = nil, checkpoint: String? = nil, lesson: LessonStatus? = nil,
  status: String = "pending", maps: [MindMapReference]? = nil
) throws -> StudyBlock {
  try decode(
    blockJSON(
      position: position, kind: kind, status: status, id: id, lessonID: lessonID,
      planItemID: planItemID, checkpoint: checkpoint,
      lesson: lesson.map { StudyBlock.Lesson(status: $0, setAside: false) }, maps: maps))
}

private func skipBlock(status: String, id: String?, skip: String, revision: String? = nil)
  throws -> StudyBlock
{
  let base = blockJSON(
    position: 0, kind: "practice", status: status, id: id, lessonID: nil, planItemID: nil,
    checkpoint: nil)
  let withSkip = base.replacingOccurrences(
    of: #""answered":0"#,
    with: #""answered":0,"skip":"\#(skip)","skipRevision":\#(json(revision))"#)
  return try decode(withSkip)
}

private func dayJSON(
  blocks: [StudyBlock], nextPosition: Int?, id: String?, emptyDay: String?, localDate: String,
  goalID: String, state: String, missions: String = "[]"
) -> String {
  let blockList = blocks.map {
    blockJSON(
      position: $0.position, kind: $0.kind.rawValue,
      status: $0.status.rawValue, id: $0.id, lessonID: $0.lessonId,
      planItemID: $0.planItemId, checkpoint: nil, lesson: $0.lesson, maps: $0.maps
    )
    .replacingOccurrences(
      of: #""answered":0"#,
      with:
        #""answered":0,"skip":\#(json($0.skip?.rawValue)),"skipRevision":\#(json($0.skipRevision))"#
    )
  }

  return """
    {"blocks":[\(blockList.joined(separator: ","))],"brainPower":0,"catchUp":null,"current":true,
    "dayEndsAt":1793242800000,"emptyDay":\(json(emptyDay)),
    "examAccess":{"includesMockExams":true},"examTomorrow":false,
    "extraTime":{"available":false,"lessons":[],"minutes":10,"reason":null},"freshStart":null,
    "hyperdrive":{"level":1,"streak":0},"fullMeal":{"bonus":50,"earned":false,"ready":false},"goalId":"\(goalID)",
    "lessonsComing":false,"lessonsToPrepare":false,
    "localDate":"\(localDate)","minutes":{"dailyGoal":15,"done":0,"left":15,"planned":15},
    "missions":\(missions),"nextPosition":\(nextPosition.map(String.init) ?? "null"),
    "pauseSuggested":false,"sessionBar":{"completed":0,"total":1},"state":"\(state)",
    "week":{"days":[],"nextStudyDate":null},
    "status":"\(id == nil ? "unstarted" : "active")"\(id.map { ",\"id\":\"\($0)\"" } ?? "")}
    """
}

private func day(
  blocks: [StudyBlock], nextPosition: Int?, id: String? = nil, emptyDay: String? = nil,
  localDate: String = "2026-10-28", goalID: String = "g1", state: String = "underway"
) throws -> StudyDay {
  try decode(
    dayJSON(
      blocks: blocks, nextPosition: nextPosition, id: id, emptyDay: emptyDay,
      localDate: localDate, goalID: goalID, state: state))
}

private func planChange(
  status: String, canUndo: Bool = false, id: String = "c1", quote: String = "q1",
  kind: String = "edited"
) throws -> TodayView.PlanChange {
  try decode(
    """
    {"behind":null,"canApply":true,"canUndo":\(canUndo),"effect":null,"examDocument":"notice","lessonsSkipped":0,"quote":"\(quote)",
    "id":"\(id)","kind":"\(kind)","officialDate":null,"operations":[],
    "reason":"Rest on Saturdays?","source":"memory","status":"\(status)","todaySession":null}
    """)
}

private func today(
  session: StudyDay, planChange: TodayView.PlanChange? = nil, allowance: LearnerAllowance? = nil
) throws
  -> TodayView
{
  TodayView(
    allowance: allowance, earlierWork: [], exam: nil, examChoice: nil, focusTest: nil,
    goal: try decode(
      #"{"dateEstimated":false,"daysLeft":null,"id":"g1","kind":"learn","title":"Goal"}"#),
    insight: nil, mockFunding: nil, notice: nil,
    planChange: planChange, progress: nil, session: session, sourceChange: nil,
    studiedToday: false, suggestedGoal: nil, uploadRequest: nil, weeklyActivities: nil)
}

private func moment(blockID: String, nextBlockID: String?, testOutChapterID: String? = nil) throws
  -> BlockMoment
{
  let testOut = testOutChapterID.map { #"{"chapterId":"\#($0)"}"# } ?? "null"
  return try decode(
    """
    {"blockId":"\(blockID)","brainPower":10,"ceremony":null,"certificates":[],
    "blocks":[\(blockJSON(position: 0, kind: "learn", status: "completed", id: blockID, lessonID: "l0", planItemID: nil, checkpoint: nil)),\(blockJSON(position: 1, kind: "practice", status: "pending", id: "b1", lessonID: nil, planItemID: nil, checkpoint: nil))],
    "dayProgress":{"catchUp":null,"lead":"done","lessonsComing":false,"percent":50},"sessionBar":{"completed":1,"total":2},
    "sessionId":"s1","localDate":"2026-09-30","goalId":null,"finishedChapterId":null,"alternativePosition":null,"held":null,"deferredLessonsCount":0,"minutes":{"dailyGoal":30,"done":10,"left":20,"planned":30},
    "next":{"block":\(blockJSON(position: 1, kind: "practice", status: "pending", id: "b1", lessonID: nil, planItemID: nil, checkpoint: nil)),"opensInPlayer":false,"target":{"kind":"block","blockId":"b1"}},
    "completedMissions":[],"correct":1,"fullMeal":{"bonus":0,"paid":false},"missions":[],
    "nextBlockId":\(json(nextBlockID)),"reached":null,"sessionCompleted":\(nextBlockID == nil),
    "testOutOffer":\(testOut),"total":1}
    """)
}

private func opening(_ json: String) throws -> StudyBlockOpening {
  try decode(json)
}

private func unwrittenLesson(block: String, lesson: String) throws -> StudyBlockOpening {
  try opening(
    #"{"blockId":"\#(block)","kind":"unwrittenLesson","lessonId":"\#(lesson)","sessionId":"s1"}"#)
}

private func openedReview() throws -> OpenedStudyDay {
  OpenedStudyDay(
    opening: try opening(#"{"blockId":"b1","kind":"session","sessionId":"s1"}"#), sessionId: "s1")
}

@MainActor
final class SuggestedGoalAnswerTests: XCTestCase {
  /// Start, leave Today and come back while it saves, Start again: the first answer finishing
  /// belongs to the visit that left, so the second stays busy and opens Setup once.
  func testAnAnswerFromAVisitThatLeftLeavesTheNextVisitsAnswerAlone() async throws {
    for failed in [false, true] {
      try await answerFromLeftVisit(failed: failed)
    }
  }

  private func answerFromLeftVisit(failed: Bool) async throws {
    let api = StudyAPIStub()
    let store = TodayStore(api: api, cache: signedInCache())
    let router = AppRouter()
    let suggestion = SuggestedGoal(courseId: nil, id: "s1", title: "Microeconomics")
    let answer = SuggestedGoalAnswer()

    await api.failSuggestedAnswers(failed)
    await api.holdNextSuggestedAnswer()
    answer.respond(to: suggestion, accepted: true, store: store, router: router)
    await api.waitForHeldSuggestedAnswer()
    answer.leave()
    await api.failSuggestedAnswers(false)

    answer.respond(to: suggestion, accepted: true, store: store, router: router)
    await api.holdNextSuggestedAnswer()
    await api.releaseHeldSuggestedAnswer()
    await api.waitForHeldSuggestedAnswer()
    XCTAssertFalse(answer.failed, "The old answer leaves no failure on the next visit")
    XCTAssertEqual(answer.answering, true, "The next visit's answer is still saving")
    XCTAssertEqual(router.tasks, [], "The first visit's answer opens nothing")

    await api.releaseHeldSuggestedAnswer()
    try await waitForTestCondition("Expected state did not arrive") { (answer.answering) == nil }
    XCTAssertNil(answer.answering)
    XCTAssertEqual(
      router.tasks, [.startGoal(goal: "Microeconomics")], "The next visit's opens Setup")
  }
}

actor StudyAPIStub: StudyAPIClient {
  private let opened: OpenedStudyDay?
  private var openings: [StudyBlockOpening]
  private let openError: APIError?
  private let writeOutcome: LessonWritingOutcome
  private let extraBlock: StudyBlock?
  private var today: TodayContent
  private let session: StudyDay?
  private let blockStory: CompletionStory?
  private(set) var blockStoryReads: [CompletedStudyBlock] = []
  private var decided: TodayView.PlanChange?
  private var skipReply: (StudySkipResult.Status, TodayContent)?
  private(set) var skipRequests: [StudySkipRequest] = []
  private(set) var sentQuotes: [PlanChangeQuote?] = []
  private let holdsOpening: Bool
  private let holdsStop: Bool
  /// Held calls, released in the order they came.
  private var heldCalls: [TestContinuation<Void>] = []
  private let holdsReadiness: Bool
  private var heldReadiness: TestContinuation<Void>?
  private var readinessWaiter: TestContinuation<Void>?
  private(set) var openedTargets: [String] = []
  private(set) var stoppedSessions: [String] = []
  private(set) var openedBlocks: [String] = []
  private(set) var writtenLessons: [String] = []
  private(set) var preparedGoals: [String] = []
  private(set) var todayReads = 0
  private let unwrittenLessons: Set<String>
  private let unreachableLessons: Set<String>
  private let readiness: Components.Schemas.LessonReadiness
  private var holdsNextTodayRead = false
  private var failsTodayReads = false
  private var heldTodayRead: TestContinuation<Void>?
  private var todayReadWaiter: TestContinuation<Void>?
  private var holdsSuggestedAnswer = false
  private var failsSuggestedAnswer = false
  private var heldSuggestedAnswer: TestContinuation<Void>?
  private var suggestedAnswerWaiter: TestContinuation<Void>?
  private(set) var acceptedSuggestions: [String] = []

  init(
    opened: OpenedStudyDay? = nil, openings: [StudyBlockOpening] = [],
    openError: APIError? = nil, writeOutcome: LessonWritingOutcome = .writing(run: "run-1"),
    extraBlock: StudyBlock? = nil, today: TodayContent = .goalNotActive, session: StudyDay? = nil,
    decided: TodayView.PlanChange? = nil, holdsOpening: Bool = false,
    blockStory: CompletionStory? = nil,
    unwrittenLessons: Set<String> = [], unreachableLessons: Set<String> = [],
    readiness: Components.Schemas.LessonReadiness = .init(
      alternative: nil, generationId: nil, kind: .lesson, setAside: false, status: .ready),
    holdsReadiness: Bool = false, holdsStop: Bool = false
  ) {
    self.unwrittenLessons = unwrittenLessons
    self.unreachableLessons = unreachableLessons
    self.readiness = readiness
    self.holdsReadiness = holdsReadiness
    self.session = session
    self.blockStory = blockStory
    self.decided = decided
    self.opened = opened
    self.openings = openings
    self.openError = openError
    self.writeOutcome = writeOutcome
    self.extraBlock = extraBlock
    self.today = today
    self.holdsOpening = holdsOpening
    self.holdsStop = holdsStop
  }

  func serve(_ today: TodayContent) {
    self.today = today
  }

  func decide(_ change: TodayView.PlanChange) {
    decided = change
  }

  /// Until `count` calls are held.
  func waitForHeldCall(
    count: Int = 1, file: StaticString = #filePath, line: UInt = #line
  ) async throws {
    try await waitForTestCondition(
      "Study API never received the held calls", file: file, line: line
    ) {
      await self.heldCallCount >= count
    }
  }

  var heldCallCount: Int { heldCalls.count }
  private(set) var completedOpenings = 0
  private var completedStops = 0
  private var completedSuggestedAnswers = 0

  /// The first call still held goes on.
  func releaseHeldCall(file: StaticString = #filePath, line: UInt = #line) async {
    guard !heldCalls.isEmpty else { return }
    let before = completedOpenings + completedStops
    heldCalls.removeFirst().resume()
    _ = try? await waitForTestCondition(
      "The released study operation did not finish", file: file, line: line
    ) {
      await self.completedOpenings + self.completedStops > before
    }
  }

  private func holdIfAsked() async {
    if holdsOpening {
      await hold()
    }
  }

  /// One call waits here until `releaseHeldCall()`.
  private func hold() async {
    await withTestVoidContinuation { continuation in
      heldCalls.append(continuation)

    }
  }

  func waitForHeldReadiness(file: StaticString = #filePath, line: UInt = #line) async {
    guard heldReadiness == nil else {
      return
    }

    await withTestVoidContinuation(file: file, line: line) { readinessWaiter = $0 }
  }

  func releaseReadiness() {
    heldReadiness?.resume()
    heldReadiness = nil
  }

  func failTodayReads() {
    failsTodayReads = true
  }

  func holdNextTodayRead() {
    holdsNextTodayRead = true
  }

  func waitForHeldTodayRead(file: StaticString = #filePath, line: UInt = #line) async {
    guard heldTodayRead == nil else {
      return
    }

    await withTestVoidContinuation(file: file, line: line) { todayReadWaiter = $0 }
  }

  func releaseTodayRead() {
    heldTodayRead?.resume()
    heldTodayRead = nil
  }

  func getToday(token: String, timeZone: String) async throws -> TodayContent {
    todayReads += 1
    let served = today

    if failsTodayReads {
      throw APIError.network
    }

    if holdsNextTodayRead {
      holdsNextTodayRead = false

      await withTestVoidContinuation { continuation in
        heldTodayRead = continuation
        todayReadWaiter?.resume()
        todayReadWaiter = nil
      }
    }

    return served
  }

  func openDay(
    token: String, goalID: String, shownDate: String, timeZone: String, target: DayTarget?
  ) async throws -> OpenedStudyDay {
    switch target {
    case .next(let ref): openedTargets.append("next:\(ref.position)")
    case .ref(let ref): openedTargets.append("ref:\(ref.position)")
    case nil: openedTargets.append("none")
    }

    defer { completedOpenings += 1 }
    await holdIfAsked()

    guard let opened else {
      throw APIError.unavailable
    }

    return opened
  }

  func openBlock(token: String, target: StudyBlockOpeningTarget, timeZone: String) async throws
    -> StudyBlockOpening
  {
    switch target {
    case .next(let next):
      openedBlocks.append("next:\(next.expectedBlockId ?? "")@\(next.sessionId)")
    case .block(let block): openedBlocks.append("block:\(block.blockId)")
    case .mission(let mission): openedBlocks.append("mission:\(mission.blockId)")
    }

    defer { completedOpenings += 1 }
    await holdIfAsked()

    if let openError {
      throw openError
    }

    guard !openings.isEmpty else {
      throw APIError.unavailable
    }

    return openings.removeFirst()
  }

  func addExtraBlock(token: String, sessionID: String, timeZone: String) async throws -> StudyBlock?
  {
    guard let extraBlock else {
      throw APIError.unavailable
    }

    return extraBlock
  }

  func answerSkip(_ status: StudySkipResult.Status, with next: TodayContent) {
    skipReply = (status, next)
  }

  func setBlockSkipped(token: String, request: StudySkipRequest) async throws -> StudySkipResult {
    guard let (status, next) = skipReply else { throw APIError.unavailable }

    skipRequests.append(request)
    today = next
    return StudySkipResult(status: status)
  }

  func catchUp(token: String, sessionID: String, timeZone: String) async throws {}
  func stop(token: String, sessionID: String, timeZone: String) async throws {
    defer { completedStops += 1 }
    if holdsStop {
      await hold()
    }

    // As URLSession does, a request whose task was canceled meanwhile doesn't arrive.
    try Task.checkCancellation()
    stoppedSessions.append(sessionID)
  }

  func getSession(token: String, sessionID: String) async throws -> StudyDay {
    guard let session else {
      throw APIError.unavailable
    }

    return session
  }

  func getSummary(token: String, sessionID: String) async throws -> SessionSummary {
    throw APIError.unavailable
  }

  func getBlockStory(token: String, block: CompletedStudyBlock) async throws -> CompletionStory? {
    blockStoryReads.append(block)
    return blockStory
  }

  func claimSummaryVisit(
    token: String, sessionID: String, visitID: UUID, kind: SummaryVisitKind
  ) async throws -> SummaryVisitDecision {
    throw APIError.unavailable
  }

  func lessonReadiness(token: String, lessonID: String) async throws
    -> Components.Schemas.LessonReadiness
  {
    if holdsReadiness {
      await withTestVoidContinuation { continuation in
        heldReadiness = continuation
        readinessWaiter?.resume()
        readinessWaiter = nil
      }
    }

    return readiness
  }

  func followWriting(token: String, lessonID: String, run: String?) async throws
    -> Components.Schemas.LessonReadiness
  {
    if unreachableLessons.contains(lessonID) {
      throw APIError.network
    }

    return unwrittenLessons.contains(lessonID)
      ? .init(alternative: nil, generationId: nil, kind: .lesson, setAside: false, status: .failed)
      : readiness
  }

  func writeLesson(token: String, lessonID: String) async throws -> LessonWritingOutcome {
    writtenLessons.append(lessonID)
    return writeOutcome
  }

  func startWriting(token: String, blockID: String) async throws -> WritingStart {
    .ready(admissionId: "admission-\(blockID)")
  }

  func prepareLessons(token: String, goalID: String) async throws {
    preparedGoals.append(goalID)
  }

  func answerUploadRequest(token: String, goalID: String, sourceIDs: [String]) async throws
    -> UploadAnswer
  { .answered }
  func dismissUploadRequest(token: String, goalID: String) async throws {}

  func answerSuggestedGoal(token: String, suggestionID: String, accepted: Bool) async throws {
    defer { completedSuggestedAnswers += 1 }
    let fails = failsSuggestedAnswer
    if holdsSuggestedAnswer {
      holdsSuggestedAnswer = false
      await withTestVoidContinuation { continuation in
        heldSuggestedAnswer = continuation
        suggestedAnswerWaiter?.resume()
        suggestedAnswerWaiter = nil
      }
    }

    if fails {
      throw APIError.network
    }

    if accepted {
      acceptedSuggestions.append(suggestionID)
    }
  }

  func failSuggestedAnswers(_ fails: Bool = true) {
    failsSuggestedAnswer = fails
  }

  func holdNextSuggestedAnswer() {
    holdsSuggestedAnswer = true
  }

  func waitForHeldSuggestedAnswer(file: StaticString = #filePath, line: UInt = #line) async {
    if heldSuggestedAnswer == nil {
      await withTestVoidContinuation(file: file, line: line) { suggestedAnswerWaiter = $0 }
    }
  }

  func releaseHeldSuggestedAnswer(file: StaticString = #filePath, line: UInt = #line) async {
    let before = completedSuggestedAnswers
    heldSuggestedAnswer?.resume()
    heldSuggestedAnswer = nil
    _ = try? await waitForTestCondition(
      "The released suggestion answer did not finish", file: file, line: line
    ) {
      await self.completedSuggestedAnswers > before
    }
  }
  func markMilestoneShown(token: String, milestoneID: String) async throws {}

  func getWeeklyRecap(token: String, goalID: String?) async throws -> WeeklyRecap {
    throw APIError.unavailable
  }

  func getLanguageToday(token: String, goalID: String) async throws -> LanguageTodayView {
    throw APIError.unavailable
  }

  func decidePlanChange(
    token: String, goalID: String, changeID: String, decision: PlanChangeDecision,
    quote: PlanChangeQuote?
  ) async throws -> TodayView.PlanChange? {
    sentQuotes.append(quote)
    return decided
  }
}

extension MutationResult {
  fileprivate var destination: Value? {
    if case .done(let value) = self { value } else { nil }
  }
}

/// A practice finished with the day's next lesson held by the free cap and a practice left.
@MainActor
private func heldPracticeCompletion() throws -> BlockMoment {
  let done = blockJSON(
    position: 0, kind: "practice", status: "completed", id: "b0", lessonID: nil,
    planItemID: nil, checkpoint: nil)
  let lesson = blockJSON(
    position: 1, kind: "learn", status: "pending", id: "b1", lessonID: "l1", planItemID: nil,
    checkpoint: nil)
  let free = blockJSON(
    position: 2, kind: "practice", status: "pending", id: "b2", lessonID: nil, planItemID: nil,
    checkpoint: nil)
  return try decode(
    """
    {"blockId":"b0","brainPower":10,"ceremony":null,"certificates":[],
    "blocks":[\(done),\(lesson),\(free)],
    "dayProgress":{"catchUp":null,"lead":"left","lessonsComing":false,"percent":33},
    "sessionBar":{"completed":1,"total":3},"sessionId":"s1","localDate":"2026-09-30","goalId":null,
    "finishedChapterId":null,"alternativePosition":2,
    "held":{"status":"limitReached","limit":{"availableAt":null,"limit":3,"period":"day",
    "resource":"lessonStart","tier":"free"}},"deferredLessonsCount":0,
    "minutes":{"dailyGoal":30,"done":10,"left":20,"planned":30},
    "next":{"block":\(lesson),"opensInPlayer":true,"target":{"kind":"block","blockId":"b1"}},
    "completedMissions":[],"correct":1,"fullMeal":{"bonus":0,"paid":false},"missions":[],
    "nextBlockId":"b1","reached":null,"sessionCompleted":false,"total":1}
    """)

}
