import Foundation

/// What someone looks for on a screen of the product that nobody has a picture of, drawn from its
/// names.
public struct ProductPlace: Codable, Hashable, Sendable {
  public enum Kind: String, Codable, Hashable, Sendable {
    case choose, keys, open, press, turnOn, type
  }

  public enum Opened: Equatable, Sendable {
    case address, file, page
  }

  public let kind: Kind
  public let label: String
  /// Where it is, from the outside in. An option's ends with its setting's name.
  public let path: [String]
  /// What someone types in that field.
  public let value: String?

  public init(kind: Kind, label: String, path: [String] = [], value: String? = nil) {
    self.kind = kind
    self.label = label
    self.path = path
    self.value = value
  }

  /// Main's `readKeys`: `Ctrl+Enter` and `Ctrl-C` are two keys each, and `+` is one.
  public var keys: [String] {
    let joined = Array(
      label.replacing(
        /^(?:alt|cmd|command|control|ctrl|meta|option|shift)-(?=.)/.ignoresCase()
      ) { $0.output.dropLast() + "+" })

    return joined.indices
      .split { joined[$0] == "+" && $0 > 0 && $0 < joined.count - 1 }
      .map { part in
        String(part.map { joined[$0] }).trimmingCharacters(in: .whitespaces)
      }
      .filter { !$0.isEmpty }
  }

  /// What people need somewhere else: what goes in a field, or the name of what opens.
  public var copied: String? { kind == .open && opens != .page ? label : value }

  /// An address people can open from here.
  public var link: URL? {
    guard kind == .open, label.wholeMatch(of: /https?:\/\/\S+/.ignoresCase()) != nil else {
      return nil
    }
    return URL(string: label)
  }

  /// Main's `toOpened`: what the name opens, which says how it's drawn.
  public var opens: Opened {
    let address =
      /^(?:https?:\/\/|\/|localhost(?![A-Za-z0-9_])|[A-Za-z0-9_\-]+(?:\.[A-Za-z0-9_\-]+)+\/)/
      .ignoresCase()

    if label.contains(address) { return .address }
    return label.wholeMatch(of: /\S*\.[A-Za-z0-9]{1,8}/) == nil ? .page : .file
  }
}
