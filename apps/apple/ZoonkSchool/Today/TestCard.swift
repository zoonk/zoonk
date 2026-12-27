import SwiftUI

/// A test many classes take, first on somebody's day: its days, its name, what it's about, and the
/// page of the web's where they go on with it.
struct TestCard<Beside: View>: View {
  let days: String
  let title: String
  let about: Text
  /// How far it is, from 0 to 1.
  var share: Double?
  let action: Text
  let page: URL
  /// Beside its days.
  @ViewBuilder let beside: Beside

  var body: some View {
    TopCard {
      FlowLayout(spacing: 10) {
        Label {
          Text(verbatim: days).foregroundStyle(.mutedForeground)
        } icon: {
          Image(systemName: "list.clipboard")
        }
        .typeStyle(.body)
        beside
      }
      Text(verbatim: title).typeStyle(.heroTitle)
      about.typeStyle(.body).foregroundStyle(.mutedForeground)
      // The words above say the same.
      if let share { Meter(value: share).accessibilityHidden(true) }
      WebPageButton(words: action, page: page)
        .buttonStyle(.mainAction)
        .controlSize(.large)
        .buttonSizing(.flexible)
    }
  }
}
