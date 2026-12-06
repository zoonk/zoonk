import XCTest

@testable import Zoonk

final class MockResultChangeTests: XCTestCase {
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
}
