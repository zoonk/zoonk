import XCTest

@testable import Zoonk

final class MockPaceTests: XCTestCase {
  private let pace = MockPace(essaySeconds: 0, questionSeconds: 200, startedAt: .now)

  private func read(minutes: Double, answered: Int, wasSpeedUp: Bool = false) -> MockPaceReading? {
    MockPaceReading.read(
      answered: answered, answeredEssays: 0, total: 45, pace: pace, elapsed: minutes * 60,
      wasSpeedUp: wasSpeedUp)
  }

  func testSaysNothingBeforeTwoQuestionsTimeHasPassed() {
    XCTAssertNil(read(minutes: 6, answered: 0))
  }

  func testIsOnPaceWhileTheAnswersKeepUpWithTheClock() throws {
    let reading = try XCTUnwrap(read(minutes: 60, answered: 18))
    XCTAssertEqual(reading.mark, 18.0 / 45, accuracy: 0.0001)
    XCTAssertFalse(reading.speedUp)
    XCTAssertEqual(read(minutes: 60, answered: 17)?.speedUp, false)
  }

  func testAsksToSpeedUpTwoQuestionsBehindAndHoldsItUntilWithinOne() {
    XCTAssertEqual(read(minutes: 60, answered: 16)?.speedUp, true)
    XCTAssertEqual(read(minutes: 59, answered: 16)?.speedUp, false)
    XCTAssertEqual(read(minutes: 59, answered: 16, wasSpeedUp: true)?.speedUp, true)
    XCTAssertEqual(read(minutes: 60, answered: 17, wasSpeedUp: true)?.speedUp, false)
  }

  func testPutsTheMarkWhereAnEvenPaceWouldBe() throws {
    let reading = try XCTUnwrap(read(minutes: 60, answered: 12))
    XCTAssertEqual(reading.mark, 18.0 / 45, accuracy: 0.0001)
    XCTAssertTrue(reading.speedUp)
  }

  func testCountsAnAnsweredEssayAsItsShareOfTheClock() throws {
    let mixed = MockPace(essaySeconds: 3600, questionSeconds: 180, startedAt: .now)

    let written = try XCTUnwrap(
      MockPaceReading.read(
        answered: 1, answeredEssays: 1, total: 91, pace: mixed, elapsed: 3600, wasSpeedUp: false))
    XCTAssertEqual(written.mark, 1.0 / 91, accuracy: 0.0001)
    XCTAssertFalse(written.speedUp)

    let blank = MockPaceReading.read(
      answered: 0, answeredEssays: 0, total: 91, pace: mixed, elapsed: 3600, wasSpeedUp: false)
    XCTAssertEqual(blank?.speedUp, true)
  }

  func testSaysNothingOnceEveryQuestionIsAnswered() {
    XCTAssertNil(read(minutes: 100, answered: 45))
  }
}
