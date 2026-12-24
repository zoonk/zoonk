/// A practice as the turns it's played in, which core works out on every read and sends on the step
/// beside `content`. A turn with a block or a move this version doesn't know leaves the step without
/// its guide, and the practice is played whole.
public struct PracticeGuide: Codable, Hashable, Sendable {
  public struct Help: Codable, Hashable, Sendable {
    /// Idle time before what's live moves once.
    public let nudgeAfterMs: Int
    /// Idle time before the app offers to do the turn.
    public let showAfterMs: Int
  }

  public let help: Help
  public let turns: [GuideTurn]
}

public struct GuideTurn: Codable, Hashable, Sendable, Identifiable {
  public let ask: String?
  public let id: String
  public let move: GuideMove
  /// What the turn draws, from top to bottom.
  public let scene: [GuideBlock]
  public let tell: String?
}

public enum GuideMove: Codable, Hashable, Sendable {
  public struct Look: Codable, Hashable, Sendable {
    public enum Press: String, Codable, Hashable, Sendable {
      case `continue`, listen, run
    }

    /// What pressing Listen or Run draws.
    public let after: [GuideBlock]?
    public let press: Press
  }

  public struct Option: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let isCorrect: Bool
    public let line: String?
    /// What the turn draws once this is pressed; nil when nothing changes.
    public let scene: [GuideBlock]?
    public let text: String
  }

  public struct Pick: Codable, Hashable, Sendable {
    public let isCode: Bool
    public let options: [Option]
  }

  public struct Build: Codable, Hashable, Sendable {
    public struct Placed: Codable, Hashable, Sendable {
      public let id: String
      /// What the turn draws with this in place.
      public let scene: [GuideBlock]
    }

    public struct Piece: Codable, Hashable, Sendable, Identifiable {
      public let id: String
      public let line: String
      public let text: String
    }

    public let line: String?
    /// The right pieces, as they're pressed.
    public let order: [Placed]
    public let pieces: [Piece]
  }

  public struct Tap: Codable, Hashable, Sendable {
    public let elsewhere: String
    /// How many right places finish the turn.
    public let need: Int
    /// A block's part goes by the id the block gives it, and a tool's by what a press adds to or
    /// takes from its saved work or selection. `text` names the part for a screen reader.
    public let places: [Option]
  }

  public struct Rest: Codable, Hashable, Sendable {
    public struct Range: Codable, Hashable, Sendable {
      public let from: Double
      public let to: Double
    }

    public let answer: Double
    /// The tool's own control, by its name.
    public let control: String
    public let line: String?
    /// Where the control rests to finish the turn.
    public let right: Range
  }

  public struct Typed: Codable, Hashable, Sendable {
    public struct Accepts: Codable, Hashable, Sendable {
      /// Roundings of the answer that count, only as they're written.
      public let also: [Double]
      public let value: Double
      public let within: Double
    }

    public let accepts: Accepts
    /// What the turn draws once it's right; nil when nothing changes.
    public let after: [GuideBlock]?
    public let label: String
    public let line: String?
    public let miss: String?
    public let unit: String?
  }

  public struct Tool: Codable, Hashable, Sendable {
    /// The activity's own check grades it. Without one it's free to use.
    public let hasGoal: Bool
  }

  case look(Look)
  case pick(Pick)
  case build(Build)
  case tap(Tap)
  case set(Rest)
  case type(Typed)
  case tool(Tool)

  public init(from decoder: any Decoder) throws {
    switch try GuideKind.read(decoder) {
    case "look": self = .look(try Look(from: decoder))
    case "pick": self = .pick(try Pick(from: decoder))
    case "build": self = .build(try Build(from: decoder))
    case "tap": self = .tap(try Tap(from: decoder))
    case "set": self = .set(try Rest(from: decoder))
    case "type": self = .type(try Typed(from: decoder))
    case "tool": self = .tool(try Tool(from: decoder))
    default: throw UnsupportedAPIEnum()
    }
  }

  public func encode(to encoder: any Encoder) throws {
    switch self {
    case .look(let look): try GuideKind.write("look", look, to: encoder)
    case .pick(let pick): try GuideKind.write("pick", pick, to: encoder)
    case .build(let build): try GuideKind.write("build", build, to: encoder)
    case .tap(let tap): try GuideKind.write("tap", tap, to: encoder)
    case .set(let rest): try GuideKind.write("set", rest, to: encoder)
    case .type(let typed): try GuideKind.write("type", typed, to: encoder)
    case .tool(let tool): try GuideKind.write("tool", tool, to: encoder)
    }
  }
}

/// How a part of a drawing stands: `now` is what to look at, `done` is settled, `wrong` is what a
/// miss put there and `dim` is out of play.
public enum GuidePartState: String, Codable, Hashable, Sendable {
  case dim, done, now, plain, wrong
}

public enum GuideBlock: Codable, Hashable, Sendable {
  /// Each amount as a bar, against the one they're all compared with.
  public struct Amounts: Codable, Hashable, Sendable {
    public struct Bar: Codable, Hashable, Sendable {
      public let label: String
      /// `now` marks how far the bar is from the line.
      public let state: GuidePartState
      public let value: Double
    }

    public struct Limit: Codable, Hashable, Sendable {
      public let label: String
      public let value: Double
    }

    public let bars: [Bar]
    public let limit: Limit?
    public let unit: String?
  }

  public struct Code: Codable, Hashable, Sendable {
    public struct Line: Codable, Hashable, Sendable {
      public struct Gap: Codable, Hashable, Sendable {
        /// UTF-16 offset in the line's text.
        public let at: Int
        /// Nil while it's still to fill.
        public let text: String?
      }

      public let gap: Gap?
      public let state: GuidePartState
      /// The line without what goes in its gap.
      public let text: String
    }

    public struct Value: Codable, Hashable, Sendable {
      public let name: String
      public let state: GuidePartState
      public let value: String?
    }

    public let label: String?
    public let language: String
    public let lines: [Line]
    public let values: [Value]
  }

  /// One case as a short record: what each thing is, beside it.
  public struct Facts: Codable, Hashable, Sendable {
    public struct Fact: Codable, Hashable, Sendable {
      public let label: String
      public let state: GuidePartState
      public let value: String
    }

    public let facts: [Fact]
  }

  public struct Passage: Codable, Hashable, Sendable {
    /// A part of the text, by UTF-16 offsets.
    public struct Mark: Codable, Hashable, Sendable, Identifiable {
      public let end: Int
      public let id: String
      public let start: Int
      public let state: GuidePartState
    }

    public let author: String?
    public let marks: [Mark]
    /// Never rich text, so the marks' offsets hold.
    public let text: String
    public let title: String?
  }

  public struct Rows: Codable, Hashable, Sendable {
    /// How a row follows the one before it. A row alone, joined by `none`, is what the turn is about.
    public enum Join: String, Codable, Hashable, Sendable {
      case arrow, none, number
    }

    public struct Row: Codable, Hashable, Sendable, Identifiable {
      public let icon: String?
      public let id: String
      public let note: String?
      public let state: GuidePartState
      /// Nil while the row is still to fill.
      public let text: String?
    }

    public let join: Join
    public let rows: [Row]
  }

  /// What the person using a program sees.
  public struct Screen: Codable, Hashable, Sendable {
    public let label: String?
    public let lines: [String]
  }

  public struct Table: Codable, Hashable, Sendable {
    public struct Column: Codable, Hashable, Sendable, Identifiable {
      public let id: String
      public let state: GuidePartState
      public let text: String
    }

    public struct Cell: Codable, Hashable, Sendable, Identifiable {
      public let id: String
      public let isNumber: Bool
      public let state: GuidePartState
      /// Nil while the cell is still to fill.
      public let text: String?
    }

    public let columns: [Column]
    public let id: String
    /// The table's words are names in a program.
    public let isCode: Bool
    public let rows: [[Cell]]
    public let state: GuidePartState
    public let title: String?
  }

  /// The template's own drawing.
  public struct Tool: Codable, Hashable, Sendable {
    public let answer: ActivityAnswer?
    /// Drawn as an explanation's tool is: nothing asked, and what has one right end is there.
    public let explores: Bool
    /// The template's fields for this turn. Nil for the activity's own.
    public let fields: [String: JSONValue]?
    /// Where the tool stands, by the keys its saved work uses.
    public let work: [String: String]
  }

  case amounts(Amounts)
  case code(Code)
  case facts(Facts)
  case passage(Passage)
  /// The step's own picture.
  case picture
  case rows(Rows)
  case screen(Screen)
  case table(Table)
  case tool(Tool)

  public init(from decoder: any Decoder) throws {
    switch try GuideKind.read(decoder) {
    case "amounts": self = .amounts(try Amounts(from: decoder))
    case "code": self = .code(try Code(from: decoder))
    case "facts": self = .facts(try Facts(from: decoder))
    case "passage": self = .passage(try Passage(from: decoder))
    case "picture": self = .picture
    case "rows": self = .rows(try Rows(from: decoder))
    case "screen": self = .screen(try Screen(from: decoder))
    case "table": self = .table(try Table(from: decoder))
    case "tool": self = .tool(try Tool(from: decoder))
    default: throw UnsupportedAPIEnum()
    }
  }

  public func encode(to encoder: any Encoder) throws {
    switch self {
    case .amounts(let amounts): try GuideKind.write("amounts", amounts, to: encoder)
    case .code(let code): try GuideKind.write("code", code, to: encoder)
    case .facts(let facts): try GuideKind.write("facts", facts, to: encoder)
    case .passage(let passage): try GuideKind.write("passage", passage, to: encoder)
    case .picture: try GuideKind.write("picture", to: encoder)
    case .rows(let rows): try GuideKind.write("rows", rows, to: encoder)
    case .screen(let screen): try GuideKind.write("screen", screen, to: encoder)
    case .table(let table): try GuideKind.write("table", table, to: encoder)
    case .tool(let tool): try GuideKind.write("tool", tool, to: encoder)
    }
  }
}

/// A part of a guide says what it is in `kind`, beside its own fields.
private enum GuideKind: CodingKey {
  case kind

  static func read(_ decoder: any Decoder) throws -> String {
    try decoder.container(keyedBy: Self.self).decode(String.self, forKey: .kind)
  }

  static func write(_ kind: String, _ part: (any Encodable)? = nil, to encoder: any Encoder) throws
  {
    var container = encoder.container(keyedBy: Self.self)
    try container.encode(kind, forKey: .kind)
    try part?.encode(to: encoder)
  }
}
