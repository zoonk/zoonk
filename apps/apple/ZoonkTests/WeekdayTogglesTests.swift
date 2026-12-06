import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class WeekdayTogglesTests: XCTestCase {
  /// The narrowest iPhone's list row, 390pt less the page's margins.
  private let phoneRow: CGFloat = 358

  private func fitsRow(
    width: CGFloat? = nil, _ typeSize: DynamicTypeSize = .large, _ identifier: String = "en_US"
  ) -> Bool {
    WeekdayToggles.fitsRow(
      width: width ?? phoneRow, typeSize: typeSize, legibility: nil,
      locale: Locale(identifier: identifier))
  }

  func testTheWeekSharesOneRowOnAPhoneAtTheDefaultSizeInEveryLanguage() throws {
    try XCTSkipIf(
      ProcessInfo.processInfo.isMacCatalystApp, "Measures iOS font metrics in the iPhone suite.")
    for identifier in [
      "en_US", "pt_BR", "de_DE", "es_ES", "fr_FR", "ja_JP", "ko_KR", "tr_TR", "pl_PL",
    ] {
      XCTAssertTrue(fitsRow(.large, identifier), identifier)
    }
  }

  func testTheCirclesShrinkThenTheWeekIsAListAsTheTextGrows() throws {
    try XCTSkipIf(
      ProcessInfo.processInfo.isMacCatalystApp, "Measures iOS font metrics in the iPhone suite.")
    XCTAssertTrue(fitsRow(width: 250), "a narrow pane keeps the row with smaller circles")
    XCTAssertFalse(fitsRow(.accessibility5), "at the largest size, full names in a list")
    XCTAssertFalse(fitsRow(width: 100), "a pane too narrow for the circles")
  }
}
