import XCTest

@testable import Zoonk

final class LessonListPartsTests: XCTestCase {
  func testAChapterIsDoneOnceEveryLessonThePlanCountsIs() {
    XCTAssertTrue(
      [lesson("a", .planned, .done), lesson("b", .notPlanned, .upcoming)].everyLessonDone)
    XCTAssertFalse(
      [lesson("a", .planned, .done), lesson("b", .setAside, .upcoming)].everyLessonDone)
    XCTAssertFalse([GoalChapter.Lesson]().everyLessonDone)
  }

  /// The contract's lesson keeps what its skill settles in a narrow goal's question.
  func testALessonKeepsWhatItSettlesInTheLearnersQuestion() throws {
    let wire = try JSONDecoder().decode(
      Components.Schemas.PathChapterLesson.self,
      from: Data(
        #"""
        {"goalConnection": "It tells iron deficiency apart in heart failure.",
         "lessonId": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a5b", "minutes": 4, "plan": "planned",
         "skillIds": [], "state": "next", "title": "Ferritin", "written": true}
        """#.utf8))
    let lesson: GoalChapter.Lesson = try PracticeJSON.recode(wire)

    XCTAssertEqual(lesson.goalConnection, "It tells iron deficiency apart in heart failure.")
  }

  private func lesson(
    _ id: String, _ plan: GoalChapter.Lesson.Plan, _ state: GoalChapter.Lesson.State
  ) -> GoalChapter.Lesson {
    GoalChapter.Lesson(
      goalConnection: nil, lessonId: id, minutes: 6, plan: plan, state: state, title: id)
  }
}
