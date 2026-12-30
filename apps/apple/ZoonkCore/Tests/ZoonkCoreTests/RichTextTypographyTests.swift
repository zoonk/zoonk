import XCTest

@testable import ZoonkCore

final class RichTextTypographyTests: XCTestCase {
  func testKeepsDigitGroupsTogetherWithoutJoiningSeparateNumbers() {
    XCTAssertEqual(
      RichTextTypography.typesetNumbers(
        "1 200 litros, 12 345 678, 1 20, 2025 300", locale: Locale(identifier: "pt")),
      "1\u{00A0}200\u{00A0}litros, 12\u{00A0}345\u{00A0}678, 1 20, 2025 300")
  }

  func testBreaksAShortCalculationOnlyBeforeItsEqualsSign() {
    XCTAssertEqual(
      RichTextTypography.typesetNumbers(
        "2 × 2 = 4, log₂ 4 = −2, (R$ 80 − R$ 20) = R$ 60", locale: Locale(identifier: "pt")),
      "2~×~2 =~4, log₂~4 =~−2, (R$~80~−~R$~20) =~R$~60".replacing("~", with: "\u{00A0}"))
    XCTAssertEqual(
      RichTextTypography.typesetNumbers(
        "14 + 18 + 12 + 16 + 20 = 80", locale: Locale(identifier: "en")),
      "14 + 18 + 12 + 16 + 20 =\u{00A0}80")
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
