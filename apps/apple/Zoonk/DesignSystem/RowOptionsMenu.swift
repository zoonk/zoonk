import SwiftUI

/// The "…" that ends a row with its own options.
struct RowOptionsMenu<Items: View>: View {
  let title: Text
  var isBusy = false
  @ViewBuilder let items: Items

  var body: some View {
    Menu {
      items
    } label: {
      Label {
        title
      } icon: {
        Image(systemName: "ellipsis")
          .foregroundStyle(.mutedForeground)
          .coveredBySpinner(isBusy)
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.ghost.icon.endsRow)
    .controlSize(.small)
    // The button sits in the row's own room, so the row is as tall as the ones without one.
    .padding(.vertical, -8)
    .layoutPart(.end, words: false)
  }
}

/// Changes a row's words, from its options.
struct RowEditButton: View {
  let title: Text
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      Label {
        title
      } icon: {
        Image(systemName: "pencil")
      }
    }
  }
}

/// Deletes a row, from its options and on a swipe.
struct RowDeleteButton: View {
  let title: Text
  let action: () -> Void

  var body: some View {
    Button(role: .destructive, action: action) {
      Label {
        title
      } icon: {
        Image(systemName: "trash")
      }
    }
  }
}
