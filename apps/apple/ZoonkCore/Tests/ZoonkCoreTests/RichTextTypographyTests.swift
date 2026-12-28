import XCTest

@testable import ZoonkCore

final class RichTextTypographyTests: XCTestCase {
  func testKeepsDigitGroupsTogetherWithoutJoiningSeparateNumbers() {
    XCTAssertEqual(
      RichTextTypography.typesetNumbers(
        "1 200 litros, 12 345 678, 1 20, 2025 300", locale: Locale(identifier: "pt")),
      "1\u{00A0}200\u{00A0}litros, 12\u{00A0}345\u{00A0}678, 1 20, 2025 300")
  }

  func testKeepsSpacedFrenchMarksOnTheirLineAndAddsNoSpace() throws {
    let text = try AttributedString(
      markdown: "**Haut** : « l’eau ». Oui ? `a ? b : c` à 14:00, oui! »Hallo« und ?q",
      options: .init(interpretedSyntax: .inlineOnly))

    XCTAssertEqual(
      String(RichTextTypography.keepingSpacedMarks(in: text).characters),
      "Haut\u{A0}: «\u{A0}l’eau\u{A0}». Oui\u{A0}? a ? b : c à 14:00, oui! »Hallo« und ?q")
  }

  func testReadsAngleQuotesAsItalicsOutsideCodeAndBold() throws {
    let text = try AttributedString(
      markdown: "On dit « trois quarts » : `« a »`, **« b »** et «",
      options: .init(interpretedSyntax: .inlineOnly))

    let drawn = RichTextTypography.italicizingAngleQuotes(in: text)

    XCTAssertEqual(String(drawn.characters), "On dit trois quarts : « a », « b » et «")
    XCTAssertEqual(
      drawn.runs.filter { $0.inlinePresentationIntent == .emphasized }
        .map { String(drawn[$0.range].characters) },
      ["trois quarts"])
  }

  func testLeavesInlineCodeAsWritten() throws {
    let text = try AttributedString(
      markdown: "`12000` is **12000**", options: .init(interpretedSyntax: .inlineOnly))

    XCTAssertEqual(
      String(
        RichTextTypography.typesetNumbers(in: text, locale: Locale(identifier: "en")).characters),
      "12000 is 12,000")
  }
}
