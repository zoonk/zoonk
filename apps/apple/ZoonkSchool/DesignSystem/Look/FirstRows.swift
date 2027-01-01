import SwiftUI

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

/// With one more than these it's drawn where "1 more" would be.
let mostFirstRows = 5

/// The first rows of a list that grows all year, and then a quiet line that draws the rest in place.
struct FirstRows<Item, Row: View>: View {
  @State private var showsAll = false

  let items: [Item]
  let id: KeyPath<Item, String>
  let most: Int
  @ViewBuilder let row: (Item) -> Row

  init(
    _ items: [Item], id: KeyPath<Item, String>, most: Int = mostFirstRows,
    @ViewBuilder row: @escaping (Item) -> Row
  ) {
    self.items = items
    self.id = id
    self.most = most
    self.row = row
  }

  var body: some View {
    let isCut = !showsAll && items.count > most + 1

    ForEach(isCut ? Array(items.prefix(most)) : items, id: id) { row($0) }
    if isCut {
      Button {
        showsAll = true
      } label: {
        Text(verbatim: MoreDoor.words(items.count - most))
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
          .contentShape(.rect)
      }
      .buttonStyle(.press)
    }
  }
}
