import SwiftUI

/// Main's `PageErrorMessage`: a page that didn't load says what didn't, and "Try again" is the
/// screen's main action, in the bottom bar. Inside a screen whose own main action stays (`inBar:
/// false`), Try again is outlined under the words instead. A page this version can't show says so and
/// offers the update when there is one, since trying again can't help.
struct PageLoadFailure<Label: View, Line: View>: View {
  @Environment(\.needsLatestApp) private var needsLatestApp

  @ViewBuilder let label: Label
  @ViewBuilder let line: Line
  var inBar = true
  let retry: () async -> Void

  init(
    inBar: Bool = true, @ViewBuilder label: () -> Label, @ViewBuilder description: () -> Line,
    retry: @escaping () async -> Void
  ) {
    self.label = label()
    self.line = description()
    self.inBar = inBar
    self.retry = retry
  }

  var body: some View {
    let message = StateMessage {
      if needsLatestApp {
        SwiftUI.Label {
          Text(.cantShowYet)
        } icon: {
          Image(systemName: "arrow.down.app")
        }
      } else {
        label
      }
    } description: {
      if !needsLatestApp { line }

      if !inBar {
        way
          .buttonStyle(.outline)
          .controlSize(.large)
      }
    }

    if inBar {
      message
        .bottomBar {
          way
            .buttonStyle(.mainAction)
        }
        .lonePage()
    } else {
      message.lonePage()
    }
  }

  @ViewBuilder private var way: some View {
    if needsLatestApp {
      UpdateOffer()
    } else {
      Button {
        Task { await retry() }
      } label: {
        Text("Try again", tableName: "DesignSystem", comment: "Loads a page that didn't load again")
      }
    }
  }
}

extension PageLoadFailure where Line == EmptyView {
  init(
    inBar: Bool = true, @ViewBuilder label: () -> Label, retry: @escaping () async -> Void
  ) {
    self.init(inBar: inBar, label: label, description: { EmptyView() }, retry: retry)
  }
}
