import Foundation

/// Core's `PlayScore`: all a set needs to be drawn, sounded and judged. No client works out a note,
/// a position or a limit of its own.
public struct PlayScore: Codable, Hashable, Sendable {
  public struct Instrument: Codable, Hashable, Sendable {
    /// Core's `InstrumentId`.
    public let id: String
    public let drawing: PlayDrawing
    /// Its General MIDI sound, counted from 0.
    public let program: Int
  }

  public struct Limits: Codable, Hashable, Sendable {
    public struct Help: Codable, Hashable, Sendable {
      public let hintAfterTries: Int
      public let passAfterTries: Int
      public let pauseAfterMs: Int
      public let playAfterMs: Int
      public let switchAfterPassed: Int
    }

    public let anyOctave: Bool
    public let cents: Double
    public let earlyMs: Int
    public let help: Help
    public let holdMs: Int
    public let inTuneCents: Double
  }

  public struct Part: Codable, Hashable, Sendable, Identifiable {
    public enum Pace: String, Codable, Hashable, Sendable {
      case free, beat
    }

    public enum View: String, Codable, Hashable, Sendable {
      case blocks, staff, tab
    }

    public let key: String
    public let title: String?
    public let pace: Pace
    public let tempo: Int
    public let times: Int
    public let beatsPerBar: Int
    public let pickup: Double?
    public let view: View
    /// Nil for `blocks`.
    public let abc: String?
    /// A singer's own hummed note takes its place, and every `midi` moves by the difference.
    public let tonicMidi: Int
    public let steps: [PlayStep]

    public var id: String { key }
  }

  public let instrument: Instrument
  public let limits: Limits
  public let parts: [Part]
}

public enum PlayHand: String, Codable, Hashable, Sendable {
  case left, right
}

/// The instrument itself; its kind is the kind of every step's `PlayPosition`.
public enum PlayDrawing: Codable, Hashable, Sendable {
  public struct OpenString: Codable, Hashable, Sendable {
    public let midi: Int
    public let written: String
  }

  public struct Hole: Codable, Hashable, Sendable, Identifiable {
    public enum Finger: String, Codable, Hashable, Sendable {
      case thumb, index, middle, ring, little
    }

    public enum Shape: String, Codable, Hashable, Sendable {
      case hole, key
      /// The lower half of the hole at the same place, drawn only while it's held.
      case half
    }

    public let id: String
    public let hand: PlayHand
    public let finger: Finger
    public let shape: Shape
    /// A main hole is 1 across, in `x` and `y`; `y` counts from the mouthpiece down.
    public let x: Double
    public let y: Double
  }

  case frets(strings: [OpenString])
  case string(strings: [OpenString])
  case keys(lowest: Int, highest: Int)
  case valves(Int)
  case slide(positions: Int)
  case holes([Hole])
  case height

  private enum CodingKeys: String, CodingKey {
    case highest, holes, kind, lowest, positions, strings, valves
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)

    switch try container.decode(String.self, forKey: .kind) {
    case "frets": self = .frets(strings: try container.decode([OpenString].self, forKey: .strings))
    case "string":
      self = .string(strings: try container.decode([OpenString].self, forKey: .strings))
    case "keys":
      self = .keys(
        lowest: try container.decode(Int.self, forKey: .lowest),
        highest: try container.decode(Int.self, forKey: .highest))
    case "valves": self = .valves(try container.decode(Int.self, forKey: .valves))
    case "slide": self = .slide(positions: try container.decode(Int.self, forKey: .positions))
    case "holes": self = .holes(try container.decode([Hole].self, forKey: .holes))
    case "height": self = .height
    default:
      throw DecodingError.dataCorruptedError(
        forKey: .kind, in: container, debugDescription: "Unsupported instrument drawing")
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)

    switch self {
    case .frets(let strings):
      try container.encode("frets", forKey: .kind)
      try container.encode(strings, forKey: .strings)
    case .string(let strings):
      try container.encode("string", forKey: .kind)
      try container.encode(strings, forKey: .strings)
    case .keys(let lowest, let highest):
      try container.encode("keys", forKey: .kind)
      try container.encode(lowest, forKey: .lowest)
      try container.encode(highest, forKey: .highest)
    case .valves(let valves):
      try container.encode("valves", forKey: .kind)
      try container.encode(valves, forKey: .valves)
    case .slide(let positions):
      try container.encode("slide", forKey: .kind)
      try container.encode(positions, forKey: .positions)
    case .holes(let holes):
      try container.encode("holes", forKey: .kind)
      try container.encode(holes, forKey: .holes)
    case .height:
      try container.encode("height", forKey: .kind)
    }
  }
}

/// Where the hands go for one step.
public enum PlayPosition: Codable, Hashable, Sendable {
  public struct StringPress: Codable, Hashable, Sendable {
    /// Nil for an open string.
    public let finger: Int?
    /// Semitones above the open string.
    public let fret: Int
    public let midi: Int
  }

  public struct Key: Codable, Hashable, Sendable {
    /// Nil when any finger can take it.
    public let finger: Int?
    public let hand: PlayHand
    public let midi: Int
  }

  /// One entry per string of the instrument; nil isn't played.
  case frets([StringPress?])
  /// `string` is its index in the instrument's strings.
  case string(Int, StringPress)
  case keys([Key])
  case valves(pressed: [Int], partial: Int)
  case slide(position: Int, partial: Int)
  /// The ids of the holes and keys held down.
  case holes(closed: [String])
  /// From the part's `tonicMidi`; `degree` is nil outside the scale.
  case height(semitones: Int, degree: Int?)

  private enum CodingKeys: String, CodingKey {
    case closed, degree, keys, kind, partial, position, pressed, semitones, string, strings
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)

    switch try container.decode(String.self, forKey: .kind) {
    case "frets": self = .frets(try container.decode([StringPress?].self, forKey: .strings))
    case "string":
      self = .string(
        try container.decode(Int.self, forKey: .string), try StringPress(from: decoder))
    case "keys": self = .keys(try container.decode([Key].self, forKey: .keys))
    case "valves":
      self = .valves(
        pressed: try container.decode([Int].self, forKey: .pressed),
        partial: try container.decode(Int.self, forKey: .partial))
    case "slide":
      self = .slide(
        position: try container.decode(Int.self, forKey: .position),
        partial: try container.decode(Int.self, forKey: .partial))
    case "holes": self = .holes(closed: try container.decode([String].self, forKey: .closed))
    case "height":
      self = .height(
        semitones: try container.decode(Int.self, forKey: .semitones),
        degree: try container.decodeIfPresent(Int.self, forKey: .degree))
    default:
      throw DecodingError.dataCorruptedError(
        forKey: .kind, in: container, debugDescription: "Unsupported position")
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)

    switch self {
    case .frets(let strings):
      try container.encode("frets", forKey: .kind)
      try container.encode(strings, forKey: .strings)
    case .string(let string, let press):
      try container.encode("string", forKey: .kind)
      try container.encode(string, forKey: .string)
      try press.encode(to: encoder)
    case .keys(let keys):
      try container.encode("keys", forKey: .kind)
      try container.encode(keys, forKey: .keys)
    case .valves(let pressed, let partial):
      try container.encode("valves", forKey: .kind)
      try container.encode(pressed, forKey: .pressed)
      try container.encode(partial, forKey: .partial)
    case .slide(let position, let partial):
      try container.encode("slide", forKey: .kind)
      try container.encode(position, forKey: .position)
      try container.encode(partial, forKey: .partial)
    case .holes(let closed):
      try container.encode("holes", forKey: .kind)
      try container.encode(closed, forKey: .closed)
    case .height(let semitones, let degree):
      try container.encode("height", forKey: .kind)
      try container.encode(semitones, forKey: .semitones)
      try container.encodeIfPresent(degree, forKey: .degree)
    }
  }
}

public struct PlayStep: Codable, Hashable, Sendable {
  public enum Sound: Hashable, Sendable {
    /// `written` is the note as the instrument's music writes it, `midi` what it sounds.
    case note(written: String, midi: Int, position: PlayPosition)
    /// `written` names each of `midis`; `pitchClasses` is what to listen for.
    case chord(
      root: String, quality: String, written: [String], midis: [Int], pitchClasses: [Int],
      position: PlayPosition)
    case rest
  }

  public let beats: Double
  public let sound: Sound

  private enum CodingKeys: String, CodingKey {
    case beats, kind, midi, midis, pitchClasses, position, quality, root, written
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    beats = try container.decode(Double.self, forKey: .beats)

    switch try container.decode(String.self, forKey: .kind) {
    case "note":
      sound = .note(
        written: try container.decode(String.self, forKey: .written),
        midi: try container.decode(Int.self, forKey: .midi),
        position: try container.decode(PlayPosition.self, forKey: .position))
    case "chord":
      sound = .chord(
        root: try container.decode(String.self, forKey: .root),
        quality: try container.decode(String.self, forKey: .quality),
        written: try container.decode([String].self, forKey: .written),
        midis: try container.decode([Int].self, forKey: .midis),
        pitchClasses: try container.decode([Int].self, forKey: .pitchClasses),
        position: try container.decode(PlayPosition.self, forKey: .position))
    case "rest": sound = .rest
    default:
      throw DecodingError.dataCorruptedError(
        forKey: .kind, in: container, debugDescription: "Unsupported step")
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(beats, forKey: .beats)

    switch sound {
    case .note(let written, let midi, let position):
      try container.encode("note", forKey: .kind)
      try container.encode(written, forKey: .written)
      try container.encode(midi, forKey: .midi)
      try container.encode(position, forKey: .position)
    case .chord(let root, let quality, let written, let midis, let pitchClasses, let position):
      try container.encode("chord", forKey: .kind)
      try container.encode(root, forKey: .root)
      try container.encode(quality, forKey: .quality)
      try container.encode(written, forKey: .written)
      try container.encode(midis, forKey: .midis)
      try container.encode(pitchClasses, forKey: .pitchClasses)
      try container.encode(position, forKey: .position)
    case .rest:
      try container.encode("rest", forKey: .kind)
    }
  }
}

/// What the device heard of a set. No sound is ever sent.
public struct PlayedSet: Codable, Hashable, Sendable {
  public struct Part: Codable, Hashable, Sendable {
    public let key: String
    /// Share of its steps played, 0 in Play along.
    public let heard: Double
    /// Steps only help got through.
    public let helped: Int
    /// It ended in Play along after starting by ear.
    public let switched: Bool
    public let tempo: Int

    public init(key: String, heard: Double, helped: Int, switched: Bool, tempo: Int) {
      self.key = key
      self.heard = heard
      self.helped = helped
      self.switched = switched
      self.tempo = tempo
    }
  }

  /// False when the whole set was Play along.
  public let listened: Bool
  public let parts: [Part]

  public init(listened: Bool, parts: [Part]) {
    self.listened = listened
    self.parts = parts
  }
}

/// The set a block plays in place of questions.
public struct PlaySetView: Codable, Hashable, Sendable {
  /// Nil until the block is finished.
  public let played: PlayedSet?
  public let score: PlayScore
}

extension ActivityAnswer {
  private struct Played: Codable {
    var kind = "played"
    let listened: Bool
    let parts: [PlayedSet.Part]
  }

  public static func played(_ set: PlayedSet) throws -> ActivityAnswer {
    try ActivityAnswer(encoding: Played(listened: set.listened, parts: set.parts))
  }

  public var played: PlayedSet? {
    kind == "played" ? try? decode(as: PlayedSet.self) : nil
  }
}
