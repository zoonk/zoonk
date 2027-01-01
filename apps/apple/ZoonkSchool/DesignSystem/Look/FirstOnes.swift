import SwiftUI

/// "12 more". One left out in silence is one nobody finds.
func moreWords(_ count: Int) -> String {
  String(
    localized: "waitingMore", defaultValue: "\(count) more", table: "Look",
    comment: "[button] Opens the list of everything that waits for somebody, past the first ones.")
}

extension Art {
  /// Where a picture goes, for what's left out.
  static func more(onCard: Bool) -> Art {
    .drawing { side in
      AnyView(
        Image(systemName: "ellipsis")
          .resizable().scaledToFit()
          .foregroundStyle(.mutedForeground)
          .frame(width: side * 0.3)
          .frame(width: side * 0.8, height: side * 0.8)
          .background(onCard ? Color(.background) : Color.muted, in: .circle))
    }
  }
}

/// The first of a list that grows all year. One over the limit is shown, since it fits where "1 more"
/// would be.
private struct FirstOnes<Item> {
  let shown: [Item]
  let left: Int

  init(_ all: [Item], most: Int, showsAll: Bool) {
    let isCut = !showsAll && all.count > most + 1
    shown = isCut ? Array(all.prefix(most)) : all
    left = isCut ? all.count - most : 0
  }
}

/// The first cards, inside `Doors`, and then one that says how many more and draws them in place.
struct FirstCards<Item, Card: View>: View {
  let items: [Item]
  let id: KeyPath<Item, String>
  /// With the card that says how many more, whole rows of two, three, four or six.
  var most = 11
  @ViewBuilder let card: (Item) -> Card

  @State private var showsAll = false

  var body: some View {
    let first = FirstOnes(items, most: most, showsAll: showsAll)

    ForEach(first.shown, id: id, content: card)
    if first.left > 0 {
      Door(moreWords(first.left), art: .more(onCard: true)) { showsAll = true }
    }
  }
}

/// The same for rows, with a quiet line under them.
struct FirstRows<Item, Row: View>: View {
  let items: [Item]
  let id: KeyPath<Item, String>
  var most = 5
  @ViewBuilder let row: (Item) -> Row

  @State private var showsAll = false

  var body: some View {
    let first = FirstOnes(items, most: most, showsAll: showsAll)

    ForEach(first.shown, id: id, content: row)
    if first.left > 0 {
      Button {
        showsAll = true
      } label: {
        Text(verbatim: moreWords(first.left))
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
          .contentShape(.rect)
      }
      .buttonStyle(.press)
    }
  }
}
