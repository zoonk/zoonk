import Foundation

public struct CategorizeFields: Decodable, Hashable, Sendable {
  public struct Group: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let label: String
    public let rule: String
  }

  public struct Item: Decodable, Hashable, Sendable, Identifiable {
    public let groupId: String
    public let id: String
    public let text: String
    public let why: String
  }

  public let excerpt: String?
  public let groups: [Group]
  public let items: [Item]

  public var expected: ActivityExpectedAnswer {
    .assignment(
      Dictionary(items.map { ($0.id, $0.groupId) }, uniquingKeysWith: { first, _ in first }))
  }

  /// The same order as on the web, which is also the order cards are dealt in.
  public var shuffledItems: [Item] {
    SeededShuffle.shuffled(items, seed: items.map(\.id).joined(separator: " "))
  }

  public func correction(for item: Item, placedIn groupId: String) -> String? {
    guard item.groupId != groupId else { return nil }
    return groups.first { $0.id == item.groupId }?.label
  }
}

/// Where each card is, and the cards sorted while dealing (last one last) for Undo.
public struct CategorizeSorting: Codable, Equatable, Sendable {
  public private(set) var placements: [String: String]
  public private(set) var history: [String] = []

  public init(placements: [String: String] = [:], history: [String] = []) {
    self.placements = placements
    self.history = history
  }

  public func cardInHand(from items: [CategorizeFields.Item]) -> CategorizeFields.Item? {
    items.first { placements[$0.id] == nil }
  }

  public mutating func sort(_ itemId: String, into groupId: String) {
    placements[itemId] = groupId
    history.append(itemId)
  }

  /// Returns the card taken back, which is the card in hand again.
  public mutating func undo() -> String? {
    guard let itemId = history.popLast() else {
      return nil
    }

    placements[itemId] = nil
    return itemId
  }

  /// Once every card is sorted. Undo only takes back cards while dealing, so the history stays.
  public mutating func move(_ itemId: String, to groupId: String) {
    placements[itemId] = groupId
  }
}

public enum CategorizePlacements {
  public static func unplaced(_ items: [CategorizeFields.Item], _ placements: [String: String])
    -> [CategorizeFields.Item]
  {
    items.filter { placements[$0.id] == nil }
  }

  public static func answer(_ items: [CategorizeFields.Item], _ placements: [String: String])
    -> ActivityAnswer?
  {
    guard unplaced(items, placements).isEmpty else {
      return nil
    }

    return .assignment(
      Dictionary(
        items.map { ($0.id, placements[$0.id] ?? "") }, uniquingKeysWith: { first, _ in first }))
  }

  public static func misplaced(
    _ items: [CategorizeFields.Item], expected: [String: String], placements: [String: String]
  ) -> [CategorizeFields.Item] {
    items.filter { placements[$0.id] != expected[$0.id] }
  }
}
