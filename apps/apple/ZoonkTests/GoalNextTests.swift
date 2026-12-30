import XCTest

@testable import Zoonk

final class GoalNextTests: XCTestCase {
  private func goalNexts() throws -> [String: GoalNext] {
    try JSONDecoder().decode(
      [String: Components.Schemas.GoalNext].self, from: StudyFixtures.data("goal-next")
    ).mapValues { try GoalNext($0) }
  }

  private func study(_ name: String) throws -> StudyNext {
    guard case .study(let next) = try goalNexts()[name] else { return try XCTUnwrap(nil, name) }
    return next
  }

  func testEveryFixtureKeepsItsStopsThroughTheGeneratedClient() throws {
    let generated = try JSONDecoder().decode(
      [String: Components.Schemas.GoalNext].self, from: StudyFixtures.data("goal-next"))

    for (name, next) in try goalNexts() {
      guard case .study(let study) = next else { continue }
      guard case .GoalNextStudy(let sent) = generated[name] else {
        XCTFail("\(name) has no block in the client")
        continue
      }

      XCTAssertEqual(study.block.stops.map(\.key), sent.block.stops.map(\.key), name)
      XCTAssertEqual(study.review?.stop.key, sent.review?.value1.key, name)
      XCTAssertEqual(study.returning?.key, sent.returning?.value1.key, name)
      XCTAssertNotNil(study.next, name)
    }
  }

  func testOnlyTheLessonsCoreHoldsAreHeld() throws {
    let stops = try study("lesson-held").block.stops

    XCTAssertEqual(stops.map { $0.hold != nil }, [false, true, true])
    XCTAssertEqual(stops[1].hold?.helpLimit, .limitReached(period: .total, tier: .guest))
  }

  func testTheDaysReviewTakesItsPlaceAmongTheBlocksStops() throws {
    let next = try study("review-next")

    XCTAssertEqual(next.next?.kind, .review)
    XCTAssertEqual(next.stops.map(\.kind), [.lesson, .lesson, .review, .lesson])
    XCTAssertEqual(next.block.stops.count, 3)
  }

  /// A dated mock is over the block, in place of the wait for lessons and of a finished plan, and
  /// starts, skips and moves by its own key.
  func testADatedMockComesNextWithOrWithoutABlock() throws {
    let nexts = try goalNexts()

    for name in ["dated-mock", "dated-mock-preparing", "dated-mock-finished"] {
      let next = try XCTUnwrap(nexts[name], name)
      let mock = try XCTUnwrap(next.upNext, name)
      let shown = try XCTUnwrap(next.open, name)

      XCTAssertEqual(mock.kind, .mock, name)
      XCTAssertEqual(mock.key, next.datedMock?.key, name)
      XCTAssertEqual(shown.startableStop(mock.key)?.key, mock.key, name)
      XCTAssertTrue(shown.isDated(mock), name)
      XCTAssertFalse(shown.blockStops.contains { $0.key == mock.key }, name)
    }
  }

  /// The day's mistakes are listed over the block, a run under way included, and a lesson comes next.
  func testTheDaysMistakesWaitOverTheBlock() throws {
    for name in ["mistakes-waiting", "mistakes-under-way"] {
      let next = try study(name)
      let mistakes = try XCTUnwrap(next.mistakes, name)

      XCTAssertEqual(mistakes.kind, .mistakes, name)
      XCTAssertEqual(next.next?.kind, .lesson, name)
      XCTAssertEqual(next.stops.first?.key, mistakes.key, name)
      XCTAssertTrue(next.isOwn(mistakes), name)
      XCTAssertFalse(next.blockStops.contains { $0.key == mistakes.key }, name)
      XCTAssertEqual(next.startableStop(mistakes.key)?.key, mistakes.key, name)
    }

    let mistakes = try XCTUnwrap(try study("mistakes-waiting").mistakes)
    let preparing = GoalNext.preparing(writing: false, mistakes: mistakes)

    XCTAssertEqual(preparing.upNext?.key, mistakes.key)
    XCTAssertEqual(preparing.stops.map(\.key), [mistakes.key])
  }

  func testEveryLearnFixtureKeepsItsStageThroughTheGeneratedClient() throws {
    let views = try StudyFixtures.learnViews()
    XCTAssertEqual(views["mid-stage"]?.week.daysStudied, 3)
    XCTAssertEqual(views["your-page"]?.pageMission?.next, .line)
    XCTAssertEqual(views["your-page"]?.pageMission?.done, 1)
    XCTAssertEqual(views["mock-next"]?.sessionNext.open?.next?.kind, .mock)
    XCTAssertEqual(views["mock-next"]?.stage?.stops.count, 4)
    XCTAssertNotNil(views["lesson-held"]?.next?.hold?.limit.availableAt)
    XCTAssertNil(views["lessons-not-outlined"]?.sessionNext.open)
    XCTAssertNil(views["finished-next-level"]?.sessionNext.open)
    XCTAssertNil(views["finished-next-level"]?.coverStop)
    let fight = try XCTUnwrap(views["finished-fights-left"]?.coverStop)
    XCTAssertEqual(fight.kind, .trickster)
    XCTAssertTrue(fight.canStart)
    let lists = try JSONDecoder().decode(
      [String: Components.Schemas.GoalStages].self, from: StudyFixtures.data("goal-stages"))
    XCTAssertTrue(
      try XCTUnwrap(lists["topics-ahead"]).stages.contains { $0.number != $0.lastNumber })
    let picks = try JSONDecoder().decode(
      [String: Components.Schemas.PickedStage].self, from: StudyFixtures.data("picked-stage")
    )
    .mapValues { try PracticeJSON.recode($0, as: PickedStage.self) }
    XCTAssertEqual(picks["ahead"]?.stage.number, 12)
  }

  func testEveryStopOfABlockIsFreeToStartAndADaysReviewWaitsForItsLesson() throws {
    let next = try study("mid-block-review-later")

    XCTAssertTrue(next.block.stops.filter { $0.status != .done }.allSatisfy(\.canStart))
    XCTAssertEqual(next.review?.stop.canStart, false, "It waits for the day's first lesson")
  }

  func testALessonThatCameBackIsOfferedAfterTheBlockAndNeverCounted() throws {
    let next = try study("returning-lesson")
    let returning = try XCTUnwrap(next.returning)

    XCTAssertEqual(next.stops.last?.key, returning.key)
    XCTAssertFalse(next.block.stops.contains(returning))
  }

  func testAFinishedGoalKeepsTheFightsStillToWin() throws {
    guard case .finished(let finished, _) = try goalNexts()["finished-fights-left"] else {
      return XCTFail("The goal isn't finished")
    }

    XCTAssertFalse(finished.fights.isEmpty)
    XCTAssertTrue(finished.stops.allSatisfy { $0.kind == .trickster && $0.canStart })
  }

  /// They're among what's left, so the way on to the next level stays first.
  func testAFinishedGoalListsTheDaysMistakesUnderItsWayOn() throws {
    let next = try XCTUnwrap(try goalNexts()["mistakes-finished"])

    XCTAssertNil(next.upNext)
    XCTAssertEqual(next.stops.map(\.kind), [.mistakes])
    XCTAssertTrue(next.stops.allSatisfy(\.canStart))
  }

  func testAFinishedGoalKeepsItsOffer() throws {
    let nexts = try goalNexts()

    XCTAssertEqual(nexts["finished"], .finished(FinishedNext()))
    // Lessons on their way keep the stage they're in over the wait.
    XCTAssertEqual(nexts["preparing-writing"]?.isWriting, true)
    XCTAssertEqual(nexts["preparing-writing"]?.stage?.number, 2)

    func offer(_ name: String) -> NextLevelOffer? {
      if case .finished(let next, _) = nexts[name] { next.offer } else { nil }
    }

    guard case .level(let level)? = offer("finished-level"),
      case .aim(let aim)? = offer("finished-aim"),
      case .related(let related)? = offer("finished-related")
    else { return XCTFail("An offer was lost") }

    XCTAssertEqual(level.title, "Living on dividends")
    XCTAssertEqual(level.field?.title, "Stock market")
    XCTAssertEqual(aim.to, "B2")
    XCTAssertEqual(related.courses.map(\.title), ["Personal finance", "Accounting"])
  }

  /// An exam's last 30 days show on Today whatever comes next: a block, lessons still on the way, or
  /// a finished goal.
  func testTheExamLineComesWithLessonsOnTheWayAndAFinishedGoal() throws {
    let exam = #"{"daysLeft": 12, "estimated": false, "name": "ENEM"}"#
    let preparing = try JSONDecoder().decode(
      GoalNext.self,
      from: Data(#"{"status": "preparing", "writing": true, "exam": \#(exam)}"#.utf8))
    let finished = try JSONDecoder().decode(
      GoalNext.self,
      from: Data(
        #"{"status": "finished", "fights": [], "offer": null, "returning": null, "exam": \#(exam)}"#
          .utf8))

    XCTAssertEqual(preparing.exam?.daysLeft, 12)
    XCTAssertTrue(preparing.isWriting)
    XCTAssertEqual(finished.exam?.name, "ENEM")
  }

  func testAStageFinishedAheadKeepsTheGoalCountAndReturnsToTheUnfinishedStage() throws {
    let story = try StudyFixtures.story("stage-end-ahead")
    let lessons: [Int] = story.shownBeats.compactMap {
      guard case .done(let beat) = $0 else { return nil }
      return beat.movedStage?.goalLessonsDone
    }
    let ends: [StoryBeat.Block.End] = story.shownBeats.compactMap {
      guard case .block(let beat) = $0 else { return nil }
      return beat.stage
    }
    XCTAssertEqual(lessons, [46])
    XCTAssertEqual(ends.map(\.number), [14])
    XCTAssertEqual(ends.first?.road.current?.number, 11)
    XCTAssertEqual(ends.first?.goal.after, 0.4423)
  }

  /// The story leaves out a beat it can't read, so a lost one would show as a missing screen.
  func testEveryStoryFixtureKeepsItsBeats() throws {
    let stories = try XCTUnwrap(
      JSONSerialization.jsonObject(with: StudyFixtures.data("completion-stories")) as? [String: Any]
    )
    var screens = Set<String>()

    for (name, value) in stories {
      guard let story = (value as? [String: Any])?["story"] as? [String: Any] else { continue }
      let sent = try XCTUnwrap(story["beats"] as? [[String: Any]], name)
      let read = try JSONDecoder().decode(
        CompletionStory.self, from: JSONSerialization.data(withJSONObject: story))

      XCTAssertEqual(read.beats.map(\.screen), sent.compactMap { $0["kind"] as? String }, name)
      screens.formUnion(read.beats.map(\.screen))
    }

    XCTAssertTrue(screens.isSuperset(of: ["week", "block", "stageWon", "nextLevel"]))
  }
}
