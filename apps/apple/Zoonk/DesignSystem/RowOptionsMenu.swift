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
