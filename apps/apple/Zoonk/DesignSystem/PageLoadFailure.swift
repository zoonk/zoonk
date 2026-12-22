import SwiftUI

/// Main's `PageErrorMessage`: a page that didn't load says what didn't, and "Try again" is the
/// screen's main action, in the bottom bar. Inside a screen whose own main action stays (`inBar:
/// false`), Try again is outlined under the words instead. A page that needs a newer version of the
/// app says so and leads to the update, since trying again can't help.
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
          Text(
            "Update the app to see this", tableName: "DesignSystem",
            comment:
              "Sentence telling the learner what to do, as the title in place of a page the installed version of the app can't show. The button under it opens the app's store page."
          )
        } icon: {
          Image(systemName: "arrow.down.app")
        }
      } else {
        label
      }
    } description: {
      if !needsLatestApp { line }
    } actions: {
      if !inBar {
        way
          .buttonStyle(.outline)
      }
    }
    .lonePage()

    if inBar {
      message.bottomBar {
        way
          .buttonStyle(.mainAction)
      }
    } else {
      message
    }
  }

  @ViewBuilder private var way: some View {
    if needsLatestApp {
      UpdateAppButton { title, isBusy, open in
        BusyButton(isBusy: isBusy, action: open) { Text(title) }
      }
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
