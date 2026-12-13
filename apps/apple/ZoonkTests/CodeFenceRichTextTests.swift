import XCTest

@testable import Zoonk

final class CodeFenceRichTextTests: XCTestCase {
  func testReadsACodeBlockAmongWordsAsOneRunOfInlineCode() {
    let line = LessonRichText.typeset(
      "Use\n```python\nfor i in range(3):\n    print(i)\n```\nto count.")

    XCTAssertEqual(
      String(line.text.characters).replacing(String(CodeBreaks.mark), with: ""),
      "Use for i in range(3): print(i) to count.")
    XCTAssertNil(line.snippet)
    XCTAssertEqual(
      line.text.runs.filter { $0.inlinePresentationIntent == .code }
        .map { String(line.text[$0.range].characters) },
      ["for i in range(3): print(i)"])
  }

  func testDrawsAnOptionThatIsOneCodeBlockAsCode() {
    let option = LessonRichText.typeset("```java\nint total = 0;\ntotal++;\n```")

    XCTAssertEqual(option.snippet?.code, "int total = 0;\ntotal++;")
    XCTAssertEqual(option.snippet?.language, "java")
    XCTAssertEqual(String(option.text.characters), "int total = 0; total++;")
  }

  func testShowsAQuestionsCodeAboveItWithTheQuestionAsItsTitle() {
    let code = "```python\nfor i in range(3):\n    print(i)\n```"

    XCTAssertEqual(
      LessonQuestionParts("What does this print?\n\(code)"),
      LessonQuestionParts(data: code, question: "What does this print?"))
    XCTAssertEqual(
      LessonQuestionParts("Look at this:\n\n\(code)\n\nWhat does it print?"),
      LessonQuestionParts(data: "Look at this:\n\n\(code)", question: "What does it print?"))
    XCTAssertEqual(
      LessonQuestionParts("What is `x`?"), LessonQuestionParts(data: nil, question: "What is `x`?"))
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
