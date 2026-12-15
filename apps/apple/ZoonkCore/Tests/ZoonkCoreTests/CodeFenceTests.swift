import XCTest

@testable import ZoonkCore

/// Main's `code-fence.test.ts` and the fenced cases of its rich text tests: lessons and questions
/// show a fenced block as code, exactly as written.
final class CodeFenceTests: XCTestCase {
  private let text = [
    "O que aparece no console?",
    "```JavaScript linhas",
    "if (pronto) {",
    "  console.log('fim');",
    "}",
    "```",
    "Escolha uma opção.",
  ]

  func testReadsAFencesLanguageAndItsCodeExactlyAsWritten() {
    XCTAssertEqual(
      CodeFence.read(text, at: 1),
      CodeFence(
        code: "if (pronto) {\n  console.log('fim');\n}", language: "javascript", isClosed: true,
        start: 1, end: 6))
  }

  func testTakesTheOpeningFencesIndentationOffItsCode() {
    XCTAssertEqual(
      CodeFence.read(["  ```py", "  if x:", "      y()", " z", "  ```"], at: 0)?.code,
      "if x:\n    y()\nz")
  }

  func testReadsInlineCodeAndAnIndentedBlockAsNoFence() {
    XCTAssertNil(CodeFence.read(["```x``` e mais"], at: 0))
    XCTAssertNil(CodeFence.read(["    ```", "x", "```"], at: 0))
    XCTAssertNil(CodeFence.read(text, at: 2))
  }

  func testMarksEveryLineOfEachBlockItsFencesIncluded() {
    XCTAssertEqual(
      CodeFence.lines(in: text + ["```sql", "SELECT 1;", "```"]),
      IndexSet([1, 2, 3, 4, 5, 7, 8, 9]))
  }

  func testKeepsABlocksCodeExactlyAsWrittenWithItsLanguage() {
    let code = "for i in range(3):\n    if i > 0:\n\n        print(i)  \nprint('fim')"

    XCTAssertEqual(
      RichTextBlock.parse("Veja este código:\n\n```python\n\(code)\n```\n\nO que ele mostra?"),
      [
        .paragraph(lines: ["Veja este código:"]),
        .code(code: code, language: "python"),
        .paragraph(lines: ["O que ele mostra?"]),
      ])
  }

  func testStartsABlockRightUnderASentenceAndReadsMarkdownInsideItAsCode() {
    XCTAssertEqual(
      RichTextBlock.parse("Em\n```\n- **x** | $y$\n| a | b |\n|---|---|\n```\no valor muda."),
      [
        .paragraph(lines: ["Em"]),
        .code(code: "- **x** | $y$\n| a | b |\n|---|---|", language: nil),
        .paragraph(lines: ["o valor muda."]),
      ])
  }

  func testRunsABlockThatNeverClosesToTheEndOfTheText() {
    XCTAssertEqual(
      RichTextBlock.parse("Run it:\n```js\nconst a = 1;\n\nlog(a);"),
      [
        .paragraph(lines: ["Run it:"]),
        .code(code: "const a = 1;\n\nlog(a);", language: "js"),
      ])
  }

  func testNeverMarksInsideCodeAndMarksTheSentenceAfterIt() {
    let blocks = RichTextBlock.parse("```python\nprint('prints hi')\n```\nThe program prints hi.")

    XCTAssertEqual(
      RichTextBlock.mark("prints hi", in: blocks) { $0 },
      RichTextBlock.Mark(block: 1, item: 0, text: "prints hi"))
  }
}
