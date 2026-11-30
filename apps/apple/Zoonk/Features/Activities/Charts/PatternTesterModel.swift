import Foundation

enum PatternTesterFields: Decodable, Hashable, Sendable {
  struct Hint: Decodable, Hashable, Sendable {
    let hint: String
    let mistake: String
  }

  struct Example: Decodable, Hashable, Sendable {
    struct Input: Decodable, Hashable, Sendable {
      let name: String
      let value: Double
    }

    let inputs: [Input]
    let output: Double

    var values: [String: Double] {
      Dictionary(inputs.map { ($0.name, $0.value) }, uniquingKeysWith: { _, last in last })
    }
  }

  struct Regex: Hashable, Sendable {
    let task: String
    let hints: [Hint]
    let shouldMatch: [String]
    let shouldNotMatch: [String]
    let solution: String
  }

  struct Formula: Hashable, Sendable {
    let task: String
    let hints: [Hint]
    let examples: [Example]
    let solution: String
    let tolerance: ActivityCheck.Tolerance

    var names: [String] { examples.first?.inputs.map(\.name) ?? [] }

    var isSpreadsheet: Bool {
      PatternFormula.notation(for: names) == .spreadsheet
    }

    var placeholder: String {
      let first = names.first ?? "x"
      let second = names.dropFirst().first

      if isSpreadsheet { return "=\(first)*\(second ?? "2")" }

      let doubled = first.utf16.count == 1 ? "2\(first)" : "2 × \(first)"
      return "\(doubled) + \(second ?? "1")"
    }

    var shownSolution: String {
      let source = PatternFormula.source(solution)
      return isSpreadsheet ? "=\(source)" : source
    }
  }

  case regex(Regex)
  case formula(Formula)

  private enum CodingKeys: String, CodingKey {
    case mode, task, hints, shouldMatch, shouldNotMatch, solution, examples, tolerance
  }

  init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    let task = try container.decode(String.self, forKey: .task)
    let hints = try container.decode([Hint].self, forKey: .hints)
    let solution = try container.decode(String.self, forKey: .solution)

    if try container.decode(String.self, forKey: .mode) == "regex" {
      self = .regex(
        Regex(
          task: task, hints: hints,
          shouldMatch: try container.decode([String].self, forKey: .shouldMatch),
          shouldNotMatch: try container.decode([String].self, forKey: .shouldNotMatch),
          solution: solution))
    } else {
      self = .formula(
        Formula(
          task: task, hints: hints,
          examples: try container.decode([Example].self, forKey: .examples),
          solution: solution,
          tolerance: try container.decode(ActivityCheck.Tolerance.self, forKey: .tolerance)))
    }
  }

  var task: String {
    switch self {
    case .regex(let regex): regex.task
    case .formula(let formula): formula.task
    }
  }

  var hints: [Hint] {
    switch self {
    case .regex(let regex): regex.hints
    case .formula(let formula): formula.hints
    }
  }

  var solution: String {
    switch self {
    case .regex(let regex): regex.solution
    case .formula(let formula): formula.solution
    }
  }

}

struct PatternTesterAnswer: Codable, Hashable, Sendable {
  var kind = "pattern"
  let pattern: String
}

struct PatternSampleResult: Hashable, Sendable {
  let sample: String
  let match: Range<Int>?
  let passes: Bool
}

/// Regular expressions tested exactly as core grades them: JavaScript's `RegExp` with the `u` flag,
/// and only patterns that can't backtrack for exponential time.
enum PatternRegex {
  typealias Results = (shouldMatch: [PatternSampleResult], shouldNotMatch: [PatternSampleResult])

  private static let maxLength = 200

  /// Core's `compileSafeRegex` scan: a repeated group that itself repeats or alternates (like
  /// `(a+)+` or `(a|aa)*`) is refused, as are backreferences.
  static func isSafe(_ pattern: String) -> Bool {
    var groups: [Bool] = []
    var escaped = false
    var inClass = false
    var closedRiskyGroup = false

    func markInnermost() {
      if !groups.isEmpty { groups[groups.count - 1] = true }
    }

    for unit in pattern.utf16 {
      let char = Character(Unicode.Scalar(unit) ?? " ")

      if escaped {
        escaped = false
        closedRiskyGroup = false
      } else if char == "\\" {
        escaped = true
        closedRiskyGroup = false
      } else if inClass {
        inClass = char != "]"
        closedRiskyGroup = false
      } else if char == "[" {
        inClass = true
        closedRiskyGroup = false
      } else if char == "(" {
        groups.append(false)
        closedRiskyGroup = false
      } else if char == ")" {
        let risky = groups.popLast() ?? false
        closedRiskyGroup = risky
        if risky { markInnermost() }
      } else if char == "*" || char == "+" || char == "{" {
        if closedRiskyGroup { return false }
        markInnermost()
      } else if char == "|" {
        markInnermost()
        closedRiskyGroup = false
      } else {
        closedRiskyGroup = false
      }
    }

    return pattern.utf16.count <= maxLength && pattern.firstMatch(of: /\\[1-9k]/) == nil
  }
}

/// Tests patterns in a worker on a hidden page, like main, so one that backtracks without end stops
/// at main's `REGEX_TIME_LIMIT_MS` and reads as unable to run: grading stops a regex after 50 ms on
/// the server, so it fails there too. Closing the preview, or dropping it, releases the page.
@MainActor
final class PatternRegexPreview {
  enum Outcome {
    case tested(PatternRegex.Results)
    case unfinished
    case unsafe
    case unavailable

    var results: PatternRegex.Results? {
      if case .tested(let results) = self { return results }
      return nil
    }
  }

  private let page: CodeSandboxPage

  init(timeLimit: TimeInterval = 1) {
    page = CodeSandboxPage(html: CodeWorkerSources.regexPage(timeLimit: timeLimit))
  }

  func test(_ pattern: String, regex: PatternTesterFields.Regex) async -> Outcome {
    let samples = regex.shouldMatch + regex.shouldNotMatch

    guard
      let result = try? await page.call(
        """
        try { new RegExp(source, "u"); } catch { return { stop: "unfinished" }; }
        return safe ? await run({ flags: "u", samples, source }) : { stop: "unsafe" };
        """,
        arguments: ["safe": PatternRegex.isSafe(pattern), "samples": samples, "source": pattern]
      ) as? [String: Any],
      let stop = result["stop"] as? String, stop != "unavailable"
    else {
      return .unavailable
    }

    if stop == "unfinished" { return .unfinished }
    guard stop == "done", let matches = result["matches"] as? [Any] else { return .unsafe }

    let results = zip(samples, matches).enumerated().map { index, item in
      let (sample, found) = item
      let bounds = found as? [String: Any]
      let match = (bounds?["start"] as? Int).flatMap { start in
        (bounds?["end"] as? Int).map { start..<$0 }
      }
      let shouldMatch = index < regex.shouldMatch.count

      return PatternSampleResult(
        sample: sample, match: match, passes: shouldMatch ? match != nil : match == nil)
    }

    return .tested(
      (
        Array(results.prefix(regex.shouldMatch.count)),
        Array(results.dropFirst(regex.shouldMatch.count))
      ))
  }

  func close() {
    page.close()
  }
}

enum PatternFormula {
  enum Reading: Equatable {
    case readable
    case openBracket
    case unfinished
    case unknownName(String)
    case unreadable(readUpTo: String)
  }

  struct Result: Hashable, Sendable {
    let expected: Double
    let value: Double?
    let passes: Bool
  }

  fileprivate static func source(_ formula: String) -> String {
    String(formula.trimmingCharacters(in: ActivityExpression.whitespace).trimmingPrefix("="))
  }

  fileprivate static func notation(for names: [String]) -> ActivityExpression.Notation {
    !names.isEmpty && names.allSatisfy { $0.wholeMatch(of: /[A-Za-z]{1,3}[0-9]+/) != nil }
      ? .spreadsheet : .math
  }

  static func readFormula(_ formula: String, names: [String]) -> Reading {
    let source = source(formula)

    do {
      let parsed = try ActivityExpression.parse(
        source, writtenNames: names, notation: notation(for: names))
      if let unknown = parsed.names.first(where: { !names.contains($0) }) {
        return .unknownName(unknown)
      }
      return .readable
    } catch {
      if error.offset < source.utf16.count {
        let typed = formula.trimmingCharacters(in: ActivityExpression.whitespace)
        let signLength = typed.utf16.count - source.utf16.count
        let prefix = String(decoding: typed.utf16.prefix(signLength + error.offset), as: UTF16.self)
        let last = prefix.unicodeScalars.lastIndex { !ActivityExpression.whitespace.contains($0) }
        let readUpTo = last.map { String(prefix.unicodeScalars[...$0]) } ?? ""
        return .unreadable(readUpTo: readUpTo)
      }

      let scalars = source.unicodeScalars
      return scalars.filter { $0 == "(" }.count > scalars.filter { $0 == ")" }.count
        ? .openBracket : .unfinished
    }
  }

  static func test(_ formula: String, formula fields: PatternTesterFields.Formula) -> [Result] {
    let names = fields.names
    let parsed = try? ActivityExpression.parse(
      source(formula), writtenNames: names, notation: notation(for: names))

    return fields.examples.map { example in
      let value = parsed?.evaluate(variables: example.values)

      return Result(
        expected: example.output, value: value,
        passes: value.map {
          ChartsMath.isWithin($0, of: example.output, tolerance: fields.tolerance)
        } ?? false)
    }
  }
}
