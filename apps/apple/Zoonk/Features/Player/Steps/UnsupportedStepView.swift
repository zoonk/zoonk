import StoreKit
import SwiftUI

/// A screen this build can't play: what it needs, under the mark the App Store uses for an update,
/// in the lesson's `StopMessage`. A lesson shows it in the screen's place, where the learner can go
/// on without it.
struct UnsupportedStepMessage: View {
  var title = Text(
    "This screen needs the latest Zoonk", tableName: "Player",
    comment:
      "A lesson screen this version of the app can't show, because it was added after the installed version came out."
  )
  var line = Text(
    "Update the app to do it, or continue without it. It won't count against you.",
    tableName: "Player",
    comment:
      "Under the title of a lesson screen the installed app can't show. \"Continue\" is the button that goes on to the next screen."
  )

  var body: some View {
    StopMessage(title: title, symbol: "arrow.down.app") {
      line
    }
  }
}

/// Opens Zoonk's App Store page. `button` draws it in its bar's style with its label, whether it's
/// still finding the page after a tap, and the action. The page is found while the button shows, so
/// a tap that comes first waits for it, and the store never opens after the learner has moved on.
struct UpdateAppButton<Content: View>: View {
  @Environment(\.openURL) private var openURL
  @State private var page: URL?
  @State private var isWaiting = false

  @ViewBuilder let button:
    (_ title: LocalizedStringResource, _ isBusy: Bool, _ open: @escaping () -> Void) -> Content

  var body: some View {
    button(
      LocalizedStringResource(
        "Update", table: "Player",
        comment: "Button that opens the app's store page to install the latest version."),
      isWaiting, open
    )
    .task {
      let found = await AppStorePage.url()
      guard !Task.isCancelled else { return }
      page = found

      if isWaiting {
        isWaiting = false
        openURL(found)
      }
    }
  }

  private func open() {
    if let page {
      openURL(page)
    } else {
      isWaiting = true
    }
  }
}

/// A build that isn't from the App Store (a development or TestFlight one) has no page, so the App
/// Store opens on its front page.
enum AppStorePage {
  static func url() async -> URL {
    if case .verified(let app)? = try? await AppTransaction.shared, let id = app.appID {
      return URL(string: "https://apps.apple.com/app/id\(id)")!
    }

    return URL(string: "https://apps.apple.com")!
  }
}
