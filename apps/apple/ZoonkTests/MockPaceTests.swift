import XCTest

@testable import Zoonk

final class MockPaceTests: XCTestCase {
  private let pace = MockPace(essaySeconds: 0, questionSeconds: 200, startedAt: .now)
  private let essayPace = MockPace(essaySeconds: 3600, questionSeconds: 180, startedAt: .now)

  private func read(minutes: Double, answered: Int, wasSpeedUp: Bool = false) -> MockPaceReading? {
    MockPaceReading.read(
      answered: answered, answeredQuestions: answered, total: 45, essaySecondsSpent: [],
      pace: pace, elapsed: minutes * 60, left: (150 - minutes) * 60, wasSpeedUp: wasSpeedUp)
  }

  private func essay(minutes: Double, spent: Double) -> MockPaceReading? {
    MockPaceReading.read(
      answered: 1, answeredQuestions: 0, total: 91, essaySecondsSpent: [spent], pace: essayPace,
      elapsed: minutes * 60, left: (330 - minutes) * 60, wasSpeedUp: false)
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

  func testWarnsInTheLastMinutesEvenWhenFewerThanTwoQuestionsBehind() {
    XCTAssertEqual(read(minutes: 149, answered: 44)?.speedUp, true)
  }

  func testCreditsAnEssayByTheTimeSpentOnItUpToItsShare() {
    XCTAssertEqual(essay(minutes: 30, spent: 1800)?.speedUp, false)
    XCTAssertEqual(essay(minutes: 30, spent: 1)?.speedUp, true)
    XCTAssertEqual(essay(minutes: 90, spent: 5400)?.speedUp, true)
  }

  func testSaysNothingOnceEveryQuestionIsAnswered() {
    XCTAssertNil(read(minutes: 100, answered: 45))
  }
}
