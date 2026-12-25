import Foundation

/// The player owns the prompt, the check and the feedback; the template's renderer reads its own
/// `fields` from `payload`.
public struct ActivityStepContent: Codable, Hashable, Sendable {
  public let template: String
  public let prompt: String
  public struct Practice: Codable, Hashable, Sendable {
    public struct Bridge: Codable, Hashable, Sendable {
      public let title, text: String
    }
    public struct Hint: Codable, Hashable, Sendable {
      public let text: String
    }
    public let bridge: Bridge
    public let hints: [Hint]
  }
  public let practice: Practice?
  public let check: ActivityCheck
  public let data: ActivityData?
  public private(set) var payload: JSONValue
  /// Sent on the step beside `content`, so `LessonStep` fills it in.
  public internal(set) var offersSolution = false
  public internal(set) var minTolerance: ActivityCheck.Tolerance?
  /// Sent on the step beside `content`, so `LessonStep` fills it in.
  public internal(set) var roundedAnswer: ActivityRoundedAnswer?
  /// Sent on the step beside `content`, so `LessonStep` fills it in.
  public internal(set) var baseMap: ActivityBaseMap?
  /// Sent on the step beside `content`, so `LessonStep` fills it in.
  public internal(set) var codeLanguage: CodeLanguageDescriptor?
  /// Set only for `play`, and sent on the step beside `content`, so `LessonStep` fills it in.
  public internal(set) var score: PlayScore?
  /// Set for every practice but `play` and `speak`, and sent on the step beside `content`, so
  /// `LessonStep` fills it in.
  public internal(set) var guide: PracticeGuide?

  private enum CodingKeys: String, CodingKey {
    case check, practice, data, prompt, template
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    template = try container.decode(String.self, forKey: .template)
    prompt = try container.decode(String.self, forKey: .prompt)
    practice = try container.decodeIfPresent(Practice.self, forKey: .practice)
    check = try container.decode(ActivityCheck.self, forKey: .check)
    data = try container.decodeIfPresent(ActivityData.self, forKey: .data)
    payload = try JSONValue(from: decoder)
  }

  public func encode(to encoder: any Encoder) throws {
    try payload.encode(to: encoder)
  }

  public func fields<Fields: Decodable>(as type: Fields.Type = Fields.self) throws -> Fields {
    try payload.activityFields(as: type)
  }

  /// The same activity drawn from a turn's own fields.
  public func drawn(from fields: [String: JSONValue]) -> ActivityStepContent {
    var drawn = self
    if case .object(var object) = payload {
      object["fields"] = .object(fields)
      drawn.payload = .object(object)
    }
    return drawn
  }
}

/// Core's `ActivityRoundedAnswer`: a numeric check's answer as every app writes it, rounded to the
/// places its hint names. `places` is nil for a whole-number answer, which needs no rounding.
public struct ActivityRoundedAnswer: Codable, Hashable, Sendable {
  public let places: Int?
  public let value: Double

  public init(places: Int?, value: Double) {
    self.places = places
    self.value = value
  }
}

public struct ActivityExploreContent: Codable, Hashable, Sendable {
  public let template: String
  public let data: ActivityData?
  public let payload: JSONValue
  /// Sent on the step beside `content`, so `LessonStep` fills it in.
  public internal(set) var baseMap: ActivityBaseMap?
  /// Sent on the step beside `content`, so `LessonStep` fills it in.
  public internal(set) var codeLanguage: CodeLanguageDescriptor?
  /// Set only for `play`, and sent on the step beside `content`, so `LessonStep` fills it in.
  public internal(set) var score: PlayScore?

  private enum CodingKeys: String, CodingKey {
    case data, template
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    template = try container.decode(String.self, forKey: .template)
    data = try container.decodeIfPresent(ActivityData.self, forKey: .data)
    payload = try JSONValue(from: decoder)
  }

  public func encode(to encoder: any Encoder) throws {
    try payload.encode(to: encoder)
  }

  public func fields<Fields: Decodable>(as type: Fields.Type = Fields.self) throws -> Fields {
    try payload.activityFields(as: type)
  }
}

public struct ActivityData: Codable, Hashable, Sendable {
  public struct Source: Codable, Hashable, Sendable {
    public let title: String
    public let publisher: String?
    public let url: String?
    public let year: Int?
  }

  public let isExample: Bool?
  public let source: Source?
}

/// `interaction`: the canvas's end state is the answer.
public enum ActivityCheck: Codable, Hashable, Sendable {
  public struct Option: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let isCorrect: Bool
    public let reason: String
    public let text: String
    public let value: Double?
  }

  public struct Input: Codable, Hashable, Sendable {
    public let name: String
    public let value: Double
  }

  public struct Tolerance: Codable, Hashable, Sendable {
    public enum Kind: String, Codable, Hashable, Sendable {
      case absolute, relative
    }

    public let kind: Kind
    public let value: Double

    public init(kind: Kind, value: Double) {
      self.kind = kind
      self.value = value
    }
  }

  case choice(question: String, options: [Option], inputs: [Input]?, output: String?)
  case numeric(
    question: String, answer: Double, tolerance: Tolerance, unit: String?, explanation: String,
    inputs: [Input]?, output: String?)
  case interaction(explanation: String)
  case explore(explanation: String)

  public var isExplore: Bool {
    if case .explore = self { true } else { false }
  }

  private enum CodingKeys: String, CodingKey {
    case answer, explanation, inputs, kind, options, output, question, tolerance, unit
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)

    switch try container.decode(String.self, forKey: .kind) {
    case "choice":
      self = .choice(
        question: try container.decode(String.self, forKey: .question),
        options: try container.decode([Option].self, forKey: .options),
        inputs: try container.decodeIfPresent([Input].self, forKey: .inputs),
        output: try container.decodeIfPresent(String.self, forKey: .output))
    case "numeric":
      self = .numeric(
        question: try container.decode(String.self, forKey: .question),
        answer: try container.decode(Double.self, forKey: .answer),
        tolerance: try container.decode(Tolerance.self, forKey: .tolerance),
        unit: try container.decodeIfPresent(String.self, forKey: .unit),
        explanation: try container.decode(String.self, forKey: .explanation),
        inputs: try container.decodeIfPresent([Input].self, forKey: .inputs),
        output: try container.decodeIfPresent(String.self, forKey: .output))
    case "explore":
      self = .explore(explanation: try container.decode(String.self, forKey: .explanation))
    case "interaction":
      self = .interaction(explanation: try container.decode(String.self, forKey: .explanation))
    default:
      throw DecodingError.dataCorruptedError(
        forKey: .kind, in: container, debugDescription: "Unsupported activity check")
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)

    switch self {
    case .choice(let question, let options, let inputs, let output):
      try container.encode("choice", forKey: .kind)
      try container.encode(question, forKey: .question)
      try container.encode(options, forKey: .options)
      try container.encodeIfPresent(inputs, forKey: .inputs)
      try container.encodeIfPresent(output, forKey: .output)
    case .numeric(
      let question, let answer, let tolerance, let unit, let explanation, let inputs, let output):
      try container.encode("numeric", forKey: .kind)
      try container.encode(question, forKey: .question)
      try container.encode(answer, forKey: .answer)
      try container.encode(tolerance, forKey: .tolerance)
      try container.encodeIfPresent(unit, forKey: .unit)
      try container.encode(explanation, forKey: .explanation)
      try container.encodeIfPresent(inputs, forKey: .inputs)
      try container.encodeIfPresent(output, forKey: .output)
    case .explore(let explanation):
      try container.encode("explore", forKey: .kind)
      try container.encode(explanation, forKey: .explanation)
    case .interaction(let explanation):
      try container.encode("interaction", forKey: .kind)
      try container.encode(explanation, forKey: .explanation)
    }
  }

  public var explanation: String? {
    switch self {
    case .choice: nil
    case .numeric(_, _, _, _, let explanation, _, _), .interaction(let explanation),
      .explore(let explanation):
      explanation
    }
  }
}

public struct ActivityAnswer: Codable, Hashable, Sendable {
  public let value: JSONValue

  public init(value: JSONValue) {
    self.value = value
  }

  /// `answer` must encode the API's `kind` field.
  public init(encoding answer: some Encodable) throws {
    value = try JSONValue(encoding: answer)
  }

  public init(from decoder: any Decoder) throws {
    value = try JSONValue(from: decoder)
  }

  public func encode(to encoder: any Encoder) throws {
    try value.encode(to: encoder)
  }

  public static func choice(optionId: String) -> ActivityAnswer {
    ActivityAnswer(value: .object(["kind": .string("choice"), "optionId": .string(optionId)]))
  }

  public static func numeric(_ number: Double) -> ActivityAnswer {
    ActivityAnswer(value: .object(["kind": .string("numeric"), "value": .number(number)]))
  }

  public var kind: String? {
    guard case .string(let kind) = value["kind"] else {
      return nil
    }

    return kind
  }

  public var optionId: String? {
    guard case .string(let id) = value["optionId"] else {
      return nil
    }

    return id
  }

  public var number: Double? {
    guard case .number(let number) = value["value"] else {
      return nil
    }

    return number
  }

  public func decode<Answer: Decodable>(as type: Answer.Type = Answer.self) throws -> Answer {
    try value.decode(as: type)
  }
}
