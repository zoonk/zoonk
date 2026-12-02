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

  /// VoiceOver reads each day as a switch named for its whole weekday, Monday first, on or off.
  @MainActor
  func testEachDayReadsAsItsWholeWeekdayAndWhetherItsOn() async throws {
    try await readsWhatVoiceOverReads()
    let window = try show(
      List {
        Section {
          WeekdayToggles(isOn: { $0 == 1 }, onToggle: { _, _ in })
        }
      }
      .zoonkStyles())
    try await waitForLayout(in: window)

    try await waitForTestCondition("The days weren't read: \(spoken(in: window))") {
      spoken(in: window).contains("Sunday")
    }
    // The hosted tree reads a list's row more than once; its first pass is the row.
    XCTAssertEqual(
      Array(spoken(in: window).prefix(7)),
      ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"])
    XCTAssertEqual(Array(spokenValues(in: window).prefix(7)), ["1", "0", "0", "0", "0", "0", "0"])
    XCTAssertFalse(spoken(in: window).contains("M"), "the letter is only what's drawn")
  }
}
