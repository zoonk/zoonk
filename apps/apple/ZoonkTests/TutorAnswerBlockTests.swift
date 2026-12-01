import XCTest

@testable import Zoonk

final class TutorAnswerBlockTests: XCTestCase {
  private let answer = """
    Today builds the chapter:

    - [Why doesn't the electron fall?](/session?block=b1) introduces **how** it
    stays.
    - Practice revisits a mistake.
      - A detail under it

    1. First
    2. Second

    ## Next

    ```
    let x = 1
    ```
    """

  func testListsHeadingsAndCodeReadAsTheirOwnBlocks() {
    let blocks = TutorAnswerBlock.blocks(of: answer, linksEnabled: true)

    XCTAssertEqual(
      blocks.map(\.kind),
      [
        .paragraph, .listItem(marker: "•"), .listItem(marker: "•"), .listItem(marker: "•"),
        .listItem(marker: "1."), .listItem(marker: "2."), .heading, .code(language: nil),
      ])
    XCTAssertEqual(blocks.map(\.depth), [0, 0, 0, 1, 0, 0, 0, 0])
    XCTAssertEqual(
      String(blocks[1].text.text.characters),
      "Why doesn't the electron fall? introduces how it stays.")
    XCTAssertEqual(String(blocks[7].text.text.characters), "let x = 1")
    XCTAssertEqual(
      blocks.map(\.followsListItem), [false, false, true, true, false, true, false, false])
  }

  func testLinksStayOnlyOnceChecked() {
    let checked = TutorAnswerBlock.blocks(of: answer, linksEnabled: true)[1].text.text
    let streaming = TutorAnswerBlock.blocks(of: answer, linksEnabled: false)[1].text.text

    XCTAssertEqual(checked.runs.compactMap(\.link).map(\.relativeString), ["/session?block=b1"])
    XCTAssertTrue(streaming.runs.allSatisfy { $0.link == nil })
  }

  func testMathDelimitersLeaveLinkDestinationsIntact() throws {
    let markdown = #"Read [the example](https://example.test/value\(x\)), then use \(x^2\)."#
    let original = try AttributedString(markdown: markdown)
    let rendered = try XCTUnwrap(TutorFormula.parse(markdown)?.text)

    XCTAssertEqual(rendered.runs.compactMap(\.link), original.runs.compactMap(\.link))
  }

  /// Written by `tutor-math-native-fixtures.test.ts` from the web's remark-math setup.
  private struct Fixtures: Decodable {
    struct Case: Decodable {
      struct Formula: Decodable, Equatable {
        let display: Bool
        let latex: String
      }

      let text: String
      let formulas: [Formula]
    }

    let cases: [Case]
  }

  func testFindsTheFormulasTheWebTypesets() throws {
    let file = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent()
      .appending(path: "../../../packages/player/src/questions/tutor-math-native-fixtures.json")
    let cases = try JSONDecoder().decode(Fixtures.self, from: Data(contentsOf: file)).cases

    XCTAssertFalse(cases.isEmpty)

    for fixture in cases {
      let (text, formulas) = try XCTUnwrap(TutorFormula.parse(fixture.text))
      let shown = String(text.characters).matches(of: /\x{E000}(\d+)\x{E001}/).map {
        formulas[Int($0.1) ?? 0]
      }

      XCTAssertEqual(
        shown.map { Fixtures.Case.Formula(display: $0.display, latex: $0.latex) },
        fixture.formulas, fixture.text)
    }
  }

  func testAFencedBlockKeepsItsLanguageAndIndentationWhileItStreams() {
    let streaming = TutorAnswerBlock.blocks(
      of: "Run this:\n\n```Python3 example\nfor i in range(3):\n    print(i)", linksEnabled: false)

    XCTAssertEqual(streaming.map(\.kind), [.paragraph, .code(language: "python3")])
    XCTAssertEqual(
      String(streaming[1].text.text.characters), "for i in range(3):\n    print(i)")

    let finished = TutorAnswerBlock.blocks(
      of: "Run this:\n\n```Python3 example\nfor i in range(3):\n    print(i)\n```\n\nIt counts.",
      linksEnabled: false)

    XCTAssertEqual(
      finished.map(\.kind), [.paragraph, .code(language: "python3"), .paragraph])
    XCTAssertEqual(
      String(finished[1].text.text.characters), String(streaming[1].text.text.characters))
  }

  @MainActor
  func testCodeShowsAFormulaAsWritten() {
    let blocks = TutorAnswerBlock.blocks(
      of: "Some code:\n\n    $$x^2$$", linksEnabled: false)

    XCTAssertEqual(blocks.map(\.kind), [.paragraph, .code(language: nil)])
    XCTAssertEqual(String(blocks[1].text.text.characters), "$$x^2$$")
    XCTAssertEqual(TutorAnswerText.said(blocks, buddyName: nil), "Some code:\n$$x^2$$")
  }

  @MainActor
  func testBracketMathStaysWithItsNumberedItem() {
    let markdown = "1. Compute:\n   \\[\n   x^2\n   \\]\n2. Next"
    let blocks = TutorAnswerBlock.blocks(of: markdown, linksEnabled: false)

    XCTAssertEqual(
      blocks.map(\.kind), [.listItem(marker: "1."), .formula, .listItem(marker: "2.")])
    XCTAssertNotNil(blocks.first?.listID)
    XCTAssertEqual(Set(blocks.map(\.listID)).count, 1)
  }

  @MainActor
  func testFormulasKeepTheirStarsAndBackslashesAndReadAsMath() {
    let answer = "Count $$2*3*4 = 24$$ and $$\\{a\\}$$, then:\n$$\n\\frac{1}{2} x^2\n$$\nDone."
    let blocks = TutorAnswerBlock.blocks(of: answer, linksEnabled: false)

    XCTAssertEqual(blocks.map(\.kind), [.paragraph, .formula, .paragraph])
    XCTAssertEqual(
      blocks.map { String($0.text.text.characters) },
      [
        "Count \(typeset("2*3*4 = 24")) and \(typeset("\\{a\\}")), then:",
        typeset("\\frac{1}{2} x^2"), "Done.",
      ])
    XCTAssertEqual(
      TutorAnswerText.said(blocks, buddyName: "Ada"),
      "Ada: Count 2*3*4 = 24 and {a}, then:\n1 over 2 x squared\nDone.")
  }

  private func typeset(_ latex: String) -> String {
    String(LessonMath.typeset(latex).text.characters)
  }
}
