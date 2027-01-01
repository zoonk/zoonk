import XCTest

@testable import ZoonkCore

final class CodeFoldsTests: XCTestCase {
  func testKeepsAStepsLinesAndWhatsAroundThemAndFoldsTheRestOfALongFile() {
    XCTAssertEqual(CodeFolds.list(count: 55, marked: [1...1, 20...24]), [5...16, 28...55])
  }

  func testFoldsNothingOfAShortFileOfOneAboutAllOfItOrToHideALineOrTwo() {
    XCTAssertEqual(CodeFolds.list(count: 18, marked: [1...1]), [])
    XCTAssertEqual(CodeFolds.list(count: 55, marked: []), [])
    XCTAssertEqual(CodeFolds.list(count: 30, marked: [6...25]), [])
  }
}
