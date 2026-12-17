import XCTest

@testable import Zoonk

final class StopReadinessTests: XCTestCase {
  func testALessonNothingIsKnownAgainstCanStart() throws {
    let lesson = try XCTUnwrap(try StudyFixtures.study("first-block").next)

    XCTAssertEqual(readiness(lesson), .ready)
    XCTAssertEqual(
      readiness(lesson, read: read(lesson, .notStarted)), .ready, "Its start asks for it")
  }

  func testALessonBeingWrittenWaitsUntilReadinessSaysItsDone() throws {
    let set = try StudyFixtures.study("lesson-being-written")
    let lesson = try XCTUnwrap(set.stops.first { $0.wait == .writing })

    XCTAssertEqual(readiness(lesson), .writing)
    XCTAssertEqual(readiness(lesson, read: read(lesson, .ready)), .ready)
    XCTAssertEqual(readiness(lesson, read: read(lesson, .failed)), .failed)
    XCTAssertEqual(
      readiness(lesson, read: LessonRead(lessonID: "another", status: .ready, setAside: false)),
      .writing, "Another lesson's read says nothing of this one")
  }

  func testAStartIsNewerThanASetThatSaysNothingOfTheLesson() throws {
    let lesson = try XCTUnwrap(try StudyFixtures.study("first-block").next)

    XCTAssertEqual(readiness(lesson, writing: .writing(.lesson, run: nil)), .writing)
    XCTAssertEqual(readiness(lesson, writing: .setAside), .setAside)
    XCTAssertEqual(
      readiness(lesson, read: read(lesson, .ready), writing: .refused(.notFound)),
      .refused(.notFound))
  }

  func testAMocksPaperStartsOnceItsRunEndsWhateverItWrote() throws {
    let mock = try XCTUnwrap(try StudyFixtures.study("mock-next").next)

    XCTAssertEqual(readiness(mock, writing: .writing(.mock, run: nil)), .writing)
    XCTAssertEqual(readiness(mock, writing: .writing(.mock, run: nil), runEnded: true), .ready)
  }

  private func read(_ stop: GoalStop, _ status: LessonStatus) -> LessonRead {
    LessonRead(lessonID: stop.lessonId ?? "", status: status, setAside: false)
  }

  private func readiness(
    _ stop: GoalStop, read: LessonRead? = nil, writing: StopWriting? = nil, runEnded: Bool = false
  ) -> StopReadiness {
    StopReadiness(stop: stop, read: read, writing: writing, runEnded: runEnded)
  }
}
