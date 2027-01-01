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

/// With one more than these it's drawn where "1 more" would be.
let mostFirstRows = 5

/// The first rows of a list that grows all year, and then a quiet line that draws the rest in place.
struct FirstRows<Item, Row: View>: View {
  @State private var showsAll = false

  let items: [Item]
  let id: KeyPath<Item, String>
  @ViewBuilder let row: (Item) -> Row

  init(_ items: [Item], id: KeyPath<Item, String>, @ViewBuilder row: @escaping (Item) -> Row) {
    self.items = items
    self.id = id
    self.row = row
  }

  var body: some View {
    let isCut = !showsAll && items.count > mostFirstRows + 1

    ForEach(isCut ? Array(items.prefix(mostFirstRows)) : items, id: id) { row($0) }
    if isCut {
      Button {
        showsAll = true
      } label: {
        Text(verbatim: moreWords(items.count - mostFirstRows))
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
          .contentShape(.rect)
      }
      .buttonStyle(.press)
    }
  }
}
