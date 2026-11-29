import Foundation
import Testing

@testable import Zoonk

@MainActor
struct CodeHighlightTests {
  private let catalog = CodeLanguages(catalog: .bundled)

  private func lines(_ code: String, _ language: String?) -> [[CodeHighlight.Token]] {
    CodeHighlight.lines(of: code, scanner: catalog.scanner(named: language))
  }

  /// Main's `syntax-golden.test.ts`, on the same corpus: every token ends where main's does, in
  /// UTF-16 units.
  @Test func colorsTheGoldenCorpusAsMainDoes() throws {
    let corpus = try JSONDecoder().decode([GoldenCase].self, from: Data(contentsOf: Self.corpusURL))
    #expect(corpus.count > 20)

    for golden in corpus {
      let source =
        golden.code + String(repeating: golden.suffix?.text ?? "", count: golden.suffix?.count ?? 0)
      let highlighted = lines(source, golden.language)

      #expect(
        highlighted.map { $0.map(\.text).joined() } == source.components(separatedBy: "\n"),
        "\(golden.id)")

      let ends = highlighted.map { line in
        var end = 0
        return line.map { token in
          end += token.text.utf16.count
          return GoldenCase.End(kind: "\(token.kind)", end: end)
        }
      }

      #expect(ends == golden.lines, "\(golden.id)")
    }
  }

  @Test func theBundledCatalogHasEveryLanguageCoreLists() {
    let ids = Set(CodeLanguageCatalog.bundled.languages.map(\.id))
    #expect(ids.isSuperset(of: ["javascript", "python", "sql", "rust", "cobol", "text"]))
  }

  @Test func aNameTheCatalogDoesntKnowColorsWithTheFallback() {
    let empty = CodeLanguages(catalog: CodeLanguageCatalog(languages: []))
    let code = "x = 'a' // note"

    #expect(
      CodeHighlight.lines(of: code, scanner: empty.scanner(named: "javascript"))
        == CodeHighlight.lines(of: code, scanner: .fallback))
    #expect(
      colored(CodeHighlight.lines(of: code, scanner: empty.scanner(named: "new-lang")))
        == ["string 'a'", "comment // note"])
  }

  @Test func aProfileThatRequiresAnUnknownBehaviorColorsPlain() {
    let profile = CodeLanguageCatalog.SyntaxProfile(
      keywords: ["let"], lineComments: ["//"], requires: ["indentedBlocks"],
      strings: [.init(open: "\"", close: "\"", escape: "backslash")])
    let catalog = CodeLanguages(
      catalog: CodeLanguageCatalog(languages: [
        .init(id: "new-lang", name: "New", aliases: ["nl"], syntax: profile)
      ]))

    let highlighted = CodeHighlight.lines(
      of: #"let x = "a" // note"#, scanner: catalog.scanner(named: "NL"))
    #expect(highlighted.flatMap { $0 }.allSatisfy { $0.kind == .plain })
    #expect(catalog.language(named: "NL")?.name == "New")
  }

  @Test func aProfileWithAnIgnorableFieldStillDecodesAndColors() throws {
    let json = """
      {"languages":[{"id":"new-lang","name":"New","aliases":[],"future":1,
       "syntax":{"blockComments":[],"builtins":[],"ignoreCase":false,"keywords":["let"],
        "lineComments":["//"],"requires":[],"strings":[],"flags":["shout"],"palette":"warm"}},
       {"id":"broken","name":"Broken"}]}
      """
    let decoded = try JSONDecoder().decode(CodeLanguageCatalog.self, from: Data(json.utf8))
    #expect(decoded.languages.map(\.id) == ["new-lang"])

    let catalog = CodeLanguages(catalog: decoded)
    #expect(
      colored(CodeHighlight.lines(of: "let x // y", scanner: catalog.scanner(named: "new-lang")))
        == ["keyword let", "comment // y"])
  }

  @Test func aNewerCatalogReplacesLanguagesByIDAndKeepsTheRest() {
    let newer = CodeLanguageCatalog(languages: [
      .init(id: "javascript", name: "JS Next", aliases: [], syntax: .init())
    ])
    let merged = CodeLanguageCatalog.bundled.merging(newer)

    #expect(merged.languages.first { $0.id == "javascript" }?.name == "JS Next")
    #expect(merged.languages.contains { $0.id == "python" })
  }

  @Test func keepsTheTextOfEveryLineExactlyIncludingIndentation() {
    let code = "total = 0\nfor n in range(3):\n    total += n\n\tprint(total)  \r\nend"

    #expect(
      lines(code, "python").map { $0.map(\.text).joined() } == code.components(separatedBy: "\n"))
  }

  @Test func keepsEmptyLines() {
    #expect(lines("a = 1\n\nb = 2", "python").count == 3)
  }

  @Test func aWrappedLineKeepsItsIndentationInColumnsWithTabsAtFourColumnStops() {
    let line = CodeLineText(lines("  \t  print(x)", "python")[0])

    #expect(line.indent == 6)
    #expect(line.runs.map(\.text).joined() == "print(x)")
    #expect(line.written == "  \t  print(x)")
  }

  @Test func drawsEachSpaceOfIndentationAColumnWideUntilTheDeepestLineWouldLeaveUnderTenColumns() {
    // 29 columns of 10 pt: twelve deep leaves seventeen for code, so every space keeps its column.
    #expect(abs(CodeIndent.step(deepest: 12, column: 10, across: 290) - 10) < 0.001)
    // 16 columns: the deepest line's twelve spaces share the six left after ten for its code.
    #expect(abs(CodeIndent.step(deepest: 12, column: 10, across: 160) - 5) < 0.001)
    // Under ten columns in all, the indentation still gets a third of the width.
    #expect(abs(CodeIndent.step(deepest: 8, column: 10, across: 96) - 4) < 0.001)
    // Not measured yet, or nothing indented.
    #expect(CodeIndent.step(deepest: 8, column: 10, across: nil) == 10)
    #expect(CodeIndent.step(deepest: 0, column: 10, across: 96) == 10)
  }

  @Test func startsWrappedRowsAtTheLinesIndentationPlusItsHang() {
    #expect(CodeIndent.rows(indent: 8, step: 5, column: 10) == 40)
    #expect(CodeIndent.rows(indent: 8, hang: 2, step: 5, column: 10) == 60)
  }

  /// Main's `coloredLine`: the line's colored runs, without the plain ones.
  private func colored(_ lines: [[CodeHighlight.Token]]) -> [String] {
    lines[0].filter { $0.kind != .plain }.map { "\($0.kind) \($0.text)" }
  }

  private func colored(_ line: String, _ language: String) -> [String] {
    colored(lines(line, language))
  }

  @Test func colorsEveryLanguageTheCodeRunnerRunsOnAServerAsMainDoes() {
    #expect(
      colored(#"Console.WriteLine($"Hi {name}"); // C#"#, "csharp")
        == ["builtin Console", #"string $"Hi {name}""#, "comment // C#"])
    #expect(
      colored("func main() { fmt.Println(`raw`) }", "go")
        == ["keyword func", "builtin fmt", "string `raw`"])
    #expect(
      colored(#"let mut n: i32 = 2; println!("{n}");"#, "rust")
        == [
          "keyword let", "keyword mut", "builtin i32", "number 2", "builtin println",
          #"string "{n}""#,
        ])
    #expect(
      colored(#"let total: Int = 3; print("\(total)")"#, "swift")
        == ["keyword let", "builtin Int", "number 3", "builtin print", #"string "\(total)""#])
    #expect(
      colored("fun main() { val c = 'x'; println(c) }", "kotlin")
        == ["keyword fun", "keyword val", "string 'x'", "builtin println"])
    #expect(
      colored("<?php echo strlen($name); # PHP", "php")
        == ["keyword <?php", "keyword echo", "builtin strlen", "comment # PHP"])
    #expect(colored("#[Attribute] class Example {}", "php") == ["keyword class"])
    #expect(
      colored(#"def greet = puts "hi" # Ruby"#, "ruby")
        == ["keyword def", "builtin puts", #"string "hi""#, "comment # Ruby"])
  }

  @Test func aRustLifetimeIsANameNotAStringToTheLinesEnd() {
    #expect(
      colored("fn first<'a>(s: &'a str) -> char { 'x' }", "rust")
        == ["keyword fn", "builtin str", "builtin char", "string 'x'"])
  }

  private static let corpusURL = URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent()
    .appending(path: "../../../packages/learn/src/code/fixtures/syntax-golden.json")
}

/// One case of main's `syntax-golden.json`.
private struct GoldenCase: Decodable {
  struct End: Decodable, Equatable, CustomStringConvertible {
    let kind: String
    let end: Int

    var description: String { "\(kind)@\(end)" }
  }

  struct Suffix: Decodable {
    let text: String
    let count: Int
  }

  let id: String
  let language: String?
  let code: String
  let lines: [[End]]
  let suffix: Suffix?
}
