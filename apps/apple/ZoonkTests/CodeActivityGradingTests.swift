import Foundation
import Testing

@testable import Zoonk

/// The app's instant verdicts agree with core's `checkActivityAnswer`.
struct CodeActivityGradingTests {
  private func content(_ json: String) throws -> ActivityStepContent {
    try JSONDecoder().decode(ActivityStepContent.self, from: Data(json.utf8))
  }

  @Test func outputIgnoresTrailingSpacesAndBlankLines() throws {
    let content = try content(
      #"""
      {"template":"codeRunner","prompt":"Fix it","check":{"kind":"interaction","explanation":"Why"},"fields":{"editableLines":[1],"expectedOutput":"a b\n5050","language":"python","mistakes":[],"solution":"print(1)","starterCode":"print(0)"}}
      """#)

    #expect(ActivityRenderer.codeRunner.grade?(content, .output("a b \t\n5050\n\n")) == true)
    #expect(ActivityRenderer.codeRunner.grade?(content, .output("a  b\n5050")) == false)
  }

  @Test func outputDifferenceMarksTheOriginalSpansInTheFirstChangedLine() {
    let output = "\n  🧪 First \t\r\n  two!\nOther"
    let expected = "🧪 First\n  too!\nAnother"
    let difference = CodeOutputDifference.comparing(output, expected: expected)
    #expect(difference?.output == 17..<18)
    #expect(difference?.expected == 11..<12)
  }

  @Test func outputDifferenceMarksOnlyThePaneWithExtraText() {
    let missingLine = CodeOutputDifference.comparing("Top", expected: "Top\nBottom\nLast")
    #expect(missingLine?.output == nil)
    #expect(missingLine?.expected == 4..<10)

    let extraLetter = CodeOutputDifference.comparing("Hello word!", expected: "Hello world!")
    #expect(extraLetter?.output == nil)
    #expect(extraLetter?.expected == 9..<10)

    #expect(CodeOutputDifference.comparing(" \n ", expected: "Top") == nil)
  }

  @Test(
    arguments: [
      "SyntaxError: invalid syntax. Perhaps you forgot a comma?",
      "SyntaxError: unterminated string literal (detected at line 2)",
      "SyntaxError: '(' was never closed",
      "SyntaxError: expected ':'",
    ])
  func givesABeginnerHintForRecognizablePythonSyntaxDiagnostics(_ diagnostic: String) {
    #expect(DeviceInterpreter.hasPythonSyntaxHint(diagnostic))
    #expect(!DeviceInterpreter.hasPythonSyntaxHint("SyntaxError: invalid syntax"))
  }

  /// Core compares output byte for byte, so "é" written as one character doesn't match "e" with
  /// an accent, and a correction that prints the other form replaces the run it follows.
  @Test @MainActor func outputComparesByteForByteAsCoreDoes() throws {
    let (composed, decomposed) = ("caf\u{E9}", "cafe\u{301}")
    let content = try content(
      #"""
      {"template":"codeRunner","prompt":"Fix it","check":{"kind":"interaction","explanation":"Why"},"fields":{"editableLines":[1],"expectedOutput":"caf\u00e9","language":"python","mistakes":[],"solution":"print(1)","starterCode":"print(0)"}}
      """#)

    #expect(ActivityRenderer.codeRunner.grade?(content, .output(composed)) == true)
    #expect(ActivityRenderer.codeRunner.grade?(content, .output(decomposed)) == false)

    let work = ActivityWork()
    work.set(CodeProgramRun(stop: .done, output: composed) as CodeProgramRun?, for: "run")
    work.set(CodeProgramRun(stop: .done, output: decomposed) as CodeProgramRun?, for: "run")
    let stored: CodeProgramRun?? = work.value("run")
    #expect(Array((stored??.output ?? "").utf8) == Array(decomposed.utf8))
  }

  @Test func aCodeRunnerInALanguageThisBuildHasNeverSeenPlaysWithTheServersDescriptor() throws {
    let step = try checkCodeStep(
      language: "new-lang",
      descriptor: #","codeLanguage":{"name":"NewLang","fileName":"main.nl","runsOnDevice":false}"#)
    #expect(!ActivityRendererRegistry.app.isUnplayable(step))

    guard case .activity(let content) = step.content else {
      Issue.record("Not an activity")
      return
    }

    #expect(
      content.codeLanguage
        == CodeLanguageDescriptor(name: "NewLang", fileName: "main.nl", runsOnDevice: false))

    let reencoded = try JSONDecoder().decode(
      LessonStep.self, from: JSONEncoder().encode(step))
    #expect(reencoded == step)

    #expect(!ActivityRendererRegistry.app.isUnplayable(try checkCodeStep(language: "python")))
  }

  private func checkCodeStep(language: String, descriptor: String = "") throws -> LessonStep {
    let json = """
      {"id":"exercise","position":1,"kind":"activity"\(descriptor),"content":{"template":"codeRunner","prompt":"Run",
       "check":{"kind":"interaction","explanation":"Output"},"fields":{"language":"\(language)",
       "editableLines":[1],"expectedOutput":"1","mistakes":[],"starterCode":"print(0)","solution":"print(1)"}}}
      """
    return try JSONDecoder().decode(LessonStep.self, from: Data(json.utf8))
  }

  @Test func tracerPredictionsMatchTheTracedValue() throws {
    let content = try content(
      #"""
      {"template":"codeTracer","prompt":"Trace","check":{"kind":"interaction","explanation":"Why"},"fields":{"code":"let x = 1.5;\nx = true;","language":"javascript","pauses":[{"options":[{"id":"a","text":"1.5"},{"id":"b","text":"2"}],"question":"x?","step":0,"variable":"x"},{"options":[{"id":"c","text":"false"},{"id":"d","text":" true "}],"question":"x?","step":1,"variable":"x"}],"trace":[{"line":1,"values":[{"name":"x","value":1.5}]},{"line":2,"values":[{"name":"x","value":true}]}],"watch":["x"]}}
      """#)

    #expect(ActivityRenderer.codeTracer.grade?(content, .assignment(["0": "a", "1": "d"])) == true)
    #expect(
      ActivityRenderer.codeTracer.grade?(content, .assignment(["0": "b", "1": "d"])) == false)
    #expect(CodeTracerFields.text(.number(1451)) == "1451")
    #expect(CodeTracerFields.text(.number(-0.0)) == "0")
  }

  @Test func rowsCompareColumnsWithoutCaseAndRowsAsAMultiset() throws {
    let content = try content(
      #"""
      {"template":"sqlPlayground","prompt":"Query","check":{"kind":"interaction","explanation":"Why"},"fields":{"expected":{"columns":["Name"],"orderMatters":false,"rows":[["A"],["A"],["B"]]},"mistakes":[],"solution":"SELECT name FROM items","tables":[]}}
      """#)
    let grade = ActivityRenderer.sqlPlayground.grade

    #expect(
      grade?(
        content,
        .rows(
          SQLResult(columns: ["NAME"], rows: [[.string("B")], [.string("A")], [.string("A")]]))!)
        == true)
    #expect(
      grade?(content, .rows(SQLResult(columns: ["name"], rows: [[.string("B")], [.string("A")]]))!)
        == false)
  }
}
