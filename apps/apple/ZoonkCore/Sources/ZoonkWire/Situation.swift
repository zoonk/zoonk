import Foundation

/// Core's `simulation` step content (`library/steps/contract/simulation-content.ts`): one screen of a
/// situation. Every `simulation` step of a lesson carries the same `situation`, so each screen plays
/// on its own; only `twist` records a verdict.
public struct SimulationContent: Codable, Hashable, Sendable {
  public enum Screen: Codable, Hashable, Sendable {
    case run
    case wayBack
    case rule(slot: String)
    case twist(id: String)

    public var isRule: Bool {
      if case .rule = self { true } else { false }
    }

    public var isTwist: Bool {
      if case .twist = self { true } else { false }
    }

    private enum CodingKeys: String, CodingKey {
      case kind, slot, twist
    }

    public init(from decoder: any Decoder) throws {
      let container = try decoder.container(keyedBy: CodingKeys.self)

      switch try container.decode(String.self, forKey: .kind) {
      case "run": self = .run
      case "wayBack": self = .wayBack
      case "rule": self = .rule(slot: try container.decode(String.self, forKey: .slot))
      case "twist": self = .twist(id: try container.decode(String.self, forKey: .twist))
      case let kind:
        throw DecodingError.dataCorruptedError(
          forKey: .kind, in: container, debugDescription: "Unknown screen \(kind)")
      }
    }

    public func encode(to encoder: any Encoder) throws {
      var container = encoder.container(keyedBy: CodingKeys.self)

      switch self {
      case .run: try container.encode("run", forKey: .kind)
      case .wayBack: try container.encode("wayBack", forKey: .kind)
      case .rule(let slot):
        try container.encode("rule", forKey: .kind)
        try container.encode(slot, forKey: .slot)
      case .twist(let id):
        try container.encode("twist", forKey: .kind)
        try container.encode(id, forKey: .twist)
      }
    }
  }

  public let screen: Screen
  public let situation: Situation

  public var ruleSlot: Situation.RuleSlot? {
    guard case .rule(let slot) = screen else { return nil }
    return situation.ruleSlots.first { $0.id == slot }
  }

  public var twist: Situation.Twist? {
    guard case .twist(let id) = screen else { return nil }
    return situation.twists.first { $0.id == id }
  }

  public init(screen: Screen, situation: Situation) {
    self.screen = screen
    self.situation = situation
  }
}

/// How a value is stored, rounded and shown: money in whole minor units, whole counts, or a real
/// measure compared only by a margin.
public enum SituationUnit: Codable, Hashable, Sendable {
  case money(currency: String, minorDigits: Int)
  case count
  case measure(decimals: Int, symbol: String)

  private enum CodingKeys: String, CodingKey {
    case currency, decimals, kind, minorDigits, symbol
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)

    switch try container.decode(String.self, forKey: .kind) {
    case "money":
      self = .money(
        currency: try container.decode(String.self, forKey: .currency),
        minorDigits: try container.decode(Int.self, forKey: .minorDigits))
    case "measure":
      self = .measure(
        decimals: try container.decode(Int.self, forKey: .decimals),
        symbol: try container.decode(String.self, forKey: .symbol))
    default:
      self = .count
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)

    switch self {
    case .money(let currency, let minorDigits):
      try container.encode("money", forKey: .kind)
      try container.encode(currency, forKey: .currency)
      try container.encode(minorDigits, forKey: .minorDigits)
    case .count:
      try container.encode("count", forKey: .kind)
    case .measure(let decimals, let symbol):
      try container.encode("measure", forKey: .kind)
      try container.encode(decimals, forKey: .decimals)
      try container.encode(symbol, forKey: .symbol)
    }
  }
}

/// A fact holds one value, or one per turn; expressions read the current turn's.
public enum SituationFactValue: Codable, Hashable, Sendable {
  case one(Double)
  case perTurn([Double])

  public init(from decoder: any Decoder) throws {
    let container = try decoder.singleValueContainer()

    if let value = try? container.decode(Double.self) {
      self = .one(value)
    } else {
      self = .perTurn(try container.decode([Double].self))
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.singleValueContainer()

    switch self {
    case .one(let value): try container.encode(value)
    case .perTurn(let values): try container.encode(values)
    }
  }

  public func at(turn: Int) -> Double {
    switch self {
    case .one(let value): value
    case .perTurn(let values): values.isEmpty ? 0 : values[min(turn, values.count - 1)]
    }
  }
}

public indirect enum SituationPredicate: Codable, Hashable, Sendable {
  public enum Comparison: String, Codable, Hashable, Sendable {
    case lt, lte, eq, gte, gt
  }

  case compare(left: String, op: Comparison, right: String)
  case all([SituationPredicate])
  case any([SituationPredicate])

  private enum CodingKeys: String, CodingKey {
    case left, of, op, right
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    let op = try container.decode(String.self, forKey: .op)

    switch op {
    case "all": self = .all(try container.decode([SituationPredicate].self, forKey: .of))
    case "any": self = .any(try container.decode([SituationPredicate].self, forKey: .of))
    default:
      guard let comparison = Comparison(rawValue: op) else {
        throw DecodingError.dataCorruptedError(
          forKey: .op, in: container, debugDescription: "Unknown op \(op)")
      }

      self = .compare(
        left: try container.decode(String.self, forKey: .left), op: comparison,
        right: try container.decode(String.self, forKey: .right))
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)

    switch self {
    case .compare(let left, let op, let right):
      try container.encode(left, forKey: .left)
      try container.encode(op, forKey: .op)
      try container.encode(right, forKey: .right)
    case .all(let parts):
      try container.encode("all", forKey: .op)
      try container.encode(parts, forKey: .of)
    case .any(let parts):
      try container.encode("any", forKey: .op)
      try container.encode(parts, forKey: .of)
    }
  }
}

public struct SituationOperation: Codable, Hashable, Sendable {
  public enum Kind: Hashable, Sendable {
    case set(quantity: String, value: String)
    case add(quantity: String, amount: String)
    case transfer(from: String, to: String, amount: String)
    case schedule(record: String, amount: String, count: String)
    case reveal(fact: String)
    case goto(beat: String)
    /// Plays no more beats: the run ends with this outcome once the turn closes.
    case end(outcome: String)
  }

  public let kind: Kind
  public let when: SituationPredicate?

  private enum CodingKeys: String, CodingKey {
    case amount, beat, count, fact, from, op, outcome, quantity, record, to, value, when
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    when = try container.decodeIfPresent(SituationPredicate.self, forKey: .when)
    let text = { (key: CodingKeys) in try container.decode(String.self, forKey: key) }

    switch try container.decode(String.self, forKey: .op) {
    case "set": kind = .set(quantity: try text(.quantity), value: try text(.value))
    case "add": kind = .add(quantity: try text(.quantity), amount: try text(.amount))
    case "transfer":
      kind = .transfer(from: try text(.from), to: try text(.to), amount: try text(.amount))
    case "schedule":
      kind = .schedule(
        record: try text(.record), amount: try text(.amount), count: try text(.count))
    case "reveal": kind = .reveal(fact: try text(.fact))
    case "goto": kind = .goto(beat: try text(.beat))
    case "end": kind = .end(outcome: try text(.outcome))
    case let op:
      throw DecodingError.dataCorruptedError(
        forKey: .op, in: container, debugDescription: "Unknown op \(op)")
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encodeIfPresent(when, forKey: .when)

    switch kind {
    case .set(let quantity, let value):
      try container.encode("set", forKey: .op)
      try container.encode(quantity, forKey: .quantity)
      try container.encode(value, forKey: .value)
    case .add(let quantity, let amount):
      try container.encode("add", forKey: .op)
      try container.encode(quantity, forKey: .quantity)
      try container.encode(amount, forKey: .amount)
    case .transfer(let from, let to, let amount):
      try container.encode("transfer", forKey: .op)
      try container.encode(from, forKey: .from)
      try container.encode(to, forKey: .to)
      try container.encode(amount, forKey: .amount)
    case .schedule(let record, let amount, let count):
      try container.encode("schedule", forKey: .op)
      try container.encode(record, forKey: .record)
      try container.encode(amount, forKey: .amount)
      try container.encode(count, forKey: .count)
    case .reveal(let fact):
      try container.encode("reveal", forKey: .op)
      try container.encode(fact, forKey: .fact)
    case .goto(let beat):
      try container.encode("goto", forKey: .op)
      try container.encode(beat, forKey: .beat)
    case .end(let outcome):
      try container.encode("end", forKey: .op)
      try container.encode(outcome, forKey: .outcome)
    }
  }
}

/// One choice per beat reached, in the order played: the move and the value given to each of its
/// inputs. The server replays what a client sends.
public struct SituationChoice: Codable, Hashable, Sendable {
  public let beat: String
  public var inputs: [String: Double]
  public let move: String
  public let tagged: Bool?

  public init(beat: String, inputs: [String: Double] = [:], move: String, tagged: Bool? = nil) {
    self.beat = beat
    self.inputs = inputs
    self.move = move
    self.tagged = tagged
  }

  /// What a client sends: the server's choice has no `tagged`.
  public var sent: SituationChoice {
    SituationChoice(beat: beat, inputs: inputs, move: move)
  }
}

public struct Situation: Codable, Hashable, Sendable {
  /// A stepped range a carried value or amount may arrive with.
  public struct Carry: Codable, Hashable, Sendable {
    public let max: Double
    public let min: Double
    public let step: Double
  }

  public struct Quantity: Codable, Hashable, Sendable {
    public let carry: Carry?
    public let id: String
    public let label: String
    public let max: Double
    public let min: Double
    public let start: Double
    public let unit: SituationUnit

    public init(
      id: String, label: String, unit: SituationUnit, start: Double, min: Double, max: Double,
      carry: Carry? = nil
    ) {
      self.carry = carry
      self.id = id
      self.label = label
      self.max = max
      self.min = min
      self.start = start
      self.unit = unit
    }
  }

  public struct Fact: Codable, Hashable, Sendable {
    public let id: String
    public let label: String
    public let unit: SituationUnit
    public let value: SituationFactValue
  }

  public struct Record: Codable, Hashable, Sendable {
    /// Set when a running record crosses lessons in the learner's world.
    public struct RecordCarry: Codable, Hashable, Sendable {
      public let amount: Carry
      public let maxRemaining: Int
    }

    /// One record already running when the situation starts without a world.
    public struct Start: Codable, Hashable, Sendable {
      public let amount: Double
      public let count: Int
      public let remaining: Int
    }

    public let carry: RecordCarry?
    public let id: String
    public let label: String
    public let maxCount: Int
    public let maxPending: Int
    public let start: Start?
    public let target: String
  }

  public struct Input: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let inRun: Bool
    public let label: String
    public let max: Double
    public let min: Double
    public let start: Double
    public let step: Double
    public let unit: SituationUnit
  }

  public struct Move: Codable, Hashable, Sendable, Identifiable {
    public let decision: String?
    public let id: String
    public let inputs: [Input]
    public let label: String
    public let ops: [SituationOperation]

    public init(id: String, label: String, ops: [SituationOperation]) {
      self.decision = nil
      self.id = id
      self.inputs = []
      self.label = label
      self.ops = ops
    }
  }

  public struct Line: Codable, Hashable, Sendable {
    public let speaker: String
    public let text: String
  }

  public struct Beat: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let lines: [Line]?
    public let moves: [Move]
    public let prompt: String
    public let turn: Int

    public init(id: String, prompt: String, moves: [Move], turn: Int) {
      self.id = id
      self.lines = nil
      self.moves = moves
      self.prompt = prompt
      self.turn = turn
    }
  }

  public struct Basis: Codable, Hashable, Sendable {
    public let position: Int
    public let quote: String
  }

  public struct Outcome: Codable, Hashable, Sendable, Identifiable {
    public enum Check: String, Codable, Hashable, Sendable {
      case eachTurn, end
    }

    public enum Kind: String, Codable, Hashable, Sendable {
      case bite, sound, neutral
    }

    public let basis: Basis
    public let check: Check
    public let id: String
    public let kind: Kind
    public let text: String
    public let title: String
    public let when: SituationPredicate?
  }

  public struct Reading: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let label: String
    public let negative: String?
    public let quantity: String
    public let turn: Int?
  }

  public struct RuleSlot: Codable, Hashable, Sendable, Identifiable {
    public struct Action: Codable, Hashable, Sendable, Identifiable {
      public let id: String
      public let input: Input
      public let label: String
      public let ops: [SituationOperation]
    }

    public struct Practice: Codable, Hashable, Sendable {
      public let choices: [SituationChoice]
      public let facts: [String: SituationFactValue]?
    }

    public struct Readout: Codable, Hashable, Sendable {
      public let reading: String
      public let text: String
    }

    public struct Trigger: Codable, Hashable, Sendable, Identifiable {
      public let id: String
      public let label: String
      public let move: String
    }

    public struct Words: Codable, Hashable, Sendable {
      public let afterAmount: String?
      public let beforeAction: String
      public let beforeTrigger: String
    }

    public let actions: [Action]
    public let id: String
    public let practice: Practice
    public let prompt: String
    public let readout: Readout
    public let triggers: [Trigger]
    public let words: Words
  }

  public enum Twist: Codable, Hashable, Sendable, Identifiable {
    public struct Option: Codable, Hashable, Sendable, Identifiable {
      public let id: String
      public let text: String
      public let value: Double
    }

    public struct Predict: Codable, Hashable, Sendable {
      public let choices: [SituationChoice]
      public let facts: [String: SituationFactValue]
      public let id: String
      public let options: [Option]
      public let prompt: String
      public let reading: String
    }

    public struct Plan: Codable, Hashable, Sendable {
      public let accept: [String]
      public let facts: [String: SituationFactValue]
      public let id: String
      public let prompt: String
    }

    case predict(Predict)
    case plan(Plan)

    private enum CodingKeys: String, CodingKey {
      case kind
    }

    public init(from decoder: any Decoder) throws {
      let container = try decoder.container(keyedBy: CodingKeys.self)

      switch try container.decode(String.self, forKey: .kind) {
      case "predict": self = .predict(try Predict(from: decoder))
      case "plan": self = .plan(try Plan(from: decoder))
      case let kind:
        throw DecodingError.dataCorruptedError(
          forKey: .kind, in: container, debugDescription: "Unknown twist \(kind)")
      }
    }

    public func encode(to encoder: any Encoder) throws {
      var container = encoder.container(keyedBy: CodingKeys.self)

      switch self {
      case .predict(let twist):
        try container.encode("predict", forKey: .kind)
        try twist.encode(to: encoder)
      case .plan(let twist):
        try container.encode("plan", forKey: .kind)
        try twist.encode(to: encoder)
      }
    }

    public var id: String {
      switch self {
      case .predict(let twist): twist.id
      case .plan(let twist): twist.id
      }
    }

    public var prompt: String {
      switch self {
      case .predict(let twist): twist.prompt
      case .plan(let twist): twist.prompt
      }
    }

    public var facts: [String: SituationFactValue] {
      switch self {
      case .predict(let twist): twist.facts
      case .plan(let twist): twist.facts
      }
    }
  }

  public enum View: Codable, Hashable, Sendable {
    case ledger(fact: String, factLabel: String, quantity: String, quantityLabel: String)
    case conversation(readings: [String])
    /// The situation drawn: expressions over its quantity and fact ids and `turn`.
    case drawing(ModelShapes)

    private enum CodingKeys: String, CodingKey {
      case fact, factLabel, kind, quantity, quantityLabel, readings
    }

    public init(from decoder: any Decoder) throws {
      let container = try decoder.container(keyedBy: CodingKeys.self)

      switch try container.decode(String.self, forKey: .kind) {
      case "ledger":
        self = .ledger(
          fact: try container.decode(String.self, forKey: .fact),
          factLabel: try container.decode(String.self, forKey: .factLabel),
          quantity: try container.decode(String.self, forKey: .quantity),
          quantityLabel: try container.decode(String.self, forKey: .quantityLabel))
      case "conversation":
        self = .conversation(readings: try container.decode([String].self, forKey: .readings))
      case "drawing":
        self = .drawing(try ModelShapes(from: decoder))
      case let kind:
        throw DecodingError.dataCorruptedError(
          forKey: .kind, in: container, debugDescription: "Unknown view \(kind)")
      }
    }

    public func encode(to encoder: any Encoder) throws {
      var container = encoder.container(keyedBy: CodingKeys.self)

      switch self {
      case .ledger(let fact, let factLabel, let quantity, let quantityLabel):
        try container.encode("ledger", forKey: .kind)
        try container.encode(fact, forKey: .fact)
        try container.encode(factLabel, forKey: .factLabel)
        try container.encode(quantity, forKey: .quantity)
        try container.encode(quantityLabel, forKey: .quantityLabel)
      case .conversation(let readings):
        try container.encode("conversation", forKey: .kind)
        try container.encode(readings, forKey: .readings)
      case .drawing(let shapes):
        try container.encode("drawing", forKey: .kind)
        try shapes.encode(to: encoder)
      }
    }
  }

  public struct EachTurn: Codable, Hashable, Sendable {
    public let end: [SituationOperation]
    public let start: [SituationOperation]

    public init(end: [SituationOperation] = [], start: [SituationOperation] = []) {
      self.end = end
      self.start = start
    }
  }

  public struct Paths: Codable, Hashable, Sendable {
    public let sound: [SituationChoice]
    public let tempting: [SituationChoice]
  }

  public struct Turn: Codable, Hashable, Sendable {
    public let label: String
    public let name: String

    public init(label: String, name: String) {
      self.label = label
      self.name = name
    }
  }

  public struct WayBack: Codable, Hashable, Sendable {
    public let afterBite: String
    public let afterSound: String
    public let readings: [String]
  }

  public struct World: Codable, Hashable, Sendable {
    public let id: String
    public let title: String
  }

  public let beats: [Beat]
  public let eachTurn: EachTurn
  public let facts: [Fact]
  public let id: String
  public let outcomes: [Outcome]
  public let paths: Paths
  public let quantities: [Quantity]
  public let readings: [Reading]
  public let records: [Record]
  public let ruleSlots: [RuleSlot]
  public let turns: [Turn]
  public let twists: [Twist]
  public let view: View
  public let wayBack: WayBack
  public let world: World?
}
