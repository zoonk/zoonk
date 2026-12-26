import Foundation

/// What opened the app from outside: the part of an address after its `#`, which no server ever saw.
public enum SchoolLink: Hashable, Sendable {
  /// The square on a student's card.
  case card(String)
  /// A message the school sent to a family.
  case message(String)

  /// Nil for any other address, a square printed by somebody else included.
  public init?(_ url: URL) {
    guard ["http", "https"].contains(url.scheme), url.host() != nil,
      let held = url.fragment(percentEncoded: true), !held.isEmpty
    else {
      return nil
    }

    var path = url.pathComponents.filter { $0 != "/" }
    // The page's language, when it has one.
    if path.count == 2, path[0].count == 2 { path.removeFirst() }

    switch path {
    case ["card"]: self = .card(held)
    case ["m"]: self = .message(held)
    default: return nil
    }
  }
}
