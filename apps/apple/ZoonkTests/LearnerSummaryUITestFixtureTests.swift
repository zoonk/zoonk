import Foundation
import XCTest

@testable import Zoonk

final class LearnerSummaryUITestFixtureTests: XCTestCase {
  func testTheUITestSummaryDecodesWithTheGeneratedAPIContract() throws {
    let summary = try JSONDecoder().decode(
      Components.Schemas.LearnerSummary.self, from: Data(learnerSummaryUITestJSON.utf8))
    XCTAssertEqual(makeLearnerSummary(summary).activeGoalID, summary.activeGoalId)
  }
}
