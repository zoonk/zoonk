import Foundation
import XCTest

@testable import Zoonk

final class LearnerSummaryUITestFixtureTests: XCTestCase {
  func testTheUITestSummaryDecodesWithTheGeneratedAPIContract() throws {
    _ = try JSONDecoder().decode(
      Components.Schemas.LearnerSummary.self, from: Data(learnerSummaryUITestJSON.utf8))
  }
}
