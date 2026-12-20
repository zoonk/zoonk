import SwiftUI

/// Main's `AppKeyboardShortcutsDialog`: the list `?` opens, each key under where it works.
struct KeyboardShortcutsSheet: View {
  var body: some View {
    DetailsSheet(
      title: Text(
        "Keyboard shortcuts", tableName: "Navigation",
        comment: "Title of the list of keyboard shortcuts")
    ) {
      ForEach(ShortcutGroup.allCases) { group in
        Section {
          ForEach(group.shortcuts) { shortcut in
            ListRow(Text(shortcut.line)) {
              EmptyView()
            } trailing: {
              KeyMarker { shortcut.cap }
            }
            .accessibilityElement(children: .combine)
            .accessibilityValue(Text(verbatim: shortcut.spokenCap))
          }
        } header: {
          SectionTitle(Text(group.title))
        }
      }
    }
  }
}
