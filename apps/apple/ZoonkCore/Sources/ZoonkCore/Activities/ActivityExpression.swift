import Foundation

/// Mirrors core's safe expression language (`library/activities/expression`): arithmetic only,
/// never code, and nil for anything core would reject, so a value the app shows is the one core
/// computed.
public enum ActivityExpression {
  private static let maxLength = 300
  private static let maxDepth = 32

  /// Core's `withoutRoundingError`: no double is exactly 0.1 or π, so (0.1 + 0.2) − 0.3 leaves
  /// 5.6e-17 and sin(π) 1.2e-16 where the answer is 0. A sum within one unit in the last place of
  /// its larger input, or a sine within one of its angle, is within its inputs' rounding, so it
  /// can't be told from 0.
  private static func withoutRoundingError(_ value: Double, inputSize: Double) -> Double {
    value.magnitude <= Double.ulpOfOne * inputSize ? 0 : value
  }

  private static func sum(_ left: Double, _ right: Double) -> Double {
    withoutRoundingError(left + right, inputSize: max(left.magnitude, right.magnitude))
  }

  /// Core's `MAX_ROUNDED_ANGLE`: past this, the cutoff an angle's rounding allows would keep
  /// growing until it zeroed real values, like sin(1e16) ≈ 0.78.
  private static let maxRoundedAngle = 1e9

  private static func trig(_ value: Double, radians: Double) -> Double {
    withoutRoundingError(value, inputSize: min(radians.magnitude, maxRoundedAngle))
  }

  public static func sine(_ radians: Double) -> Double {
    trig(sin(radians), radians: radians)
  }

  public static func cosine(_ radians: Double) -> Double {
    trig(cos(radians), radians: radians)
  }

  public static func tangent(_ radians: Double) -> Double {
    trig(tan(radians), radians: radians)
  }

  public static func evaluate(_ source: String, variables: [String: Double] = [:]) -> Double? {
    (try? parse(source))?.evaluate(variables: variables)
  }

  public struct ReadError: Error {
    public let offset: Int

    public init(offset: Int) {
      self.offset = offset
    }
  }

  public struct Parsed {
    fileprivate let root: Node
    public let names: [String]

    public func evaluate(variables: [String: Double]) -> Double? {
      let value = root.evaluate(variables)
      guard value.isFinite else { return nil }
      // Core's +0 for a zero result, since -sin(π) would otherwise read "−0".
      return value == 0 ? 0 : value
    }
  }

  public enum Notation {
    case math
    case spreadsheet
  }

  public static func parse(
    _ source: String, writtenNames: [String]? = nil, notation: Notation = .math
  ) throws(ReadError) -> Parsed {
    let length = source.utf16.count
    guard length <= maxLength else { throw ReadError(offset: maxLength) }

    var tokens = try tokenize(
      source, writtenNames: writtenNames,
      allowsWrittenSymbols: writtenNames != nil && notation == .math)
    if let writtenNames {
      tokens = readWrittenTokens(tokens, names: writtenNames, notation: notation)
    }

    var parser = Parser(tokens: tokens, end: length)
    let root = try parser.additive(depth: 0)
    guard parser.isAtEnd else { throw parser.error }
    return Parsed(root: root, names: parser.names.sorted())
  }

  private enum Token: Equatable {
    case number(Double)
    case identifier(String)
    case symbol(Character)

    var startsFactor: Bool {
      if case .identifier = self { return true }
      return self == .symbol("(")
    }

    func endsFactor(before next: Token) -> Bool {
      switch self {
      case .number: true
      case .identifier(let name): next != .symbol("(") || functions[name.lowercased()] == nil
      case .symbol(let symbol): symbol == ")"
      }
    }
  }

  private struct PositionedToken {
    let token: Token
    let offset: Int
  }

  private static func tokenize(
    _ source: String, writtenNames: [String]?, allowsWrittenSymbols: Bool
  ) throws(ReadError) -> [PositionedToken] {
    var tokens: [PositionedToken] = []
    let scalars = source.unicodeScalars
    var index = scalars.startIndex
    var offset = 0

    while index < scalars.endIndex {
      let scalar = scalars[index]
      let character = Character(String(scalar))
      let rest = source[index...]
      let next = scalars.index(after: index)
      let found: [Token]
      let end: String.Index

      if ProgramOutput.javaScriptSpace.contains(scalar) {
        found = []
        end = next
      } else if let match = rest.prefixMatch(
        of: #/[0-9]+\.?[0-9]*|\.[0-9]+/#.matchingSemantics(.unicodeScalar))
      {
        let decimalEnd = match.range.upperBound
        let exponent = source[decimalEnd...].prefixMatch(
          of: #/([Ee])[+-]?[0-9]+/#.matchingSemantics(.unicodeScalar))
        if let exponent, writtenNames?.contains(String(exponent.output.1)) != true {
          end = exponent.range.upperBound
        } else {
          end = decimalEnd
        }
        guard let value = Double(source[index..<end]) else { throw ReadError(offset: offset) }
        found = [.number(value)]
      } else if let match = rest.prefixMatch(
        of: #/[A-Z_a-z][A-Z_a-z0-9]*/#.matchingSemantics(.unicodeScalar))
      {
        found = [.identifier(String(match.output))]
        end = match.range.upperBound
      } else if "(),*+/^-".contains(character) {
        found = [.symbol(character)]
        end = next
      } else if allowsWrittenSymbols, let symbol = writtenSymbols[scalar] {
        found = [symbol]
        end = next
      } else if allowsWrittenSymbols,
        let match = rest.prefixMatch(of: #/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/#.matchingSemantics(.unicodeScalar)),
        let value = Double(match.output.compactMap(\.wholeNumberValue).map(String.init).joined())
      {
        found = [.symbol("^"), .number(value)]
        end = match.range.upperBound
      } else {
        throw ReadError(offset: offset)
      }

      tokens += found.map { PositionedToken(token: $0, offset: offset) }
      offset += source.utf16.distance(from: index, to: end)
      index = end
    }

    return tokens
  }

  /// Keyed by scalar, since `Character` matches canonical equivalents (U+0387 reads as `·`) that core
  /// rejects.
  private static let writtenSymbols: [Unicode.Scalar: Token] = [
    "×": .symbol("*"), "·": .symbol("*"), "⋅": .symbol("*"),
    "÷": .symbol("/"), "−": .symbol("-"), "π": .identifier("pi"),
  ]

  private static func jsRound(_ value: Double) -> Double {
    guard value.isFinite else { return value }
    let whole = value.rounded(.down)
    return value - whole >= 0.5 ? whole + 1 : whole
  }

  private static func constant(_ name: String) -> Double? {
    switch name {
    case "e": M_E
    case "pi": Double.pi
    default: nil
    }
  }

  private static func resolve(_ name: String, names: [String], notation: Notation) -> [String] {
    if notation == .spreadsheet, name.lowercased() == "log" { return ["log_base"] }

    if names.contains(name) || constant(name) != nil || functions[name.lowercased()] != nil {
      return [name]
    }

    let sameLetters = names.filter { $0.lowercased() == name.lowercased() }
    if sameLetters.count == 1 { return sameLetters }
    guard notation == .math else { return [name] }

    // Keep at most two splits per suffix. Two are enough to establish ambiguity.
    var splits: [String.Index: [[String]]] = [name.endIndex: [[]]]

    for index in name.indices.reversed() {
      var matches: [[String]] = []
      for known in names where !known.isEmpty && name[index...].hasPrefix(known) {
        let end = name.index(index, offsetBy: known.count)
        matches += (splits[end] ?? []).map { [known] + $0 }
        if matches.count >= 2 { break }
      }
      splits[index] = Array(matches.prefix(2))
    }

    let matches = splits[name.startIndex] ?? []
    return matches.count == 1 ? matches[0] : [name]
  }

  private static func readWrittenTokens(
    _ tokens: [PositionedToken], names: [String], notation: Notation
  ) -> [PositionedToken] {
    let resolved = tokens.flatMap { positioned in
      guard case .identifier(let name) = positioned.token else { return [positioned] }
      return resolve(name, names: names, notation: notation).map {
        PositionedToken(token: .identifier($0), offset: positioned.offset)
      }
    }

    guard notation == .math else { return resolved }

    var joined: [PositionedToken] = []
    for current in resolved {
      if let previous = joined.last?.token,
        current.token.startsFactor, previous.endsFactor(before: current.token)
      {
        joined.append(PositionedToken(token: .symbol("*"), offset: current.offset))
      }
      joined.append(current)
    }
    return joined
  }

  fileprivate indirect enum Node {
    case number(Double)
    case variable(String)
    case negative(Node)
    case binary(Character, Node, Node)
    case call(String, [Node])

    func evaluate(_ variables: [String: Double]) -> Double {
      switch self {
      case .number(let value):
        return value
      case .variable(let name):
        return variables[name] ?? .nan
      case .negative(let argument):
        return -argument.evaluate(variables)
      case .binary(let symbol, let left, let right):
        let lhs = left.evaluate(variables)
        let rhs = right.evaluate(variables)
        guard lhs.isFinite, rhs.isFinite else { return .nan }

        switch symbol {
        case "+": return ActivityExpression.sum(lhs, rhs)
        case "-": return ActivityExpression.sum(lhs, -rhs)
        case "*": return lhs * rhs
        case "/": return lhs / rhs
        default: return pow(lhs, rhs)
        }
      case .call(let name, let arguments):
        let values = arguments.map { $0.evaluate(variables) }
        guard values.allSatisfy(\.isFinite) else { return .nan }
        return functions[name]?.apply(values) ?? .nan
      }
    }
  }

  private struct Parser {
    let tokens: [PositionedToken]
    let end: Int
    var index = 0
    var names: Set<String> = []

    var isAtEnd: Bool { index == tokens.count }
    var error: ReadError { ReadError(offset: isAtEnd ? end : tokens[index].offset) }

    private var current: Token? { isAtEnd ? nil : tokens[index].token }

    private mutating func take(_ symbol: Character) -> Bool {
      guard current == .symbol(symbol) else { return false }
      index += 1
      return true
    }

    mutating func additive(depth: Int) throws(ReadError) -> Node {
      var node = try multiplicative(depth: depth)

      while case .symbol(let symbol) = current, symbol == "+" || symbol == "-" {
        index += 1
        node = .binary(symbol, node, try multiplicative(depth: depth))
      }
      return node
    }

    private mutating func multiplicative(depth: Int) throws(ReadError) -> Node {
      var node = try unary(depth: depth)

      while case .symbol(let symbol) = current, symbol == "*" || symbol == "/" {
        index += 1
        node = .binary(symbol, node, try unary(depth: depth))
      }
      return node
    }

    private mutating func unary(depth: Int) throws(ReadError) -> Node {
      guard depth <= ActivityExpression.maxDepth else { throw error }

      if take("+") {
        return try unary(depth: depth + 1)
      }

      if take("-") {
        return .negative(try unary(depth: depth + 1))
      }

      let base = try primary(depth: depth)
      return take("^") ? .binary("^", base, try unary(depth: depth + 1)) : base
    }

    private mutating func primary(depth: Int) throws(ReadError) -> Node {
      let start = error

      switch current {
      case .number(let value):
        index += 1
        return .number(value)
      case .identifier(let name):
        index += 1
        let function = name.lowercased()
        if current == .symbol("(") {
          guard let spec = functions[function] else { throw error }
          index += 1
          let arguments = try arguments(depth: depth + 1)
          guard (spec.minArguments...spec.maxArguments).contains(arguments.count) else {
            throw start
          }
          return .call(function, arguments)
        }

        guard functions[function] == nil else { throw start }
        if let value = constant(name) { return .number(value) }
        names.insert(name)
        return .variable(name)
      case .symbol("("):
        index += 1
        let node = try additive(depth: depth + 1)
        guard take(")") else { throw error }
        return node
      default:
        throw start
      }
    }

    private mutating func arguments(depth: Int) throws(ReadError) -> [Node] {
      if take(")") { return [] }

      var values: [Node] = []
      repeat {
        values.append(try additive(depth: depth))
      } while take(",")

      guard take(")") else { throw error }
      return values
    }
  }

  private struct Function: Sendable {
    let minArguments: Int
    let maxArguments: Int
    let apply: @Sendable ([Double]) -> Double

    static func unary(_ apply: @escaping @Sendable (Double) -> Double) -> Function {
      Function(minArguments: 1, maxArguments: 1) { apply($0[0]) }
    }
  }

  private static let functions: [String: Function] = [
    "abs": .unary { Swift.abs($0) },
    "acos": .unary(acos),
    "asin": .unary(asin),
    "atan": .unary(atan),
    "cbrt": .unary(cbrt),
    "ceil": .unary { $0.rounded(.up) },
    "cos": .unary(cosine),
    "deg": .unary { $0 * 180 / .pi },
    "exp": .unary(exp),
    "floor": .unary { $0.rounded(.down) },
    "ln": .unary(log),
    "log": .unary(log),
    "log10": .unary(log10),
    "log2": .unary(log2),
    "log_base": Function(minArguments: 1, maxArguments: 2) { arguments in
      let base = arguments.count > 1 ? arguments[1] : 10
      guard base > 0 else { return .nan }
      return base == 10 ? log10(arguments[0]) : log(arguments[0]) / log(base)
    },
    "max": Function(minArguments: 1, maxArguments: .max) { $0.max() ?? .nan },
    "min": Function(minArguments: 1, maxArguments: .max) { $0.min() ?? .nan },
    "rad": .unary { $0 * .pi / 180 },
    "round": Function(minArguments: 1, maxArguments: 2) { arguments in
      let digits = arguments.count > 1 ? arguments[1] : 0

      guard digits.rounded() == digits, (0...10).contains(digits) else {
        return .nan
      }

      let factor = pow(10, digits)
      return jsRound(arguments[0] * factor) / factor
    },
    "sign": .unary { $0 == 0 ? 0 : $0 > 0 ? 1 : -1 },
    "sin": .unary(sine),
    "sqrt": .unary(sqrt),
    "tan": .unary(tangent),
  ]
}
