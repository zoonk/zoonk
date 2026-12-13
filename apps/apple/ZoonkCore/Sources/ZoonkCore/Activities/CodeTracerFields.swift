import Foundation

public struct CodeTracerFields: Decodable, Sendable {
  public struct Value: Decodable, Sendable {
    public let name: String
    public let value: JSONValue

    public init(name: String, value: JSONValue) {
      self.name = name
      self.value = value
    }
  }

  public struct Step: Decodable, Sendable {
    public let line: Int
    public let values: [Value]

    public init(line: Int, values: [Value]) {
      self.line = line
      self.values = values
    }
  }

  public struct Option: Decodable, Sendable, Identifiable {
    public let id: String
    public let text: String

    public init(id: String, text: String) {
      self.id = id
      self.text = text
    }
  }

  public struct Pause: Decodable, Sendable {
    public let options: [Option]
    public let question: String
    public let step: Int
    public let variable: String

    public init(options: [Option], question: String, step: Int, variable: String) {
      self.options = options
      self.question = question
      self.step = step
      self.variable = variable
    }
  }

  public let code: String
  public let language: String
  public let pauses: [Pause]
  public let trace: [Step]
  public let watch: [String]

  public init(
    code: String, language: String, pauses: [Pause], trace: [Step], watch: [String]
  ) {
    self.code = code
    self.language = language
    self.pauses = pauses
    self.trace = trace
    self.watch = watch
  }

  /// Pause position to the option equal to the traced value, as core's `expected`.
  public var expectedPairs: [String: String] {
    Dictionary(
      uniqueKeysWithValues: pauses.enumerated().map {
        (String($0.offset), rightOption($0.element)?.id ?? "")
      })
  }

  /// The option that reads the traced value: the trace marks the answer, not the options.
  public func rightOption(_ pause: Pause) -> Option? {
    let traced = tracedText(pause)
    return pause.options.first { $0.text.trimmingCharacters(in: .whitespacesAndNewlines) == traced }
  }

  public func tracedText(_ pause: Pause) -> String? {
    guard trace.indices.contains(pause.step) else {
      return nil
    }

    return trace[pause.step].values.first { $0.name == pause.variable }.map { Self.text($0.value) }
  }

  /// A watched variable at a step: a step lists only the values it shows, so a variable keeps its
  /// last known value until a step changes it.
  public func value(of name: String, at step: Int) -> String? {
    guard step >= 0 else {
      return nil
    }

    return trace.prefix(step + 1).flatMap(\.values).last { $0.name == name }.map {
      Self.text($0.value)
    }
  }

  /// The pause the next step asks: the first still without a prediction, then the step's first.
  public func upcomingPause(after step: Int, predictions: [String: String]) -> Int? {
    let next = pauses.indices.filter { pauses[$0].step == step + 1 }
    return next.first { predictions[String($0)] == nil } ?? next.first
  }

  /// A traced value as JavaScript's `String(value)` writes it, which is what core compares.
  public static func text(_ value: JSONValue) -> String {
    switch value {
    case .string(let text): text
    case .bool(let flag): flag ? "true" : "false"
    case .number(let number):
      number.rounded() == number && abs(number) < 1e18 ? String(Int64(number)) : String(number)
    default: ""
    }
  }
}
