import XCTest

@testable import Zoonk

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

  func testChaptersThatMoveAskAboutWhatComesNext() throws {
    let moves = try JSONDecoder().decode(
      PlanChangeOperation.self,
      from: Data(
        #"{"kind": "moveChapters", "moves": [{"skillIds": ["s1"], "title": "At a café", "to": "next"}, {"skillIds": ["s2"], "title": "Hobbies", "to": "out"}]}"#
          .utf8))
    let words = PlanChangeWords.words(
      kind: "learnerEdit", source: "tutor", status: "proposed", operations: [moves], reason: nil,
      effect: try effect(
        #"{"lessonsAdded": 0, "lessonsRemoved": 5, "chapters": {"next": ["At a café"], "out": ["Hobbies"], "waiting": ["My family"]}}"#
      ))

    XCTAssertEqual(words.title, "Change what comes next?")
    XCTAssertEqual(PlanChangeWords.statement(moves), "What comes next has changed.")
  }

  func testAnAudienceSwitchSaysWhomTheLessonsAreFor() throws {
    let switched = try effect(
      #"{"lessonsAdded": 3, "lessonsRemoved": 3, "audience": {"after": "practitioner", "before": "general"}}"#
    )

    XCTAssertEqual(
      PlanChangeEffect.consequence(switched),
      "Your next lessons will use the field’s terms and cases. Finished lessons stay done.")
  }
}
