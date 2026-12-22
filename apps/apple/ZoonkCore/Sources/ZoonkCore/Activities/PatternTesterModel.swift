import Foundation

public enum PatternTesterFields: Decodable, Hashable, Sendable {
  public struct Hint: Decodable, Hashable, Sendable {
    public let hint: String
    public let mistake: String
  }

  public struct Example: Decodable, Hashable, Sendable {
    public struct Input: Decodable, Hashable, Sendable {
      public let name: String
      public let value: Double
    }

    public let inputs: [Input]
    public let output: Double

    public var values: [String: Double] {
      Dictionary(inputs.map { ($0.name, $0.value) }, uniquingKeysWith: { _, last in last })
    }
  }

  public struct Regex: Hashable, Sendable {
    public let task: String
    public let hints: [Hint]
    public let shouldMatch: [String]
    public let shouldNotMatch: [String]
    public let solution: String
  }

  public struct Formula: Hashable, Sendable {
    public let task: String
    public let hints: [Hint]
    public let examples: [Example]
    public let solution: String
    public let tolerance: ActivityCheck.Tolerance

    public var names: [String] { examples.first?.inputs.map(\.name) ?? [] }

    public var isSpreadsheet: Bool {
      PatternFormula.notation(for: names) == .spreadsheet
    }

    public var placeholder: String {
      let first = names.first ?? "x"
      let second = names.dropFirst().first

      if isSpreadsheet { return "=\(first)*\(second ?? "2")" }

      let doubled = first.utf16.count == 1 ? "2\(first)" : "2 × \(first)"
      return "\(doubled) + \(second ?? "1")"
    }

    public var shownSolution: String {
      let source = PatternFormula.source(solution)
      return isSpreadsheet ? "=\(source)" : source
    }
  }

  case regex(Regex)
  case formula(Formula)

  private enum CodingKeys: String, CodingKey {
    case mode, task, hints, shouldMatch, shouldNotMatch, solution, examples, tolerance
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    let task = try container.decode(String.self, forKey: .task)
    let hints = try container.decode([Hint].self, forKey: .hints)
    let solution = try container.decode(String.self, forKey: .solution)

    switch try container.decode(String.self, forKey: .mode) {
    case "regex":
      self = .regex(
        Regex(
          task: task, hints: hints,
          shouldMatch: try container.decode([String].self, forKey: .shouldMatch),
          shouldNotMatch: try container.decode([String].self, forKey: .shouldNotMatch),
          solution: solution))
    case "formula":
      self = .formula(
        Formula(
          task: task, hints: hints,
          examples: try container.decode([Example].self, forKey: .examples),
          solution: solution,
          tolerance: try container.decode(ActivityCheck.Tolerance.self, forKey: .tolerance)))
    default:
      throw UnsupportedAPIEnum()
    }
  }

  public var task: String {
    switch self {
    case .regex(let regex): regex.task
    case .formula(let formula): formula.task
    }
  }

  public var hints: [Hint] {
    switch self {
    case .regex(let regex): regex.hints
    case .formula(let formula): formula.hints
    }
  }

  public var solution: String {
    switch self {
    case .regex(let regex): regex.solution
    case .formula(let formula): formula.solution
    }
  }

}

public struct PatternTesterAnswer: Codable, Hashable, Sendable {
  public var kind = "pattern"
  public let pattern: String

  public init(kind: String = "pattern", pattern: String) {
    self.kind = kind
    self.pattern = pattern
  }
}

public struct PatternSampleResult: Hashable, Sendable {
  public let sample: String
  public let match: Range<Int>?
  public let passes: Bool

  public init(sample: String, match: Range<Int>?, passes: Bool) {
    self.sample = sample
    self.match = match
    self.passes = passes
  }
}

/// Regular expressions tested exactly as core grades them: JavaScript's `RegExp` with the `u` flag,
/// and only patterns that can't backtrack for exponential time.
public enum PatternRegex {
  public typealias Results = (
    shouldMatch: [PatternSampleResult], shouldNotMatch: [PatternSampleResult]
  )

  private static let maxLength = 200

  /// Core's `compileSafeRegex` scan: a repeated group that itself repeats or alternates (like
  /// `(a+)+` or `(a|aa)*`) is refused, as are backreferences.
  public static func isSafe(_ pattern: String) -> Bool {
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

public enum PatternFormula {
  public enum Reading: Equatable {
    case readable
    case openBracket
    case unfinished
    case unknownName(String)
    case unreadable(readUpTo: String)
  }

  public struct Result: Hashable, Sendable {
    public let expected: Double
    public let value: Double?
    public let passes: Bool
  }

  fileprivate static func source(_ formula: String) -> String {
    String(formula.trimmingCharacters(in: ActivityExpression.whitespace).trimmingPrefix("="))
  }

  fileprivate static func notation(for names: [String]) -> ActivityExpression.Notation {
    !names.isEmpty && names.allSatisfy { $0.wholeMatch(of: /[A-Za-z]{1,3}[0-9]+/) != nil }
      ? .spreadsheet : .math
  }

  public static func readFormula(_ formula: String, names: [String]) -> Reading {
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

  public static func test(_ formula: String, formula fields: PatternTesterFields.Formula)
    -> [Result]
  {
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
