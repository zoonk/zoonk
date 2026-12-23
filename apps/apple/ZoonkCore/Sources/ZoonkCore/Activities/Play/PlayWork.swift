import Foundation

/// What an unfinished set keeps, to open again where it was. The web keeps the same fields in a
/// practice's draft, so a set left there goes on here.
public struct PlayWork: Codable, Hashable, Sendable {
  /// Where a practice's draft keeps the set.
  public static let draftKey = "set"

  public internal(set) var isAlong = false
  /// The set was listened to at some point, so Play along took over from it.
  public internal(set) var listened = false
  public internal(set) var marks: [[PlayMark]]
  public internal(set) var part = 0
  /// Semitones from the written key to the one the learner hummed; nil until they do.
  public internal(set) var transpose: Int?

  public init(_ score: PlayScore) {
    marks = score.parts.map { _ in [] }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(isAlong, forKey: .isAlong)
    try container.encode(listened, forKey: .listened)
    try container.encode(marks, forKey: .marks)
    try container.encode(part, forKey: .part)
    // The web reads a null, and refuses a draft without the field.
    try container.encode(transpose, forKey: .transpose)
  }

  /// False for a set whose lesson changed since.
  public func fits(_ score: PlayScore) -> Bool {
    marks.count == score.parts.count && score.parts.indices.contains(part)
      && zip(marks, score.parts).allSatisfy { $0.count <= $1.sequence.count }
  }

  public var hasStarted: Bool { listened || isAlong }

  /// The set was played to its end, whether or not its answer was sent.
  public func isPlayedOut(_ score: PlayScore) -> Bool {
    zip(marks, score.parts).allSatisfy { $0.count == $1.sequence.count }
  }

  public func played(_ score: PlayScore) -> PlayedSet {
    PlayedSet(
      listened: listened,
      parts: zip(score.parts, marks).map { part, marks in
        PlayedSet.Part(key: part.key, marks: marks, tempo: part.tempo)
      })
  }
}
