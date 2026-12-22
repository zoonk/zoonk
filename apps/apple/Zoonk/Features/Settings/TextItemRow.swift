import SwiftUI

/// Main's `TextItemRow`: one of the learner's own sentences in a list, with Edit and Delete in its
/// menu, and Delete on a swipe.
struct TextItemRow: View {
  let text: String
  let symbol: String
  var isMuted = false
  /// A line at the top of the menu, such as where the sentence came from.
  var menuNote: Text?
  let edit: () -> Void
  let delete: () -> Void

  var body: some View {
    // The list's shared row: its mark and its menu sit on the sentence's line, as main's do.
    RowLayout(valuePart: .declared) {
      RowSymbol(symbol)
        .foregroundStyle(.mutedForeground)
    } words: {
      Text(text)
        .typeStyle(.rowTitle)
        .foregroundStyle(isMuted ? Color(.mutedForeground) : Color(.foreground))
        .layoutPart(.label, text: Text(text))
    } value: {
      Menu {
        if let menuNote {
          Section {
            menuNote
          }
        }

        Button(action: edit) {
          Label {
            Text(
              "Edit", tableName: "Settings",
              comment: "Corrects one of the learner's own sentences, such as a remembered fact")
          } icon: {
            Image(systemName: "pencil")
          }
        }

        Button(role: .destructive, action: delete) {
          deleteLabel
        }
      } label: {
        Label {
          Text("Options for “\(text)”", tableName: "Settings")
        } icon: {
          Image(systemName: "ellipsis")
            .foregroundStyle(.mutedForeground)
        }
        .labelStyle(.iconOnly)
      }
      .buttonStyle(.ghost.icon.endsRow)
      .controlSize(.small)
      // The button sits in the row's own room, so the row is as tall as the ones without one.
      .padding(.vertical, -8)
      .layoutPart(.end, words: false)
    }
    .swipeActions {
      Button(role: .destructive, action: delete) {
        deleteLabel
      }
    }
  }

  private var deleteLabel: some View {
    Label {
      Text(
        "Delete", tableName: "Settings",
        comment: "Deletes one of the learner's own sentences, such as a remembered fact")
    } icon: {
      Image(systemName: "trash")
    }
  }
}
