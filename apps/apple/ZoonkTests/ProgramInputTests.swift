import Foundation
import Testing

@testable import Zoonk

/// Programs that read what someone types, on `programInputFixtures`
/// (`@zoonk/testing/fixtures/activity-contents/program-input`).
struct ProgramInputTests {
  private static let tracer = #"""
    {"code":"product = input(\"Product: \")\nquantity = int(input(\"Quantity: \"))\ntotal = quantity * 2","input":["tea","3"],"language":"python","pauses":[{"options":[{"id":"a","text":"6"},{"id":"b","text":"33"}],"question":"What's the total?","step":2,"variable":"total"}],"trace":[{"line":1,"values":[{"name":"product","value":"tea"}]},{"line":2,"values":[{"name":"quantity","value":3}]},{"line":3,"values":[{"name":"total","value":6}]}],"watch":["product","quantity","total"]}
    """#

  private static let runner = #"""
    {"template":"codeRunner","prompt":"Fix the last line so the order reads as the quantity, then the product.","check":{"kind":"interaction","explanation":"f-strings put each value where its name sits, so quantity comes first."},"fields":{"editableLines":[3],"expectedOutput":"Product: tea\nQuantity: 3\n3 x tea","input":["tea","3"],"language":"python","mistakes":[{"feedback":"The quantity comes first.","output":"Product: tea\nQuantity: 3\ntea x 3"}],"solution":"product = input(\"Product: \")\nquantity = int(input(\"Quantity: \"))\nprint(f\"{quantity} x {product}\")","starterCode":"product = input(\"Product: \")\nquantity = int(input(\"Quantity: \"))\nprint(f\"{product} x {quantity}\")"}}
    """#

  private func tracer(_ json: String = Self.tracer) throws -> CodeTracerFields {
    try JSONDecoder().decode(CodeTracerFields.self, from: Data(json.utf8))
  }

  /// Each step marks the lines read before it and the ones its own line reads; stepping back
  /// takes the marks back.
  @Test func aTraceMarksTheInputEachStepHasRead() throws {
    let fields = try tracer()

    #expect(fields.inputLines == ["tea", "3"])
    #expect(fields.inputRead(at: -1) == 0..<0)
    #expect(fields.inputRead(at: 0) == 0..<1)
    #expect(fields.inputRead(at: 1) == 1..<2)
    #expect(fields.inputRead(at: 2) == 2..<2)
    #expect(
      ProgramInputMark.marks(count: 2, readNow: fields.inputRead(at: 1)) == [.read, .readNow])
    #expect(
      ProgramInputMark.marks(count: 2, readNow: fields.inputRead(at: 0)) == [.readNow, .unread])
    #expect(
      ProgramInputMark.marks(count: 2, readNow: fields.inputRead(at: -1)) == [.unread, .unread])
  }

  /// Core's `inputReadByStep`: a call reads one line, a method or a longer name reads none.
  @Test func readsCountTheCallsAsCoreDoes() {
    #expect(
      ProgramInput.readByStep(
        code: "a = input() + input ('x')\nb = sys.stdin.input()\nmy_input(1)", language: "python",
        lines: [1, 2, 3]) == [2, 2, 2])
    #expect(
      ProgramInput.readByStep(
        code: "const a = prompt();\nwindow.prompt();\n$prompt(); prompt\t('b')",
        language: "javascript",
        lines: [1, 2, 3, 1]) == [1, 1, 2, 3])
    #expect(ProgramInput.readByStep(code: "input()", language: "java", lines: [1]) == [0])
    #expect(
      ProgramInput.readByStep(
        code: "name = input(\"Name: \")  # input() returns text\nprint(\"Call input() to read\")",
        language: "python", lines: [1, 2]) == [1, 1])
    #expect(
      ProgramInput.readByStep(
        code: "const a = prompt(\"prompt() asks\");  // prompt() again", language: "javascript",
        lines: [1]) == [1])
  }

  @Test func aTraceWithoutInputReadsNone() throws {
    let fields = try tracer(
      Self.tracer.replacingOccurrences(of: #""input":["tea","3"],"#, with: ""))

    #expect(fields.inputLines.isEmpty)
    #expect(fields.inputRead(at: 1).isEmpty)
    #expect(fields.firstStep == 0)
  }

  @Test func aTraceOpensBeforeAFirstLineThatReadsInput() throws {
    #expect(try tracer().firstStep == -1)

    let later = try tracer(
      Self.tracer.replacingOccurrences(
        of: #""code":""#, with: #""code":"size = 2\n"#))
    #expect(later.firstStep == 0)
  }

  @Test func theRunnersInputDecodesAndItsAnswerGradesAsBefore() throws {
    let content = try JSONDecoder().decode(ActivityStepContent.self, from: Data(Self.runner.utf8))
    let fields = try content.fields(as: CodeRunnerFields.self)

    #expect(fields.inputLines == ["tea", "3"])
    #expect(
      ActivityRenderer.codeRunner.grade?(content, .output("Product: tea\nQuantity: 3\n3 x tea\n"))
        == true)
  }

  /// A run sent again goes under its request only with the same program and the same input, so the
  /// server never answers it with a run made on other input.
  @Test func aRequestIsSentAgainOnlyForTheSameInput() {
    var requests = CodeRunRequests()
    let first = requests.id(for: "print(input())", input: ["tea"])

    #expect(requests.id(for: "print(input())", input: ["tea"]) == first)
    #expect(requests.id(for: "print(input())", input: ["tea", ""]) != first)
  }
}

@MainActor
struct ProgramInputRunTests {
  /// Core's checker and the player read input this way: `prompt()` returns each line, then null,
  /// and a run reads only its own input.
  @Test func javascriptReadsItsInputLinesWithPrompt() async {
    let runner = CodeProgramRunner(interpreter: .javascript)

    let read = await runner.run(
      "console.log(prompt(), prompt('Size?'), prompt())", input: ["tea", ""])
    #expect(read == CodeProgramRun(stop: .done, output: "tea  null\n", readLines: 2))

    let next = await runner.run("console.log(prompt())")
    #expect(next == CodeProgramRun(stop: .done, output: "null\n", readLines: 0))
  }
}
