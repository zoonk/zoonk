import Foundation
import Testing

@testable import Zoonk

@MainActor
struct CodeActivityRunnerTests {
  @Test func javascriptPrintsLikeNodeWithoutTheNetworkAndPointsAtTheErrorLine() async {
    let runner = CodeProgramRunner(interpreter: .javascript)

    let success = await runner.run("console.log([1, 2], {a: 1}); console.error('warning');")
    #expect(success.stop == .done)
    #expect(success.output == "[ 1, 2 ] { a: 1 }\n")
    #expect(success.errorOutput == "warning\n")

    let network = await runner.run(
      "console.log(typeof fetch, typeof XMLHttpRequest, typeof WebSocket, typeof importScripts)")
    #expect(network.output == "undefined undefined undefined undefined\n")

    let failure = await runner.run("console.log('before');\nthrow new Error('bad');")
    #expect(failure.stop == .error)
    #expect(failure.output == "before\n")
    #expect(failure.error == "Error: bad")
    #expect(failure.errorLine == 2)
  }

  @Test func endlessLoopsStopAndTheNextRunWorks() async {
    let runner = CodeProgramRunner(interpreter: .javascript, timeLimit: 0.25)

    #expect(await runner.run("while (true) {}").stop == .timeout)

    let flood = await runner.run("while (true) console.log('x'.repeat(1000));")
    #expect(flood.stop == .tooMuchOutput)
    #expect(flood.output.utf16.count <= 10_000)

    let next = await runner.run("console.log(42)")
    #expect(next == CodeProgramRun(stop: .done, output: "42\n", readLines: 0))
  }

  private func regexFields(shouldMatch: [String], shouldNotMatch: [String]) throws
    -> PatternTesterFields.Regex?
  {
    let fields = try JSONDecoder().decode(
      PatternTesterFields.self,
      from: JSONSerialization.data(
        withJSONObject: [
          "hints": [String](), "mode": "regex", "shouldMatch": shouldMatch,
          "shouldNotMatch": shouldNotMatch, "solution": "", "task": "",
        ] as [String: Any]))

    guard case .regex(let regex) = fields else {
      return nil
    }

    return regex
  }

  @Test func regexesMatchLikeCoreAndARunawayOneStopsBeforeTheNext() async throws {
    let regex = try #require(
      try regexFields(
        shouldMatch: ["94103", "94103-1234"], shouldNotMatch: ["9410", "941031", "94103-12"]))
    let preview = PatternRegexPreview(timeLimit: 0.25)

    let solved = try #require(await preview.test("^\\d{5}(-\\d{4})?$", regex: regex).results)
    #expect((solved.shouldMatch + solved.shouldNotMatch).allSatisfy { $0.passes })
    guard case .unsafe = await preview.test("(\\d+)+", regex: regex) else {
      Issue.record("Expected a valid but unsafe pattern")
      return
    }
    for pattern in [#"(\d"#, "(\\d+)+[", #"\q"#] {
      guard case .unfinished = await preview.test(pattern, regex: regex) else {
        Issue.record("Expected a pattern JavaScript cannot compile with the u flag: \(pattern)")
        return
      }
    }

    let zipOnly = try #require(await preview.test(#"^\d{5}$"#, regex: regex).results)
    #expect(zipOnly.shouldMatch.map(\.passes) == [true, false])
    #expect(zipOnly.shouldNotMatch.allSatisfy { $0.passes })

    let results = try #require(await preview.test("\\d{5}", regex: regex).results)
    #expect(results.shouldMatch.map(\.match) == [0..<5, 0..<5])
    #expect(results.shouldNotMatch.map(\.passes) == [true, false, false])

    let runaway = try #require(
      try regexFields(shouldMatch: ["aab"], shouldNotMatch: [String(repeating: "a", count: 32)]))
    let started = ContinuousClock.now

    guard
      case .unsafe = await preview.test(String(repeating: "a*", count: 12) + "b", regex: runaway)
    else {
      Issue.record("Expected a timed-out pattern to be unsafe")
      return
    }
    let stopped = ContinuousClock.now
    #expect(stopped - started < .seconds(3))

    let next = try #require(await preview.test("^a+b$", regex: runaway).results)
    #expect((next.shouldMatch + next.shouldNotMatch).allSatisfy { $0.passes })
    #expect(ContinuousClock.now - stopped < .seconds(2))
  }

  @Test func aClosedRunnerStartsOverOnTheNextRun() async {
    let runner = CodeProgramRunner(interpreter: .javascript)
    _ = await runner.run("console.log(1)")
    runner.close()

    #expect(await runner.run("console.log(2)").output == "2\n")
  }

  @Test func queriesRunOnAFreshDatabaseEachTime() async {
    let runner = CodeSQLRunner()
    let tables = [
      SQLPlaygroundFields.Table(
        columns: [.init(name: "name", type: "text"), .init(name: "value", type: "integer")],
        name: "items", rows: [[.string("A's"), .number(2)], [.string("B"), .null]])
    ]

    #expect(
      await runner.run(query: "SELECT name, value FROM items ORDER BY name", tables: tables)
        == .done(SQLResult(columns: ["name", "value"], rows: tables[0].rows)))
    _ = await runner.run(query: "DROP TABLE items", tables: tables)
    #expect(
      await runner.run(query: "SELECT count(*) AS n FROM items", tables: tables)
        == .done(SQLResult(columns: ["n"], rows: [[.number(2)]])))
    #expect(
      await runner.run(query: "SELECT name FROM items WHERE value > 5", tables: tables)
        == .done(SQLResult(columns: ["name"], rows: [])))
  }

  @Test func queriesRunTheSQLiteTheServerChecksWith() async {
    let runner = CodeSQLRunner()

    #expect(
      await runner.run(
        query:
          "SELECT log(100) AS log, ln(1) AS ln, mod(7, 3) AS mod, sqrt(16) AS root, log(3, 27) AS log3",
        tables: [])
        == .done(
          SQLResult(
            columns: ["log", "ln", "mod", "root", "log3"],
            rows: [[.number(2), .number(0), .number(1), .number(4), .number(3.0000000000000004)]])))
    #expect(
      await runner.run(query: "SELECT stdev(1)", tables: []) == .error("no such function: stdev"))
    #expect(
      await runner.run(query: "SELECT MEDIAN(1)", tables: [])
        == .error("no such function: MEDIAN"))
    #expect(
      await runner.run(query: "SELECT 1e999 AS big", tables: [])
        == .done(SQLResult(columns: ["big"], rows: [[.null]])),
      "an infinite number arrives as null, as the server reads it")
  }

  @Test func queriesFailWithSQLitesMessageOrStop() async {
    #expect(
      await CodeSQLRunner().run(query: "SELECT * FROM missing", tables: [])
        == .error("no such table: missing"))
    #expect(
      await CodeSQLRunner(timeLimit: 0.01).run(
        query:
          "WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n) SELECT sum(x) FROM n",
        tables: []) == .timeout)
  }

  @Test func aQueryStopsPastTheRowsAnAnswerCanHoldAndCutsLongCells() async {
    let runner = CodeSQLRunner()
    let rows = { (count: Int) in
      "WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x < \(count)) SELECT x FROM n"
    }
    let long = await runner.run(
      query: "SELECT replace(hex(zeroblob(20000)), '00', 'x') AS text", tables: [])

    #expect(await runner.run(query: rows(200), tables: []) != .tooManyRows)
    #expect(await runner.run(query: rows(201), tables: []) == .tooManyRows)
    let columns = Array(repeating: "1", count: 201).joined(separator: ",")
    #expect(await runner.run(query: "SELECT \(columns)", tables: []) == .tooWide)
    let name = String(repeating: "🟨", count: 1000)
    #expect(await runner.run(query: "SELECT 1 AS \"\(name)x\" WHERE 0", tables: []) == .tooWide)
    #expect(
      await runner.run(query: "SELECT 1 AS \"\(name)\"", tables: [])
        == .done(SQLResult(columns: [name], rows: [[.number(1)]])))
    #expect(
      await runner.run(query: "\(rows(201)); SELECT 1 AS one", tables: [])
        == .done(SQLResult(columns: ["one"], rows: [[.number(1)]])),
      "only the last table is the result")
    #expect(
      long
        == .done(
          SQLResult(columns: ["text"], rows: [[.string(String(repeating: "x", count: 10_000))]])))
  }
}
