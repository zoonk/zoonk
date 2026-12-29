import SwiftUI

struct DayListWords {
  /// What the list is of.
  let title: Text
  /// The whole list, beside `needs`. A word for "all" has a gender in most languages, so each list
  /// brings its own.
  let all: Text
  let find: Text
  /// The ones that need something.
  let needs: Text
  let nothing: Text
}

/// A day by school or by class, one row for each: a long one is searched, or cut to the ones that
/// need something.
struct DayList<Item, Row: View>: View {
  private enum Only: Hashable { case needs }

  /// As many as somebody goes through at once. With more, they look for one by its name.
  private static var easyToSee: Int { 12 }

  @State private var typed = ""
  @State private var only: Only?

  let items: [Item]
  let id: KeyPath<Item, String>
  let words: DayListWords
  /// What each is found by.
  let name: (Item) -> String
  let hasNeed: (Item) -> Bool
  @ViewBuilder let row: (Item) -> Row

  var body: some View {
    let needs = items.filter(hasNeed)
    // With nothing left to look at there's no way back from an empty list but the whole one.
    let isCut = only == .needs && !needs.isEmpty
    let asked = typed.trimmingCharacters(in: .whitespaces)
    let shown = (isCut ? needs : items).filter {
      asked.isEmpty || name($0).localizedStandardContains(asked)
    }

    if items.count > Self.easyToSee {
      SearchField(prompt: words.find, typed: $typed).followsBlock()
      if !needs.isEmpty {
        FilterChips(groups: [Only.needs], selection: $only, name: words.title) { group in
          if group == nil {
            words.all
            Text(items.count, format: .number).fixedSize()
          } else {
            words.needs
            Text(needs.count, format: .number).fixedSize()
          }
        }
        .listBlock()
        .followsBlock()
      }
    }

    ForEach(shown, id: id) { row($0) }

    if shown.isEmpty {
      words.nothing
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .listBlock()
    }
  }
}
