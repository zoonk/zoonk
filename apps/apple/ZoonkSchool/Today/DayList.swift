import SwiftUI

struct DayListWords {
  let find: Text
  /// How many need something, for VoiceOver.
  let needs: (Int) -> Text
  let nothing: Text
}

/// A day by school or by class, one row for each: a long one is searched, or cut to the ones that
/// need something.
struct DayList<Item, Row: View>: View {
  /// As many as somebody goes through at once. With more, they look for one by its name.
  private static var easyToSee: Int { 12 }

  @State private var typed = ""
  @State private var onlyNeeds = false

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
    let isCut = onlyNeeds && !needs.isEmpty
    let asked = typed.trimmingCharacters(in: .whitespaces)
    let shown = (isCut ? needs : items).filter {
      asked.isEmpty || name($0).localizedStandardContains(asked)
    }

    if items.count > Self.easyToSee {
      SearchField(prompt: words.find, typed: $typed).followsBlock()
      if !needs.isEmpty {
        ToggleChip(isOn: isCut) {
          onlyNeeds.toggle()
        } label: {
          HStack(spacing: 6) {
            Image(systemName: "exclamationmark.circle").foregroundStyle(Color(.warning))
            Text(needs.count, format: .number)
          }
        }
        .accessibilityLabel(words.needs(needs.count))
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
