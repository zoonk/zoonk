import StoreKit
import SwiftUI

/// A screen this build can't play: what it needs, under the mark the App Store uses for an update.
/// A lesson shows it in the screen's place, where the learner can go on without it.
struct UnsupportedStepMessage<Title: View, Line: View>: View {
  @ViewBuilder let title: Title
  @ViewBuilder let line: Line

  var body: some View {
    StateMessage {
      Label {
        title
      } icon: {
        Image(systemName: "arrow.down.app")
      }
    } description: {
      line
    }
  }
}

extension UnsupportedStepMessage where Title == Text, Line == Text {
  /// A lesson's screen.
  init() {
    title = Text(
      "This screen needs the latest Zoonk", tableName: "Player",
      comment:
        "A lesson screen this version of the app can't show, because it was added after the installed version came out."
    )
    line = Text(
      "Update the app to do it, or continue without it. It won't count against you.",
      tableName: "Player",
      comment:
        "Under the title of a lesson screen the installed app can't show. \"Continue\" is the button that goes on to the next screen."
    )
  }
}

/// Opens Zoonk's App Store page. `button` draws it in its bar's style with its label, whether it's
/// finding the page, and the action.
struct UpdateAppButton<Content: View>: View {
  @Environment(\.openURL) private var openURL
  @State private var isOpening = false

  @ViewBuilder let button:
    (_ title: LocalizedStringResource, _ isBusy: Bool, _ open: @escaping () -> Void) -> Content

  var body: some View {
    button(
      LocalizedStringResource(
        "Update", table: "Player",
        comment: "Button that opens the app's store page to install the latest version."),
      isOpening, open)
  }

  private func open() {
    isOpening = true

    Task {
      let page = await AppStorePage.url()
      isOpening = false
      openURL(page)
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
