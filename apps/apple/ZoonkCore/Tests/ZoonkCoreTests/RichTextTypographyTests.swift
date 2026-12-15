import XCTest

@testable import ZoonkCore

final class RichTextTypographyTests: XCTestCase {
  func testLeavesInlineCodeAsWritten() throws {
    let text = try AttributedString(
      markdown: "`12000` is **12000**", options: .init(interpretedSyntax: .inlineOnly))

    XCTAssertEqual(
      String(
        RichTextTypography.typesetNumbers(in: text, locale: Locale(identifier: "en")).characters),
      "12000 is 12,000")
  }
}
