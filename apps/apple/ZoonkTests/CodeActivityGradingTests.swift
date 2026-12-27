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

  @Test func aBeginnersQueryMistakesAreSaidPlainly() {
    func said(_ message: String) -> String { String(QueryError.line(message).characters) }

    #expect(
      said("no such column: preco")
        == "The query can’t find a column called preco. Check its name and FROM.")
    #expect(said("no such table: venda") == "There’s no table called venda.")
    #expect(said("near \"FORM\": syntax error") == "The query stops making sense at FORM.")
    #expect(said("no such function: MEDIAN") == "no such function: MEDIAN")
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

  @Test func hintRequestsKeepNullRunFieldsAndOnlySendTheLastHintOnAFollowUp() throws {
    let first = CodeHintRequest(
      previousHint: nil, work: CodeHintRequest.code(edits: [:], input: ["A"], run: nil))
    let second = CodeHintRequest(
      previousHint: "Read the input",
      work: CodeHintRequest.code(
        edits: [3: EditorSource("print(x)"), 1: EditorSource("x = 1")],
        input: ["A"], run: CodeProgramRun(stop: .timeout, output: "1")))
    let body = try JSONValue(encoding: first.body)
    #expect(body["previousHint"] == nil)
    #expect(body["work"]?["run"] == .null)
    #expect(first.id != second.id)
    let next = try JSONValue(encoding: second.body)
    #expect(next["requestId"] == .string(second.id))
    #expect(next["previousHint"] == .string("Read the input"))
    #expect(
      next["work"]?["edits"]
        == .array([
          .object(["line": .number(1), "text": .string("x = 1")]),
          .object(["line": .number(3), "text": .string("print(x)")]),
        ]))
    #expect(
      next["work"]?["run"]
        == .object([
          "stop": .string("timeout"), "output": .string("1"), "error": .null, "readLines": .null,
        ]))
    let rows = SQLResult(columns: ["name"], rows: [[.null]])
    let sql = try JSONValue(
      encoding: CodeHintRequest.sql(query: "SELECT name FROM goods", run: .done(rows)))
    #expect(sql["run"]?["rows"] == .array([.array([.null])]))
    #expect(sql["run"]?["error"] == .null)
  }

  @Test @MainActor func onlyAShownHintCountsAsHelpAfterEdits() throws {
    let step = try checkCodeStep(language: "python")
    var state = LessonPlayerState(lessonId: "lesson", steps: [step])
    let hints = CodeHints(lessonID: "lesson", template: "codeRunner") {
      state.usedHint(on: step.id)
    }

    hints.ask(work: { .null }, complete: { _ in })
    hints.change()
    hints.resolve(.hinted(.init(text: "Old work")))
    #expect(state.helped.isEmpty)

    hints.ask(work: { .null }, complete: { _ in })
    hints.resolve(.hinted(.init(text: "Read the input")))
    hints.change()
    #expect(state.helped == [step.id])
  }

  @Test func showingTheSolutionCountsAsAMissWithOnlyAnExplanation() throws {
    let step = try checkCodeStep(language: "python")
    let answer = LessonAnswer.activity(
      ActivityAnswer(value: .object(["kind": .string("revealed")])))
    let grade = try #require(
      LessonGrading.grade(answer, step: step, gradeActivity: ActivityRenderer.codeRunner.grade))
    #expect(!grade.isCorrect)
    var state = LessonPlayerState(lessonId: "lesson", steps: [step])
    state.select(answer, for: step.id)
    state.resolve(step.id, result: LessonStepResult(grade))
    let shown = try #require(ShownVerdict(state))
    #expect(state.queue == [step.id, step.id])
    #expect(state.segments == [.done, .returns])
    #expect(shown.tone == .neutral)
    #expect(shown.reason(language: nil).reason == "Output")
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

  @Test func checkedRowsKeepOnlyTheQueryThatProducedThem() throws {
    let result = SQLResult(columns: ["value"], rows: [[.number(7)]], query: "SELECT 7 AS value")
    let saved = try #require(ActivityAnswer.rows(result))
    #expect(try saved.decode(as: SQLResult.self) == result)
    let legacy = try JSONDecoder().decode(
      SQLResult.self, from: Data(#"{"kind":"rows","columns":["value"],"rows":[[7]]}"#.utf8))
    #expect(legacy.query == nil)
    #expect(legacy.rows == result.rows)
  }

  @Test func anExtraRowDoesNotMakeEveryRowAfterItWrong() throws {
    let expected = SQLPlaygroundFields.Expected(
      columns: ["Name"], orderMatters: true, rows: [[.string("A")], [.string("B")]])
    let result = SQLResult(
      columns: ["name"], rows: [[.string("B")], [.string("B")], [.string("A")]])
    let difference = try #require(expected.difference(from: result))
    #expect(difference.extra == IndexSet(integer: 1))
    #expect(difference.missing.isEmpty)
    let reversed = SQLResult(columns: result.columns, rows: Array(result.rows.dropFirst()))
    #expect(!expected.matches(reversed))
    #expect(expected.difference(from: reversed)?.extra.isEmpty == true)
    let other = SQLResult(columns: ["price"], rows: result.rows)
    #expect(expected.difference(from: other) == nil)
  }

  @Test func columnsCountInAnyOrderEachWithItsOwnValues() {
    let expected = SQLPlaygroundFields.Expected(
      columns: ["item", "quantity"], orderMatters: true,
      rows: [[.string("Notebook"), .number(8)], [.string("Folder"), .number(15)]])
    let swapped: [[JSONValue]] = [
      [.number(8), .string("Notebook")], [.number(15), .string("Folder")],
    ]

    #expect(expected.matches(SQLResult(columns: ["Quantity", "item"], rows: swapped)))
    #expect(!expected.matches(SQLResult(columns: ["item", "quantity"], rows: swapped)))
    #expect(!expected.matches(SQLResult(columns: ["price", "item"], rows: swapped)))
    #expect(
      !expected.matches(SQLResult(columns: ["quantity", "item"], rows: Array(swapped.reversed()))))

    let partly = expected.difference(
      from: SQLResult(
        columns: ["quantity", "item"], rows: [swapped[1], [.number(3), .string("Pen")]]))
    #expect(partly?.extra == IndexSet(integer: 1))
    #expect(partly?.missing == IndexSet(integer: 0))
  }

  @Test func columnsThatShareAHeadingKeepTheirOrder() {
    let expected = SQLPlaygroundFields.Expected(
      columns: ["name", "name"], orderMatters: false, rows: [[.string("Ana"), .string("Rui")]])

    #expect(expected.matches(SQLResult(columns: ["name", "name"], rows: expected.rows)))
    #expect(
      !expected.matches(
        SQLResult(columns: ["name", "name"], rows: [[.string("Rui"), .string("Ana")]])))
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
