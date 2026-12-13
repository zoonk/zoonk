import XCTest

@testable import Zoonk

final class InlineMarksTests: XCTestCase {
  @MainActor
  func testMarksCountTheTextAsDrawnInUTF16() {
    let drawn = LessonRichText.typeset("O 🐱 come **ração** todo dia").text

    let marks = InlineMarks(drawn, underline: "come ração", highlightsTerms: true)

    XCTAssertEqual(marks.terms, [10..<15], "the emoji takes two UTF-16 units")
    XCTAssertEqual(
      marks.underlines, [[5..<9, 10..<15]],
      "its words, through the bold term, found in the drawn text, without the spaces a line can break at"
    )
    XCTAssertEqual(
      InlineMarks(drawn, underline: "não está aqui", highlightsTerms: false), InlineMarks())
  }
}
