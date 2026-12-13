import XCTest

@testable import Zoonk

final class RichTextTypographyTests: XCTestCase {
  @MainActor
  func testQuotingAnAnswerPreservesLiteralInputAndSpokenMath() {
    let answer = RichInline(text: AttributedString("**x**"))
    let formula = LessonMath.typeset("x^2")
    let quote = RichInline(
      localized: "\(placeholder: .object) → \(placeholder: .object)",
      inserting: [answer, formula])

    XCTAssertEqual(String(quote.text.characters), "**x** → " + String(formula.text.characters))
    XCTAssertEqual(quote.spoken, "**x** → " + formula.said)

    let feedback = RichInline(
      localized: "「\(placeholder: .object)」", inserting: [quote.isolated])
    XCTAssertEqual(
      String(feedback.text.characters), "「\u{2068}\(String(quote.text.characters))\u{2069}」")
    XCTAssertEqual(feedback.said, "「**x** → " + formula.said + "」")
  }

  func testLeavesInlineCodeAsWritten() throws {
    let text = try AttributedString(
      markdown: "`12000` is **12000**", options: .init(interpretedSyntax: .inlineOnly))

    XCTAssertEqual(
      String(
        RichTextTypography.typesetNumbers(in: text, locale: Locale(identifier: "en")).characters),
      "12000 is 12,000")
  }

  @MainActor
  func testARegexTaskKeepsItsNumbersAsWritten() {
    let task = "Match **codes** like 350000 or 94103-1234."

    XCTAssertEqual(
      String(LessonRichText.typeset(task, literalNumbers: true).text.characters),
      "Match codes like 350000 or 94103-1234.")
    XCTAssertNotEqual(LessonRichText.plain(task), "Match codes like 350000 or 94103-1234.")
  }
}
