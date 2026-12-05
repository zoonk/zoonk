import XCTest

@testable import Zoonk

final class MockResultChangeTests: XCTestCase {
  func testAChangeRoundsToTheNearestPoint() {
    XCTAssertEqual(result(net: 41.5, previous: 35).change, 7)
    XCTAssertEqual(result(irt: 487, previous: 520).change, -33)
  }

  func testDecodesTheOverallAndAreaScoreScales() throws {
    let scale = MockResult.IRT.Scale(max: 1000, min: 0)
    let score = #"{"high":680,"low":610,"scale":{"max":1000,"min":0},"score":645}"#
    let area = """
      {"correct":2,"name":"Mathematics","score":\(score),
       "colorKey":"math","secondsPerQuestion":60,"targetSecondsPerQuestion":null,"total":3}
      """
    let decoder = JSONDecoder()

    XCTAssertEqual(try decoder.decode(MockResult.IRT.self, from: Data(score.utf8)).scale, scale)
    XCTAssertEqual(
      try decoder.decode(MockResult.Area.self, from: Data(area.utf8)).score?.scale, scale)
  }

  private func result(net: Double? = nil, irt: Double? = nil, previous: Double?) -> MockResult {
    MockResult(
      areas: [], blank: 0, calibration: nil, coherence: nil, correct: 0,
      irt: irt.map {
        MockResult.IRT(high: $0, low: $0, scale: .init(max: 1000, min: 0), score: $0)
      },
      minutesUsed: 0,
      net: net.map {
        MockResult.Net(blank: 0, max: 60, net: $0, partial: 0, penalty: 0, right: 0, wrong: 0)
      },
      plannedMinutes: 0, points: nil, preparation: nil, previous: previous, topics: [], total: 60,
      unansweredAtTimeout: 0)
  }
}
