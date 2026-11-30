import XCTest

@testable import Zoonk

final class LessonListPartsTests: XCTestCase {
  func testThePlansLessonsAreCountedAndTheRestFoldedWithTheirNumbers() {
    let parts = LessonListParts([
      lesson("a", .planned, .done), lesson("b", .notPlanned, .upcoming),
      lesson("c", .planned, .done), lesson("d", .setAside, .upcoming),
      lesson("e", .notPlanned, .upcoming),
    ])

    XCTAssertEqual(parts.title, .inYourPlan)
    XCTAssertEqual(parts.listed.map(\.number), [1, 3, 4])
    XCTAssertEqual(parts.leftOut.map(\.number), [2, 5])
    XCTAssertEqual(parts.done, 2)
    XCTAssertEqual(parts.total, 3)
    XCTAssertFalse(parts.opensLeftOut)
  }

  func testTheFoldOpensOnceALessonInItIsDone() {
    let parts = LessonListParts([lesson("a", .planned, .upcoming), lesson("b", .notPlanned, .done)])

    XCTAssertTrue(parts.opensLeftOut)
    XCTAssertEqual(parts.done, 0)
  }

  func testAPlanHoldingEveryLessonKeepsOneList() {
    let parts = LessonListParts([lesson("a", .planned, .done), lesson("b", .planned, .next)])

    XCTAssertEqual(parts.title, .lessons)
    XCTAssertEqual(parts.listed.count, 2)
    XCTAssertTrue(parts.leftOut.isEmpty)
  }

  func testAPlanHoldingNoneListsThemAll() {
    let lessons = [lesson("a", .notPlanned, .done), lesson("b", .notPlanned, .upcoming)]
    let parts = LessonListParts(lessons)

    XCTAssertEqual(parts.title, .notInYourPlan)
    XCTAssertEqual(parts.listed.map(\.number), [1, 2])
    XCTAssertTrue(parts.leftOut.isEmpty)
    XCTAssertEqual(planLessons(lessons), lessons)
  }

  private func lesson(
    _ id: String, _ plan: GoalChapter.Lesson.Plan, _ state: GoalChapter.Lesson.State
  ) -> GoalChapter.Lesson {
    GoalChapter.Lesson(lessonId: id, minutes: 6, plan: plan, state: state, title: id)
  }
}
