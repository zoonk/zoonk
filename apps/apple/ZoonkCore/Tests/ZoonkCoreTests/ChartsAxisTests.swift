import Foundation
import XCTest

@testable import ZoonkCore

/// Expected values are what main's `plot-scale`, `plot-ticks` and `timeline-scale` give for the
/// same inputs, so a chart's scale reads the same on every platform.
final class ChartsAxisTests: XCTestCase {
  private let english = Locale(identifier: "en_US")

  func testTicksAreMainsRoundSteps() {
    XCTAssertEqual(ChartsAxis.ticks(0...10_000), [0, 2_500, 5_000, 7_500, 10_000])
    XCTAssertEqual(ChartsAxis.ticks(-10...10), [-10, -5, 0, 5, 10])
    XCTAssertEqual(ChartsAxis.ticks(1_958...2_023), [1_960, 1_980, 2_000, 2_020])
    XCTAssertEqual(ChartsAxis.ticks(0.3...0.7), [0.3, 0.4, 0.5, 0.6, 0.7])
  }

  /// A short label keeps the digits that tell it from its neighbors: 2.5K, not 2K or 3K.
  func testShortLabelsKeepTheirDigits() {
    let short = { (value: Double, unit: String?) in
      ActivityNumberFormat.format(value, unit: unit, compact: true, locale: self.english)
    }

    XCTAssertEqual(short(2_500, "$"), "$2.5K")
    XCTAssertEqual(short(7_500, "$"), "$7.5K")
    XCTAssertEqual(short(10_000, "$"), "$10K")
    XCTAssertEqual(short(1_250_000, nil), "1.25M")
    XCTAssertEqual(short(7_500, nil), "7.5K")
  }
}
