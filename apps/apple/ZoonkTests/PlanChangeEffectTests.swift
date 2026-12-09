import XCTest

@testable import Zoonk

/// A change says the lessons it adds and takes out, as signed counts, and the topics they're from;
/// whom the lessons are for leads instead when it switches that.
final class PlanChangeEffectTests: XCTestCase {
  private func effect(_ json: String) throws -> PlanEffect {
    try JSONDecoder().decode(PlanEffect.self, from: Data(json.utf8))
  }

  func testSaysTheLessonsBothWays() throws {
    let both = try effect(#"{"lessonsAdded": 4, "lessonsRemoved": 2, "topics": ["Ratios"]}"#)

    XCTAssertEqual(PlanChangeEffect.lessonCounts(both), ["+4 lessons", "−2 lessons"])
    XCTAssertEqual(PlanChangeEffect.consequence(both), "+4 lessons\u{00A0}· −2 lessons")
  }

  func testSaysNothingWhenNoLessonMoves() throws {
    let none = try effect(#"{"lessonsAdded": 0, "lessonsRemoved": 0}"#)

    XCTAssertEqual(PlanChangeEffect.lessonCounts(none), [])
    XCTAssertNil(PlanChangeEffect.consequence(none))
  }

  func testAnAudienceSwitchSaysWhomTheLessonsAreFor() throws {
    let switched = try effect(
      #"{"lessonsAdded": 3, "lessonsRemoved": 3, "audience": {"after": "practitioner", "before": "general"}}"#
    )

    XCTAssertEqual(
      PlanChangeEffect.consequence(switched),
      "Your next lessons will use the field's terms and cases. Finished lessons stay done.")
  }
}
