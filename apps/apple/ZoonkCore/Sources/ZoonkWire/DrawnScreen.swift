import Foundation

public struct DrawnOpening: Codable, Hashable, Sendable {
  public enum Kind: String, Codable, Hashable, Sendable {
    case pictures
  }

  public struct Picture: Codable, Hashable, Sendable {
    public let icon, label: String
  }

  public let kind: Kind
  public let pictures: [Picture]
}

public struct DrawnUses: Codable, Hashable, Sendable {
  public struct Row: Codable, Hashable, Sendable {
    public let icon, name, does: String
  }

  public let text: String
  public let rows: [Row]
}

public struct DrawnStill: Codable, Hashable, Sendable {
  public let drawing: String
  public let place: Int
  public let text: String
  public let marks: [String]
  /// The part the words are about. The rest is faded.
  public let look: DrawingArea?
}

public struct DrawnWatch: Codable, Hashable, Sendable {
  public let drawing: String
  public let start, place: Int
  public let press: String
  public let text: String
  public let marks: [String]
  public let word, after: String
  public let afterMarks: [String]
}

public struct DrawnTry: Codable, Hashable, Sendable {
  public struct Answer: Codable, Hashable, Sendable {
    public let word, line: String

    package init(word: String, line: String) {
      self.word = word
      self.line = line
    }
  }

  public struct AnswerAt: Codable, Hashable, Sendable {
    public let places: [Int]
    public let word, line: String
  }

  public let drawing: String
  public let start: Int
  public let text: String?
  public let ask: String
  public let press: String
  /// The only moves allowed here. All of them when nil.
  public let moves: [String]?
  public let works: AnswerAt
  public let misses: [AnswerAt]
  public let other: Answer?
  public let surprise: Bool?
}

/// The tool in the explanation's `explore`, or a rhythm, does its thing by itself, for the learner to
/// watch or hear.
public struct ShownTool: Codable, Hashable, Sendable {
  public struct Rhythm: Codable, Hashable, Sendable {
    public let pattern: String
    public let stepsPerBeat, tempo: Int
  }

  public let text: String
  public let word, after: String
  public let rhythm: Rhythm?
}

/// How an explanation of a drawn lesson is shown and played. A kind this version doesn't know leaves
/// the screen its own words.
public enum DrawnExplanation: Codable, Hashable, Sendable {
  case still(DrawnStill)
  case attempt(DrawnTry)
  case tool(ShownTool)
  case uses(DrawnUses)
  case watch(DrawnWatch)

  private enum CodingKeys: String, CodingKey {
    case kind
  }

  private enum Kind: String, Codable {
    case still, tool, `try`, uses, watch
  }

  public init(from decoder: any Decoder) throws {
    switch try decoder.container(keyedBy: CodingKeys.self).decode(Kind.self, forKey: .kind) {
    case .still: self = .still(try DrawnStill(from: decoder))
    case .tool: self = .tool(try ShownTool(from: decoder))
    case .try: self = .attempt(try DrawnTry(from: decoder))
    case .uses: self = .uses(try DrawnUses(from: decoder))
    case .watch: self = .watch(try DrawnWatch(from: decoder))
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)

    switch self {
    case .still(let still):
      try container.encode(Kind.still, forKey: .kind)
      try still.encode(to: encoder)
    case .tool(let tool):
      try container.encode(Kind.tool, forKey: .kind)
      try tool.encode(to: encoder)
    case .attempt(let attempt):
      try container.encode(Kind.try, forKey: .kind)
      try attempt.encode(to: encoder)
    case .uses(let uses):
      try container.encode(Kind.uses, forKey: .kind)
      try uses.encode(to: encoder)
    case .watch(let watch):
      try container.encode(Kind.watch, forKey: .kind)
      try watch.encode(to: encoder)
    }
  }
}

/// On a `categorize` board, whose groups are the lesson's own endings.
public struct DrawnBoard: Codable, Hashable, Sendable {
  public enum Kind: String, Codable, Hashable, Sendable {
    case endings
  }

  public struct Ask: Codable, Hashable, Sendable {
    public let itemId, icon, ask: String
  }

  public struct Ending: Codable, Hashable, Sendable {
    public let groupId: String
    public let place: Int
    /// Nil on all of them when their pictures don’t tell them apart.
    public let part: DrawingArea?
  }

  public let kind: Kind
  public let drawing: String
  public let asks: [Ask]
  public let endings: [Ending]
}
