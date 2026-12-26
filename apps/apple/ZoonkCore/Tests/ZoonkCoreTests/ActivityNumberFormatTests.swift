import Foundation
import Testing

@testable import ZoonkCore

struct ActivityNumberFormatTests {
  private let english = Locale(identifier: "en_US")

  /// As `Intl.NumberFormat` rounds on the web: halves go away from zero.
  @Test func roundsHalvesAsTheWebDoes() {
    func text(_ value: Double, digits: Int? = nil) -> String {
      ActivityNumberFormat.format(value, digits: digits, locale: english)
    }

    #expect(text(1.125) == "1.13")
    #expect(text(12.25) == "12.3")
    #expect(text(-1.125) == "\u{2212}1.13")
    #expect(text(2.5, digits: 0) == "3")
    #expect(ActivityNumberFormat.format(2.125, unit: "$", locale: english) == "$2.13")
    #expect(ActivityNumberFormat.percent(0.625, digits: 0, locale: english) == "63%")
    #expect(ActivityNumberFormat.roundedForDisplay(1.125) == 1.13)
  }
}
