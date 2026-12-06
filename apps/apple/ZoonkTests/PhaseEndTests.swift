import SwiftUI
import XCTest
import ZoonkAPI

@testable import Zoonk

final class PhaseEndTests: XCTestCase {
  func testAnUnknownFutureReasonSurvivesTheGeneratedDecoder() throws {
    let json = phase(0, kind: "learn", state: "leftOut", end: nil)
      .replacingOccurrences(
        of: "\"notPlannedReason\":null", with: "\"notPlannedReason\":\"futureReason\""
      )
      .replacingOccurrences(
        of: "\"name\": null",
        with:
          "\"name\": \"Science\", \"chapterCount\":0, \"hours\":1, \"milestone\":null, \"short\":null"
      )
    let decoded = try JSONDecoder().decode(Components.Schemas.PlanPhase.self, from: Data(json.utf8))
    let recoded = try PracticeJSON.recode(decoded) as PlanPhase
    XCTAssertEqual(recoded.notPlannedReason, "futureReason")
  }

  func testALearningPhaseEndsOnAnEstimateWhileItsChallengeIsAhead() throws {
    let plan = try plan(phases: [
      phase(0, kind: "learn", state: "current", end: "2027-01-20", challenge: "2027-01-22"),
      phase(1, kind: "learn", state: "upcoming", end: "2027-02-05"),
      phase(2, kind: "learn", state: "upcoming", end: "2027-04-10"),
      phase(3, kind: "learn", state: "upcoming", end: "2027-06-01"),
    ])

    XCTAssertEqual(
      plan.phaseEnd(plan.phases[0]),
      end("2027-01-22", estimate: true, current: true),
      "the challenge's day, after the last lesson's, ends the phase")
    XCTAssertEqual(plan.phaseEnd(plan.phases[0])?.shown, "Fri, Jan 22")
    XCTAssertEqual(plan.phaseEnd(plan.phases[0])?.line, "Ends Fri, Jan 22")
    XCTAssertEqual(plan.phaseEnd(plan.phases[0])?.spoken, "Ends around Fri, Jan 22")
    XCTAssertEqual(
      plan.phaseEnd(plan.phases[1])?.shown, "Feb 2027",
      "a phase ahead by its month and year, however near")
    XCTAssertEqual(plan.phaseEnd(plan.phases[2])?.shown, "Apr 2027")
    XCTAssertEqual(plan.phaseEnd(plan.phases[2])?.line, "Ends Apr 2027")
    XCTAssertEqual(plan.phaseEnd(plan.phases[2])?.spoken, "Ends around Apr 2027")
    XCTAssertEqual(
      plan.phaseEnd(plan.phases[3])?.shown, "Jun 2027",
      "the last phase shows its end too, though the finish row shows the plan's")
  }

  func testAnExamPhaseEndsOnABookedDay() throws {
    let plan = try plan(phases: [
      phase(0, kind: "foundations", state: "done", end: "2027-01-02"),
      phase(1, kind: "gaps", state: "current", end: "2027-02-16"),
      phase(2, kind: "finalStretch", state: "upcoming", end: "2027-11-10"),
    ])

    XCTAssertNil(plan.phaseEnd(plan.phases[0]), "nothing for a phase behind")
    XCTAssertEqual(plan.phaseEnd(plan.phases[1])?.shown, "Tue, Feb 16")
    XCTAssertEqual(plan.phaseEnd(plan.phases[1])?.spoken, "Ends Tue, Feb 16")
    XCTAssertEqual(plan.phaseEnd(plan.phases[1])?.line, "Ends Tue, Feb 16")
    XCTAssertEqual(
      plan.phaseEnd(plan.phases[2])?.shown, "Nov 2027",
      "a booked day ahead is still said by its month and year")
  }

  func testALastPhaseWithoutADayOfItsOwnEndsWithThePlan() throws {
    let plan = try plan(phases: [
      phase(0, kind: "learn", state: "current", end: "2027-02-16"),
      phase(1, kind: "learn", state: "upcoming", end: nil),
    ])

    XCTAssertEqual(plan.phaseEnd(plan.phases[1])?.shown, "Nov 2027")
  }

  // The web's shapes (`packages/learn/src/journey/phase-dates.test.ts`), on this plan's week of
  // Jan 4, 2027. A short plan's days aren't here: the app doesn't plan a test days away yet.

  func testAPhaseUnderWayIsNamedByItsDayWithNoEstimate() throws {
    let plan = try plan(phases: [phase(0, kind: "foundations", state: "current", end: "2027-01-10")]
    )

    XCTAssertEqual(
      plan.phaseEnd(plan.phases[0]), end("2027-01-10", estimate: false, current: true))
  }

  func testAPhaseBehindTheLearnerOrLeftOutHasNoDate() throws {
    let plan = try plan(phases: [
      phase(0, kind: "learn", state: "done", end: "2026-12-01"),
      phase(1, kind: "learn", state: "unfinished", end: "2026-12-20"),
      phase(2, kind: "learn", state: "leftOut", end: "2027-01-20"),
      phase(3, kind: "learn", state: "current", end: "2027-02-01"),
    ])

    XCTAssertNil(plan.phaseEnd(plan.phases[0]))
    XCTAssertNil(plan.phaseEnd(plan.phases[1]))
    XCTAssertNil(plan.phaseEnd(plan.phases[2]))
  }

  func testAPhaseAheadIsSaidByItsMonthHoweverNearItEnds() throws {
    let plan = try plan(phases: [
      phase(0, kind: "learn", state: "current", end: "2027-01-10"),
      phase(1, kind: "learn", state: "upcoming", end: "2027-02-15"),
      phase(2, kind: "learn", state: "upcoming", end: "2027-02-16"),
    ])

    XCTAssertEqual(plan.phaseEnd(plan.phases[1]), end("2027-02-15", estimate: true, grain: .month))
    XCTAssertEqual(plan.phaseEnd(plan.phases[2]), end("2027-02-16", estimate: true, grain: .month))
  }

  func testALearningPhaseUnderWayHasItsOwnDayWhileNoChallengeIsAhead() throws {
    let plan = try plan(phases: [phase(0, kind: "learn", state: "current", end: "2027-01-20")])

    XCTAssertEqual(
      plan.phaseEnd(plan.phases[0]), end("2027-01-20", estimate: false, current: true))
  }

  func testAFarEstimatedEndOfThePhaseUnderWayIsSaidByItsDay() throws {
    let plan = try plan(phases: [
      phase(0, kind: "learn", state: "current", end: "2027-04-20", challenge: "2027-05-01")
    ])

    XCTAssertEqual(
      plan.phaseEnd(plan.phases[0]), end("2027-05-01", estimate: true, current: true))
  }

  func testAFarEndOfThePhaseUnderWayThatIsntAnEstimateKeepsItsDay() throws {
    let plan = try plan(phases: [phase(0, kind: "learn", state: "current", end: "2027-08-14")])

    XCTAssertEqual(
      plan.phaseEnd(plan.phases[0]), end("2027-08-14", estimate: false, current: true))
  }

  func testAChallengeOnItsPhasesLastDayKeepsThatDay() throws {
    let plan = try plan(phases: [
      phase(0, kind: "learn", state: "current", end: "2027-01-20", challenge: "2027-01-20")
    ])

    XCTAssertEqual(
      plan.phaseEnd(plan.phases[0]), end("2027-01-20", estimate: true, current: true))
  }

  func testAPhaseIsLeftAtItsLastLessonOnceItsChallengeIsBehind() throws {
    let plan = try plan(phases: [
      phase(
        0, kind: "learn", state: "current", end: "2027-01-20", challenge: "2027-01-22",
        challengeState: "done")
    ])

    XCTAssertEqual(
      plan.phaseEnd(plan.phases[0]), end("2027-01-20", estimate: false, current: true))
  }

  func testAPhaseAfterTheExamIsEstimatedLikeALearningPhase() throws {
    let plan = try plan(phases: [
      phase(0, kind: "gaps", state: "current", end: "2027-01-20"),
      phase(1, kind: "afterExam", state: "upcoming", end: "2027-02-01"),
    ])

    XCTAssertEqual(plan.phaseEnd(plan.phases[1]), end("2027-02-01", estimate: true, grain: .month))
  }

  func testTheLastPhaseBeforeTheExamEndsWithThePlanWhateverComesAfter() throws {
    let plan = try plan(
      phases: [
        phase(0, kind: "learn", state: "current", end: nil),
        phase(1, kind: "afterExam", state: "upcoming", end: nil),
      ], estimateEnd: "2027-02-01")

    XCTAssertEqual(plan.phaseEnd(plan.phases[0]), end("2027-02-01", estimate: true, grain: .month))
  }

  func testAPhaseStillBeingPlannedHasNoDate() throws {
    let plan = try plan(phases: [
      phase(0, kind: "learn", state: "upcoming", end: nil),
      phase(1, kind: "learn", state: "upcoming", end: nil),
    ])

    XCTAssertNil(plan.phaseEnd(plan.phases[0]))
  }

  func testAFinishedPlanEndsOnItsCompletionDay() throws {
    let plan = try goalPlanFixture(
      targetDate: "2027-11-14", end: "finished", finishedOn: "2027-02-05")

    let finish = try XCTUnwrap(plan.roadmapFinish(isExam: false))
    XCTAssertEqual(finish.isoDate, "2027-02-05")
    XCTAssertFalse(finish.estimate)
    XCTAssertEqual(finish.grain, .day)
    XCTAssertEqual(plan.roadmapFinish(isExam: true)?.isoDate, "2027-11-14")
  }

  func testAFinishedPlanWithoutAKnownCompletionDayHasNoFinishDate() throws {
    let plan = try goalPlanFixture(targetDate: "2027-11-14", end: "finished")

    XCTAssertNil(plan.roadmapFinish(isExam: false))
  }

  func testTheFinishIsTheExamsDateAnEstimateWhenTheDateIs() throws {
    let plan = try goalPlanFixture(targetDate: "2027-11-14", targetDateEstimated: true)

    XCTAssert(plan.roadmapFinish(isExam: true)! == ("2027-11-14", true, .day))
  }

  func testTheFinishIsThePlansOwnEndAboutSaidByItsMonthHoweverNear() throws {
    let near = try goalPlanFixture(estimateEnd: "2027-02-10")
    let far = try goalPlanFixture(estimateEnd: "2027-11-14")

    XCTAssert(near.roadmapFinish(isExam: false)! == ("2027-02-10", true, .month))
    XCTAssert(far.roadmapFinish(isExam: false)! == ("2027-11-14", true, .month))
  }

  func testTheFinishYearsAwayIsSaidByItsYear() throws {
    let plan = try goalPlanFixture(estimateEnd: "2031-03-01", precision: "year")

    XCTAssert(plan.roadmapFinish(isExam: false)! == ("2031-03-01", true, .year))
  }

  func testTheFinishIsDatedAsCoreForecastsIt() throws {
    let near = try goalPlanFixture(estimateEnd: "2027-02-10", precision: "month")

    XCTAssert(near.roadmapFinish(isExam: false)! == ("2027-02-10", true, .month))
  }

  func testThePhaseUnderWayIsSaidByItsDayWhereverItEnds() throws {
    let phases = [
      phase(0, kind: "learn", state: "current", end: "2027-02-12", challenge: "2027-02-13")
    ]
    let own = try goalPlanFixture(phases: phases, estimateEnd: "2027-06-01", precision: "month")
    let finishing = try goalPlanFixture(
      phases: phases, estimateEnd: "2027-02-13", precision: "month")

    XCTAssertEqual(own.phaseEnd(own.phases[0])?.shown, "Sat, Feb 13")
    XCTAssertEqual(finishing.phaseEnd(finishing.phases[0])?.shown, "Sat, Feb 13")
  }

  func testAPlanFinishingPastTheYearsItLaysOutEndsOpen() throws {
    let plan = try goalPlanFixture(estimateEnd: nil, finishReason: "beyondHorizon")

    XCTAssertNil(plan.roadmapFinish(isExam: false))
    XCTAssertTrue(plan.finishesLater)
    XCTAssertFalse(try goalPlanFixture(estimateEnd: nil, finishReason: "noStudyDays").finishesLater)
  }

  func testAPhaseYearsAwayNamesOnlyItsYear() throws {
    let plan = try plan(phases: [
      phase(0, kind: "learn", state: "current", end: "2027-01-20"),
      phase(1, kind: "learn", state: "upcoming", end: "2030-05-10", precision: "year"),
    ])

    let end = try XCTUnwrap(plan.phaseEnd(plan.phases[1]))
    XCTAssertEqual(end.shown, "2030")
    XCTAssertEqual(end.line, "Ends 2030")
    XCTAssertEqual(end.spoken, "Ends around 2030")
  }

  func testAPhaseWhoseWorkHasNoDayYetComesLater() throws {
    let plan = try plan(phases: [
      phase(0, kind: "learn", state: "current", end: "2027-01-20"),
      phase(1, kind: "learn", state: "upcoming", end: nil, later: true),
    ])

    XCTAssertEqual(plan.phaseEnd(plan.phases[1]), .later)
    XCTAssertEqual(PhaseEnd.later.line, "Ends later")
  }

  func testThereIsNoFinishWithoutADateOrAnEndOrForAnExamWithoutItsDate() throws {
    XCTAssertNil(try goalPlanFixture(estimateEnd: nil).roadmapFinish(isExam: false))
    XCTAssertNil(try goalPlanFixture(estimateEnd: "2027-02-10").roadmapFinish(isExam: true))
  }

  func testAnExamPhaseEndingOnItsChallengesDayIsAnEstimate() throws {
    let plan = try plan(phases: [
      phase(0, kind: "foundations", state: "current", end: "2027-01-20", challenge: "2027-01-22")
    ])

    XCTAssertEqual(
      plan.phaseEnd(plan.phases[0]), end("2027-01-22", estimate: true, current: true))
  }

  func testAnExamPhaseAheadEndingOnItsChallengesDayIsAnEstimateAsTheChallengesRowIs() throws {
    let plan = try plan(phases: [
      phase(0, kind: "foundations", state: "current", end: "2027-01-20"),
      phase(1, kind: "gaps", state: "upcoming", end: "2027-07-16", challenge: "2027-07-16"),
    ])

    XCTAssertEqual(
      plan.phaseEnd(plan.phases[1]), end("2027-07-16", estimate: true, grain: .month))
  }

  func testAChallengeWhosePhaseComesLaterDecodesWithNoDayAndNoPage() throws {
    let json = phase(1, kind: "learn", state: "upcoming", end: nil, later: true)
      .replacingOccurrences(
        of: "\"checkpoint\": null",
        with: """
          "checkpoint": { "date": null, "later": true, "locked": false, "planItemId": null,
            "precision": null, "state": "upcoming", "when": "date" }
          """
      )
      .replacingOccurrences(
        of: "\"name\": null",
        with:
          "\"name\": \"Science\", \"chapterCount\":0, \"hours\":1, \"milestone\":null, \"short\":null"
      )
    let decoded = try JSONDecoder().decode(Components.Schemas.PlanPhase.self, from: Data(json.utf8))
    let checkpoint = try XCTUnwrap((try PracticeJSON.recode(decoded) as PlanPhase).checkpoint)

    XCTAssertEqual(checkpoint.later, true)
    XCTAssertNil(checkpoint.planItemId)
    XCTAssertNil(checkpoint.date)
  }

  func testEveryPhaseOfAPlanWhoseDateIsAnEstimateIsOne() throws {
    let plan = try goalPlanFixture(
      phases: [phase(0, kind: "foundations", state: "current", end: "2027-01-10")],
      targetDate: "2027-11-14", targetDateEstimated: true)

    XCTAssertEqual(
      plan.phaseEnd(plan.phases[0]), end("2027-01-10", estimate: true, current: true))
  }

  /// The phase under way is said by its day with its weekday, as main's `PhaseWhen`.
  private func end(
    _ isoDate: String, estimate: Bool, grain: DateGrain = .day, current: Bool = false
  ) -> PhaseEnd {
    PhaseEnd(isoDate, estimate: estimate, grain: grain, today: "2027-01-04", weekday: current)
  }

  func testTheTricksterComesBeforeTheMockWhenItIsDueFirstOrWon() throws {
    func order(challenge: String?, state: String = "upcoming", mock: String?) throws -> Bool {
      let mocks =
        mock.map { "{ \"count\": 1, \"nextDate\": \"\($0)\" }" }
        ?? "{ \"count\": 0, \"nextDate\": null }"
      let json = phase(
        0, kind: "gaps", state: "current", end: "2027-03-03", challenge: challenge,
        challengeState: state
      )
      .replacingOccurrences(of: "{ \"count\": 0, \"nextDate\": null }", with: mocks)
      return try plan(phases: [json]).phases[0].tricksterBeforeMock
    }

    XCTAssertTrue(
      try order(challenge: "2026-12-04", mock: "2026-12-27"), "due today, before the mock")
    XCTAssertFalse(try order(challenge: "2027-03-03", mock: "2026-12-27"), "the mock comes first")
    XCTAssertFalse(
      try order(challenge: "2026-12-27", mock: "2026-12-27"), "the mock first on one day")
    XCTAssertTrue(try order(challenge: "2027-03-03", state: "done", mock: "2026-12-27"), "won")
    XCTAssertFalse(try order(challenge: "2026-12-04", mock: nil), "no mock to come before")
  }

  private func phase(
    _ index: Int, kind: String, state: String, end: String?, challenge: String? = nil,
    challengeState: String = "upcoming", precision: String? = nil, later: Bool = false
  ) -> String {
    let checkpoint =
      challenge.map {
        """
        { "date": "\($0)", "locked": false, "planItemId": "c\(index)", "state": "\(challengeState)",
          "when": "date" }
        """
      } ?? "null"

    return """
      { "notPlannedReason":null,"challengeLeftOut": false, "chapters": [], "checkpoint": \(checkpoint),
        "endDate": \(end.map { "\"\($0)\"" } ?? "null"), "index": \(index), "kind": "\(kind)", "leftOut": [],
        "lessonsDone": 0,
        "lessonsTotal": 10, "mocks": { "count": 0, "nextDate": null }, "name": null,
        "startDate": null, "state": "\(state)", "later": \(later),
        "precision": \(precision.map { "\"\($0)\"" } ?? "null") }
      """
  }

  private func plan(phases: [String], estimateEnd: String? = "2027-11-14") throws -> GoalPlan {
    try goalPlanFixture(phases: phases, estimateEnd: estimateEnd)
  }
}

final class PlanUnitCallDecodingTests: XCTestCase {
  /// A conversation-focused plan's focus, its calls' access and a unit's call read from the plan,
  /// and a plan without them still reads.
  func testAUnitCallAndTheFocusReadFromThePlan() throws {
    let chapter = """
      { "chapterId": "unit", "deeper": false, "far": false, "lessonsDone": 4, "lessonsTotal": 4,
        "nextDate": null, "skillId": null, "skills": [], "state": "done", "testedOut": false,
        "title": "Ordering food", "writing": false,
        "unitCall": { "minutes": 2, "state": "todo", "locked": false, "planItemId": null,
          "characterName": "Ana", "scenarioTitle": "Booking a table",
          "block": { "blockId": "block", "sessionId": "session" } } }
      """
    let phase = """
      { "notPlannedReason":null,"challengeLeftOut": false, "chapters": [\(chapter)],
        "checkpoint": null, "endDate": null, "index": 0, "kind": "learn", "leftOut": [],
        "lessonsDone": 4, "lessonsTotal": 10, "mocks": { "count": 0, "nextDate": null },
        "name": null, "startDate": null, "state": "current", "later": false, "precision": null }
      """

    let plain = try goalPlanFixture(phases: [phase])
    let call = try XCTUnwrap(plain.phases.first?.chapters.first?.unitCall)
    XCTAssertEqual(call.block, PlanUnitCall.Block(blockId: "block", sessionId: "session"))
    XCTAssertEqual(call.state, .todo)
    XCTAssertNil(plain.languageFocus)
    XCTAssertNil(plain.access?.callsRequirePlus)

    let focused = try goalPlanFixture(phases: [phase], languageFocus: "conversation")
    XCTAssertEqual(focused.languageFocus, .conversation)
    XCTAssertEqual(focused.access?.callsRequirePlus, true)
  }
}

/// A plan with these phases and nothing else to say.
func goalPlanFixture(
  phases: [String] = [], estimateEnd: String? = "2027-11-14", targetDate: String? = nil,
  targetDateEstimated: Bool = false, end planEnd: String? = nil, status: String = "onTrack",
  fitOffer: String? = nil, feasibility: String? = nil, studyDays: Int = 7,
  today: String = "2027-01-04", lessonsStudied: Int = 0, finishedOn: String? = nil,
  suggested: String? = nil, precision: String? = nil, finishReason: String? = nil,
  languageFocus: String? = nil
) throws -> GoalPlan {
  let end = estimateEnd.map { "\"\($0)\"" } ?? "null"
  let completion = finishedOn.map { "\"\($0)\"" } ?? "null"
  let over = planEnd.map { #"{"kind": "\#($0)", "finishedOn": \#(completion)}"# } ?? "null"
  let target = targetDate.map { "\"\($0)\"" } ?? "null"
  let json = """
    {
      "access": { "mocksRequirePlus": false\(languageFocus == nil ? "" : #", "callsRequirePlus": true"#) },
      "languageFocus": \(languageFocus.map { "\"\($0)\"" } ?? "null"),
      "areas": [], "bases": null, "course": null, "end": \(over),
      "estimate": {
        "endDate": \(end), "fullCourseEndDate": null,
        "precision": \(precision.map { "\"\($0)\"" } ?? "null"),
        "finishReason": \(finishReason.map { "\"\($0)\"" } ?? "null")
      },
      "examChoices": [], "examDocument": "notice", "feasibility": \(feasibility ?? "null"),
      "fitOffer": \(fitOffer ?? "null"),
      "goalId": "goal", "phases": [\(phases.joined(separator: ","))], "planId": "plan",
      "ready": true,
      "schedule": {
        "dailyMinutes": 30, "dailyTimes": [15, 30, 45], "fullCourse": false,
        "studyDays": \(studyDays),
        "targetDate": \(target), "targetDateEstimated": \(targetDateEstimated),
        "targetDateNamedMonth": false,
        "shape": {
          "canDiffer": true, "weekdayDays": [1, 2, 3, 4, 5], "weekdays": 30, "weekend": null,
          "weekendDays": [0, 6]
        },
        "weekdayMinutes": [30, 30, 30, 30, 30, 30, 30]
      },
      "status": { "kind": "\(status)" }, "suggestedTime": \(suggested ?? "null"),
      "steering": {
        "difficultyBias": "standard", "lessonsStudied": \(lessonsStudied), "practiceBias": "balanced",
        "skippedActivities": []
      },
      "tools": [], "week": { "days": [], "startDate": "\(today)" },
      "weekTime": { "studiedMinutes": 0, "targetMinutes": 210 }, "writtenPractice": null
    }
    """
  return try JSONDecoder().decode(GoalPlan.self, from: Data(json.utf8))
}
