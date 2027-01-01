import SwiftUI

/// Where a list ends before its last one: how many more there are. Pressing it draws them in place.
struct MoreDoor: View {
  let count: Int
  let showAll: () -> Void

  static func words(_ count: Int) -> String {
    String(
      localized: "waitingMore", defaultValue: "\(count) more", table: "Look",
      comment:
        "[button] Opens the list of everything that waits for somebody, past the first ones.")
  }

  var body: some View {
    Door(
      Self.words(count),
      art: .drawing { side in
        AnyView(
          Image(systemName: "ellipsis")
            .resizable().scaledToFit()
            .foregroundStyle(.mutedForeground)
            .frame(width: side * 0.25)
            .frame(width: side * 0.6, height: side * 0.6)
            .background(Color(.background), in: .circle))
      }, open: showAll)
  }
}

/// A list that grows all year, as doors: the first ones, and the rest a press away in the same place.
struct FirstDoors<Item, Card: View>: View {
  /// With one more than these it's drawn where "1 more" would be.
  private static var most: Int { 11 }

  @State private var showsAll = false

  let items: [Item]
  let id: KeyPath<Item, String>
  @ViewBuilder let card: (Item) -> Card

  init(_ items: [Item], id: KeyPath<Item, String>, @ViewBuilder card: @escaping (Item) -> Card) {
    self.items = items
    self.id = id
    self.card = card
  }

  var body: some View {
    let isCut = !showsAll && items.count > Self.most + 1

    Doors {
      ForEach(isCut ? Array(items.prefix(Self.most)) : items, id: id) { card($0) }
      if isCut { MoreDoor(count: items.count - Self.most) { showsAll = true } }
    }
  }
}
