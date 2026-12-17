import Foundation

public enum VerdictDiff {
  public struct Part: Equatable, Sendable {
    public enum Kind: Equatable, Sendable {
      case same
      case wrong
      case right
    }

    public let kind: Kind
    public let text: String

    public init(kind: Kind, text: String) {
      self.kind = kind
      self.text = text
    }
  }

  public static func spoken(_ parts: [Part]) -> String {
    spaced(parts.filter { $0.kind != .wrong }).map(\.text).joined()
  }

  /// Longer than this, a struck passage and its fix wrap like the sentence they're in (main's
  /// `SHORT_PAIR`).
  static let shortPair = 32

  /// Changed parts side by side get a space between them. A short struck passage and its fix move
  /// to the next line whole, so they never read as two things.
  public static func spaced(_ parts: [Part]) -> [Part] {
    let short = Set(
      parts.indices.dropLast().filter { index in
        parts[index].kind == .wrong && parts[index + 1].kind == .right
          && parts[index].text.count + parts[index + 1].text.count <= shortPair
      }.flatMap { [$0, $0 + 1] })

    return parts.indices.flatMap { index -> [Part] in
      let part =
        short.contains(index)
        ? Part(kind: parts[index].kind, text: parts[index].text.replacing(" ", with: "\u{00A0}"))
        : parts[index]
      let next = index + 1 < parts.count ? parts[index + 1] : nil

      guard let next, part.kind != .same, next.kind != .same else { return [part] }
      return [part, Part(kind: .same, text: short.contains(index + 1) ? "\u{00A0}" : " ")]
    }
  }
}
