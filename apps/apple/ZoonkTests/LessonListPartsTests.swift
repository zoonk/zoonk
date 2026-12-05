import XCTest

@testable import Zoonk

final class LessonListPartsTests: XCTestCase {
  func testThePlansLessonsAreListedAndTheRestFolded() {
    let parts = LessonListParts([
      lesson("a", .planned, .done), lesson("b", .notPlanned, .upcoming),
      lesson("c", .planned, .done), lesson("d", .setAside, .upcoming),
      lesson("e", .notPlanned, .upcoming),
    ])

    XCTAssertEqual(parts.title, .inYourPlan)
    XCTAssertEqual(parts.listed.map(\.lessonId), ["a", "c", "d"])
    XCTAssertEqual(parts.leftOut.map(\.lessonId), ["b", "e"])
    XCTAssertFalse(parts.opensLeftOut)
  }

  func testTheFoldOpensOnceALessonInItIsDone() {
    let parts = LessonListParts([lesson("a", .planned, .upcoming), lesson("b", .notPlanned, .done)])

    XCTAssertTrue(parts.opensLeftOut)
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
    XCTAssertEqual(parts.listed, lessons)
    XCTAssertTrue(parts.leftOut.isEmpty)
    XCTAssertEqual(lessons.planLessons, lessons)
    XCTAssertFalse(lessons.everyLessonDone)
  }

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
