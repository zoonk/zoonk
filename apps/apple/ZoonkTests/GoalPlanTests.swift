import XCTest

@testable import Zoonk

final class GoalPlanTests: XCTestCase {
  /// A path-only response leaves out the old timing fields: the plan reads its lesson counts.
  func testAPathOnlyPlanReadsItsLessonCounts() throws {
    let plan = try goalPlanFixture(known: 3, studied: 9, total: 48)

    XCTAssertEqual(plan.numbers.done, 12)
    XCTAssertEqual(plan.numbers.share, 0.25, accuracy: 0.0001)
    XCTAssertNil(plan.examDate)
    XCTAssertNil(plan.state)
  }

  /// A conversation-focused plan's focus, its calls' access and a unit's call read from the plan,
  /// and a plan without them still reads.
  func testAUnitCallAndTheFocusReadFromThePlan() throws {
    let chapter = """
      { "cells": null, "chapterId": "unit", "closers": [], "far": false, "key": "unit", "lessonsDone": 4,
        "lessonsTotal": 4, "skillId": null, "skills": [], "state": "done",
        "title": "Ordering food", "writing": false,
        "unitCall": { "minutes": 2, "state": "todo", "planItemId": null,
          "characterName": "Ana", "scenarioTitle": "Booking a table",
          "block": { "blockId": "block", "sessionId": "session" } } }
      """

    let plain = try goalPlanFixture(stages: [stageFixture(chapters: [chapter])])
    let call = try XCTUnwrap(plain.stages.first?.chapters.first?.unitCall)
    XCTAssertEqual(call.block, PlanUnitCall.Block(blockId: "block", sessionId: "session"))
    XCTAssertEqual(call.state, .todo)
    XCTAssertNil(plain.languageFocus)
    XCTAssertNil(plain.access?.callsRequirePlus)

    let focused = try goalPlanFixture(
      stages: [stageFixture(chapters: [chapter])], languageFocus: "conversation")
    XCTAssertEqual(focused.languageFocus, .conversation)
    XCTAssertEqual(focused.access?.callsRequirePlus, true)
  }

  func testOnlyACompletedSittingAsksWhetherToKeepStudying() throws {
    let betweenDays =
      #"{"date": "2020-01-01", "earlierNotice": false, "estimated": false, "namedMonth": false, "noSitting": null, "noticeDay": null, "over": false}"#
    let after = betweenDays.replacingOccurrences(of: #""over": false"#, with: #""over": true"#)

    let ending = betweenDays.replacingOccurrences(
      of: #""over": false"#, with: #""over": false, "overAt": 600"#)
    let plan = try goalPlanFixture(examDate: ending)
    let midnight = Date(timeIntervalSinceReferenceDate: 600)
    XCTAssertFalse(plan.isExamOver(at: midnight.addingTimeInterval(-1)))
    XCTAssertTrue(plan.isExamOver(at: midnight))

    XCTAssertFalse(try goalPlanFixture(examDate: betweenDays).isExamOver(at: .now))
    XCTAssertTrue(try goalPlanFixture(examDate: after).isExamOver(at: .now))
    XCTAssertFalse(try goalPlanFixture(examDate: after, keepsStudying: true).isExamOver(at: .now))
    XCTAssertFalse(try goalPlanFixture(examDate: after, state: "finished").isExamOver(at: .now))
  }

  /// A finished plan offers its next level after an exam choice still open; a course complete
  /// before the plan is offered only while the plan isn't finished.
  func testTheSuggestionsAreTheExamsChoicesACertificateAndTheNextLevel() throws {
    let choice =
      #"{"group": "Foreign language", "options": [{"name": "English", "shortName": null}], "subjects": [], "take": 1}"#
    let finished = try goalPlanFixture(state: "finished", examChoices: [choice])
    let open = try goalPlanFixture(examChoices: [choice])

    XCTAssertEqual(
      PlanSlotItem.items(plan: finished, courseComplete: true),
      [.choice(finished.examChoices[0]), .finished])
    XCTAssertEqual(
      PlanSlotItem.items(plan: open, courseComplete: true),
      [.courseComplete, .choice(open.examChoices[0])])
    XCTAssertEqual(PlanSlotItem.items(plan: try goalPlanFixture(), courseComplete: false), [])
  }

  /// An exam's date saves as the plan change core reads for it.
  func testAnExamDateSavesAsTheTargetDateChange() throws {
    let json = try JSONEncoder().encode(PlanEdit.examDate("2027-11-14"))
    let object = try XCTUnwrap(JSONSerialization.jsonObject(with: json) as? [String: String])

    XCTAssertEqual(object, ["kind": "setTargetDate", "targetDate": "2027-11-14"])
  }

  /// Core refuses the change without its `until`, so it goes even while the choice has no end.
  func testAStudyChoiceWithNoEndStillSaysSo() throws {
    for (edit, field) in [(PlanEdit.practice(.off), "amount"), (.review(off: true), "off")] {
      let json = try JSONEncoder().encode(edit)
      let object = try XCTUnwrap(JSONSerialization.jsonObject(with: json) as? [String: Any])

      XCTAssertEqual(Set(object.keys), [field, "kind", "until"])
    }
  }

  /// A stage's mark says what the learner did of it, whichever stage holds their place.
  func testAStageMarkSaysWhatTheLearnerDidOfIt() throws {
    let plan = try goalPlanFixture(stages: [
      stageFixture(number: 1, state: "upcoming", lessonsDone: 4),
      stageFixture(number: 2, state: "current"),
      stageFixture(number: 3, state: "upcoming"),
      stageFixture(number: 4, state: "done", lessonsDone: 6),
    ])

    XCTAssertEqual(plan.stages.map(\.progress), [.started, .started, .notStarted, .finished])
  }

  /// A day's year stands apart, so the readout draws it small.
  func testADaysYearIsSetApart() throws {
    let parts = PlanDate.dayAndYear("2027-11-14", locale: Locale(identifier: "en_US"))
    let year = try XCTUnwrap(parts.year)

    XCTAssertEqual(parts.text, "Nov 14 2027", "the comma joining the year goes")
    XCTAssertEqual(String(parts.text[year]), "2027")
  }
}

/// A stage of a path, with these chapters.
func stageFixture(
  number: Int = 1, state: String = "current", chapters: [String] = [], lessonsDone: Int = 0,
  lessonsTotal: Int = 10
) -> String {
  """
  { "chapters": [\(chapters.joined(separator: ","))], "end": null, "lessonsDone": \(lessonsDone),
    "lessonsTotal": \(lessonsTotal), "number": \(number), "state": "\(state)" }
  """
}

/// A plan as a path, with these fields and nothing else to say.
func goalPlanFixture(
  stages: [String] = [], examDate: String? = nil, state: String? = nil,
  keepsStudying: Bool = false, examChoices: [String] = [], known: Int = 0, studied: Int = 0,
  total: Int = 10, languageFocus: String? = nil, mockCadence: String? = nil,
  planId: String = "plan"
) throws -> GoalPlan {
  let json = """
    {
      "access": { "mocksRequirePlus": false\(languageFocus == nil ? "" : #", "callsRequirePlus": true"#) },
      "languageFocus": \(languageFocus.map { "\"\($0)\"" } ?? "null"),
      "areas": [], "bases": null, "changes": [], "course": null,
      "examChoices": [\(examChoices.joined(separator: ","))], "examDate": \(examDate ?? "null"),
      "examDocument": "notice", "goalId": "goal", "keepsStudying": \(keepsStudying),
      "next": null, "notice": null,
      "numbers": { "known": \(known), "studied": \(studied), "total": \(total) },
      "pendingRedos": [], "skipped": { "lessons": 0, "rows": [] }, "stages": [\(stages.joined(separator: ","))], "planId": "\(planId)",
      "ready": true, "state": \(state.map { "\"\($0)\"" } ?? "null"),
      "steering": {
        "difficultyBias": "standard", "lessonsStudied": \(studied),
        "mocks": \(mockCadence.map { #"{ "cadence": "\#($0)", "turns": [] }"# } ?? "null"),
        "practice": { "amount": "usual", "until": null }, "review": { "off": false, "until": null },
        "skippedActivities": []
      },
      "tools": [], "writtenPractice": null
    }
    """
  return try JSONDecoder().decode(GoalPlan.self, from: Data(json.utf8))
}
