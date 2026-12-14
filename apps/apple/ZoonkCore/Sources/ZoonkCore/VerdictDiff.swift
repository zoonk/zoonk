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

  public static func spaced(_ parts: [Part]) -> [Part] {
    parts.indices.flatMap { index -> [Part] in
      let part = parts[index]
      let next = index + 1 < parts.count ? parts[index + 1] : nil

      guard let next, part.kind != .same, next.kind != .same else { return [part] }
      return [part, Part(kind: .same, text: " ")]
    }
  }
}
