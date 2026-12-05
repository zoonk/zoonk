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

  private func lesson(
    _ id: String, _ plan: GoalChapter.Lesson.Plan, _ state: GoalChapter.Lesson.State
  ) -> GoalChapter.Lesson {
    GoalChapter.Lesson(lessonId: id, minutes: 6, plan: plan, state: state, title: id)
  }
}
