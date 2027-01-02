import SwiftUI

/// Where a list ends before its last one: how many more there are. Pressing it draws them in place.
struct MoreDoor: View {
  let count: Int
  let showAll: () -> Void

  static func words(_ count: Int) -> String {
    String(
      localized: "waitingMore", defaultValue: "\(count) more", table: "Look",
      comment:
        "[waiting] Opens the list of everything that waits for somebody, past the first ones.")
  }

  var body: some View {
    Door(
      Self.words(count),
      art: .more(onCard: true), open: showAll)
  }
}

/// A list that grows all year, as doors: the first ones, and the rest a press away in the same place.
struct FirstDoors<Item, Card: View, First: View>: View {
  @State private var showsAll = false

  let items: [Item]
  let id: KeyPath<Item, String>
  /// With one more than these it's drawn where "1 more" would be.
  let most: Int
  @ViewBuilder let card: (Item) -> Card
  /// Before all of them, and never counted.
  let first: First

  init(
    _ items: [Item], id: KeyPath<Item, String>, most: Int = 11,
    @ViewBuilder card: @escaping (Item) -> Card,
    @ViewBuilder first: () -> First = { EmptyView() }
  ) {
    self.items = items
    self.id = id
    self.most = most
    self.card = card
    self.first = first()
  }

  var body: some View {
    let isCut = !showsAll && items.count > most + 1

    Doors {
      first
      ForEach(isCut ? Array(items.prefix(most)) : items, id: id) { card($0) }
      if isCut { MoreDoor(count: items.count - most) { showsAll = true } }
    }
  }
}
