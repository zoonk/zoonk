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
        block: FencedCode(
          code: "if (pronto) {\n  console.log('fim');\n}", language: "javascript"),
        isClosed: true, start: 1, end: 6))
  }

  func testTakesTheOpeningFencesIndentationOffItsCode() {
    XCTAssertEqual(
      CodeFence.read(["  ```py", "  if x:", "      y()", " z", "  ```"], at: 0)?.block.code,
      "if x:\n    y()\nz")
  }

  func testReadsInlineCodeAndAnIndentedBlockAsNoFence() {
    XCTAssertNil(CodeFence.read(["```x``` e mais"], at: 0))
    XCTAssertNil(CodeFence.read(["    ```", "x", "```"], at: 0))
    XCTAssertNil(CodeFence.read(text, at: 2))
  }

  func testReadsTheFileAndTheLinesThatMatterAsDocsWriteThem() {
    func read(_ info: String) -> FencedCode? {
      CodeFence.read(["```" + info, "x", "```"], at: 0)?.block
    }

    XCTAssertEqual(
      read("ts title=\"app/api/route.ts\" {2,4-6}"),
      FencedCode(
        code: "x", language: "ts", title: "app/api/route.ts", marked: [2...2, 4...6]))
    XCTAssertEqual(
      read("TS{3} title='a b.ts'"),
      FencedCode(code: "x", language: "ts", title: "a b.ts", marked: [3...3]))
    XCTAssertEqual(read("title=\"\" {9-2,x}"), FencedCode(code: "x", language: nil))
  }

  func testATextFileUnderANameIsAFile() {
    XCTAssertTrue(FencedCode(code: "Sent", language: "text").isOutput)
    XCTAssertFalse(FencedCode(code: "User-agent: *", language: "txt", title: "robots.txt").isOutput)
    XCTAssertEqual(
      CodeFence.read(["```txt filename=\"robots.txt\"", "x", "```"], at: 0)?.block.title,
      "robots.txt")
  }

  func testWordsToPasteHaveNoLanguageAndNoFile() {
    XCTAssertTrue(FencedCode(code: "Write a reminder", language: nil).isToPaste)
    XCTAssertFalse(FencedCode(code: "x", language: nil, title: "notes").isToPaste)
    XCTAssertFalse(FencedCode(code: "x", language: "text").isToPaste)
  }

  func testTextUnderANameThatIsNoFileGoesInTheFieldOfThatName() {
    XCTAssertEqual(
      FencedCode(code: "Late, kindly", language: "text", title: "Reply to").field, "Reply to")
    XCTAssertTrue(FencedCode(code: "Rosa", language: "text", title: "Name").isToPaste)
    XCTAssertNil(FencedCode(code: "x", language: "text", title: "robots.txt").field)
    XCTAssertNil(FencedCode(code: "x", language: "text", title: "notes/today").field)
    XCTAssertNil(FencedCode(code: "x", language: "ts", title: "Name").field)
  }

  func testAPartOfAFileIsNeverTakenForAllOfIt() {
    XCTAssertTrue(FencedCode(code: "a\n  ...\nb", language: "ts").hasGap)
    XCTAssertFalse(FencedCode(code: "f(...args)", language: "ts").hasGap)
    XCTAssertTrue(FencedCode(code: "  a", language: "ts", title: "a.ts").isPart)
    XCTAssertFalse(FencedCode(code: "a", language: "ts", title: "a.ts").isPart)
  }

  func testALineOfCodeNeverBreaksInsideOneMark() {
    let shown = { (text: String) in
      text.replacing(String(CodeBreaks.mark), with: "|").replacing("\u{2060}", with: "_")
    }

    XCTAssertEqual(shown(CodeBreaks.inserted(into: "f({ a, ...props })")), "f(|{| a,| |...props })")
    XCTAssertEqual(shown(CodeBreaks.inserted(into: "React.Props")), "React|.Props")
    XCTAssertEqual(shown(CodeBreaks.glued("`exit ${code}`")), "`exit $_{code}`")
  }

  func testEachCommandStartsOnceHoweverManyLinesItTakes() {
    let request = """
      # Send it
      curl -X POST http://localhost:3000/api \\
        -d '{
          "rating": 5
        }'

      cat <<EOF > notes.md
      # Notes
      EOF
      pnpm dev
      """

    XCTAssertEqual(
      CommandLine.read(request)?.filter(\.isStart).map(\.text),
      ["curl -X POST http://localhost:3000/api \\", "cat <<EOF > notes.md", "pnpm dev"])
    XCTAssertEqual(CommandLine.read(request)?.map(\.text).joined(separator: "\n"), request)
    XCTAssertEqual(CommandLine.read("cat <<< hello\nls")?.map(\.isStart), [true, true])
    XCTAssertNil(CommandLine.read("#!/bin/sh\necho hi"))
    XCTAssertNil(CommandLine.read("ls\nfor file in *; do echo $file; done"))
  }

  func testATextWithOneRunOfCodeStandsBesideIt() {
    let file = "```ts\na\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |"

    XCTAssertEqual(
      RichTextBlock.splitAtFigures("Stop here.\n\n\(file)\n\nThat's why."),
      .init(words: "Stop here.", figures: file, after: "That's why."))
    XCTAssertEqual(RichTextBlock.splitAtFigures("Stop here.\n\n\(file)")?.after, "")
    XCTAssertNil(RichTextBlock.splitAtFigures("Stop here.\n\n\(file)\n\nThen:\n\n\(file)"))
    XCTAssertNil(RichTextBlock.splitAtFigures(file))
    XCTAssertNil(RichTextBlock.splitAtFigures("Words alone."))
  }

  func testKeepsAPromptOrACommandUnderItsWords() {
    let isBrief = { (figures: String) in
      RichTextBlock.splitAtFigures("Run it.\n\n\(figures)")?.isBrief
    }

    XCTAssertEqual(isBrief("```bash\nnpm install\nnpm start\n```"), true)
    XCTAssertEqual(isBrief("```\n\(String(repeating: "word ", count: 40))\n```"), true)
    XCTAssertEqual(isBrief("```\n\(String(repeating: "word ", count: 60))\n```"), false)
    XCTAssertEqual(isBrief("```ts\n\(String(repeating: "send();\n", count: 7))```"), false)
    XCTAssertEqual(isBrief("| a | b |\n|---|---|\n| 1 | 2 |"), false)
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
        .code(FencedCode(code: code, language: "python")),
        .paragraph(lines: ["O que ele mostra?"]),
      ])
  }

  func testStartsABlockRightUnderASentenceAndReadsMarkdownInsideItAsCode() {
    XCTAssertEqual(
      RichTextBlock.parse("Em\n```\n- **x** | $y$\n| a | b |\n|---|---|\n```\no valor muda."),
      [
        .paragraph(lines: ["Em"]),
        .code(FencedCode(code: "- **x** | $y$\n| a | b |\n|---|---|", language: nil)),
        .paragraph(lines: ["o valor muda."]),
      ])
  }

  func testRunsABlockThatNeverClosesToTheEndOfTheText() {
    XCTAssertEqual(
      RichTextBlock.parse("Run it:\n```js\nconst a = 1;\n\nlog(a);"),
      [
        .paragraph(lines: ["Run it:"]),
        .code(FencedCode(code: "const a = 1;\n\nlog(a);", language: "js")),
      ])
  }

  func testNeverMarksInsideCodeAndMarksTheSentenceAfterIt() {
    let blocks = RichTextBlock.parse("```python\nprint('prints hi')\n```\nThe program prints hi.")

    XCTAssertEqual(
      RichTextBlock.mark("prints hi", in: blocks) { $0 },
      RichTextBlock.Mark(block: 1, item: 0, text: "prints hi"))
  }
}
