import SwiftUI

/// The whole window of a version that no longer works with the API: updating is the only way on.
struct UpdateScreen: View {
  @Environment(\.horizontalSizeClass) private var sizeClass
  @ScaledMetric(relativeTo: .largeTitle) private var markSize = 96.0

  var body: some View {
    if sizeClass == .regular {
      // A wide window's bar would leave the button in a corner, far from the mark.
      VStack(spacing: 40) {
        mark
        button
          .controlSize(.large)
          .fixedSize()
      }
      .lonePage()
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color(.background))
    } else {
      mark
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(.background))
        .bottomBar { button }
    }
  }

  private var mark: some View {
    Image(.zoonkMark)
      .resizable()
      .scaledToFit()
      .frame(width: min(markSize, 160))
      .foregroundStyle(Color(.foreground))
      .accessibilityLabel(
        Text(
          "Update Zoonk", tableName: "Navigation",
          comment:
            "Button that opens the app's store page, alone under Zoonk's logo on a screen shown when the installed version no longer works. Also that screen's spoken title."
        )
      )
      .accessibilityRemoveTraits(.isImage)
      .accessibilityAddTraits(.isHeader)
  }

  private var button: some View {
    UpdateAppButton { _, isBusy, open in
      BusyButton(isBusy: isBusy, action: open) {
        Text("Update Zoonk", tableName: "Navigation")
      }
      .buttonStyle(.mainAction)
    }
  }
}

extension View {
  /// The update screen comes only as the app opens or returns, and never over something the learner
  /// has open. What's under it stays as it was, for when the API supports this version again.
  func updatesWhenNeeded(restoresTestOut: Bool, update: AppUpdate = .shared) -> some View {
    modifier(UpdatesWhenNeeded(restoresTestOut: restoresTestOut, update: update))
  }
}

private struct UpdatesWhenNeeded: ViewModifier {
  @Environment(\.scenePhase) private var scenePhase
  @Environment(AppRouter.self) private var router
  @State private var wasAway = true

  let restoresTestOut: Bool
  let update: AppUpdate

  func body(content: Content) -> some View {
    @Bindable var router = router

    content
      // The cover takes a moment to come up, and the page under it would flash by as the app opens.
      .opacity(router.showsUpdate ? 0 : 1)
      .accessibilityHidden(router.showsUpdate)
      .fullScreenCover(isPresented: $router.showsUpdate) {
        UpdateScreen()
          .zoonkStyles()
      }
      .transaction(value: router.showsUpdate) { $0.disablesAnimations = true }
      .onChange(of: restoresTestOut) { router.isRestoringTestOut = restoresTestOut }
      .onChange(of: scenePhase, initial: true) {
        if scenePhase == .background {
          wasAway = true
        } else if wasAway {
          wasAway = false
          router.isRestoringTestOut = restoresTestOut
          router.showsUpdate = update.isDue(opening: router)
        }
      }
      .onChange(of: update.isNeeded) {
        if !update.isNeeded { router.showsUpdate = false }
      }
  }
}
