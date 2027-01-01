import SwiftUI

/// Where a list ends before its last one: how many more there are. Pressing it draws them in place.
struct MoreDoor: View {
  let count: Int
  let showAll: () -> Void

  var body: some View {
    Door(
      String(
        localized: "waitingMore", defaultValue: "\(count) more", table: "Look",
        comment:
          "[button] Opens the list of everything that waits for somebody, past the first ones."),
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
  @State private var showsAll = false

  let items: [Item]
  let id: KeyPath<Item, String>
  /// With one more than these it's drawn where "1 more" would be.
  let most: Int
  @ViewBuilder let card: (Item) -> Card

  init(
    _ items: [Item], id: KeyPath<Item, String>, most: Int = 11,
    @ViewBuilder card: @escaping (Item) -> Card
  ) {
    self.items = items
    self.id = id
    self.most = most
    self.card = card
  }

  var body: some View {
    let isCut = !showsAll && items.count > most + 1

    Doors {
      ForEach(isCut ? Array(items.prefix(most)) : items, id: id) { card($0) }
      if isCut { MoreDoor(count: items.count - most) { showsAll = true } }
    }
  }
}
