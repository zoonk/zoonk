import StoreKit
import SwiftUI

/// A screen added after this build came out, in the lesson's `StopMessage`. A lesson shows it in the
/// screen's place, where the learner goes on without it.
struct UnsupportedStepMessage: View {
  var line: Text?

  var body: some View {
    StopMessage(title: .cantShowYet, symbol: "arrow.down.app") {
      line
    }
  }
}

extension LocalizedStringResource {
  /// True whether or not the store already has a version that can, so it stays as `UpdateOffer`
  /// comes in under it.
  static var cantShowYet: LocalizedStringResource {
    LocalizedStringResource(
      "Your version of the app can’t show this yet", table: "DesignSystem",
      comment:
        "Title in place of a page, a lesson screen, a practice or a drawing that was added to Zoonk after the installed version of the app came out. A button that updates the app can follow it."
    )
  }
}

extension Text {
  static var cantShowYet: Text { Text(.cantShowYet) }
}

/// "Update" on every screen this build can't show, only once the App Store says it has a newer
/// version for this device. The store is asked as the screen appears and as the app returns to it.
/// The button's room is there from the start, so the answer moves nothing.
struct UpdateOffer: View {
  @Environment(\.storeUpdate) private var update
  @Environment(\.scenePhase) private var scenePhase

  private var isOffered: Bool { update?.isOffered == true }

  var body: some View {
    UpdateAppButton { title, isBusy, open in
      BusyButton(isBusy: isBusy, action: open) { Text(title) }
    }
    .opacity(isOffered ? 1 : 0)
    .disabled(!isOffered)
    .accessibilityHidden(!isOffered)
    .task { await update?.askStore() }
    .onChange(of: scenePhase) {
      if scenePhase == .active { Task { await update?.askStore() } }
    }
  }
}

/// Opens Zoonk's App Store page. `button` draws it in its bar's style with a label, whether it's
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
