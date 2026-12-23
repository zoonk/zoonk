import SwiftUI

/// The whole window of a version that no longer works with the API: updating is the only way on. The
/// learner's buddy stands on the button, on the public site's blue field.
struct UpdateScreen: View {
  let buddy: BuddyLook

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    let title = UpdatePosterTitle(
      String(
        localized: "Update Zoonk, <em>keep learning.</em>", table: "Navigation",
        comment:
          "Headline of the full screen shown when the installed version no longer works, over a button that says Update. It tells the learner to update the app so they can go on studying. The part in <em> takes a second color and a line of its own."
      ))

    UpdateAppButton { update, isBusy, open in
      GeometryReader { proxy in
        let layout = layout(proxy, title: title, button: String(localized: update))

        ZStack(alignment: .topLeading) {
          headline(title, layout)

          BuddyFigure(
            look: buddy, height: layout.buddy.height * 120 / ink.height, expression: .happy,
            reaction: ActReaction(act: .glance, delay: 0.6)
          )
          .position(x: layout.buddy.midX, y: layout.buddy.midY)

          BusyButton(isBusy: isBusy, action: open) { Text(update) }
            .buttonStyle(UpdatePosterButtonStyle(textSize: layout.buttonTextSize))
            .frame(width: layout.button.width, height: layout.button.height)
            .position(x: layout.button.midX, y: layout.button.midY)
        }
      }
    }
    .background { UpdatePosterField().ignoresSafeArea() }
  }

  private var ink: CGRect { BuddyArt(look: buddy, crop: .ink).viewBox }

  private func headline(_ title: UpdatePosterTitle, _ layout: UpdatePosterLayout) -> some View {
    let lines = title.lines(within: layout.title.width / layout.titleSize, width: titleWidth)

    return VStack(alignment: layout.centersTitle ? .center : .leading, spacing: 0) {
      ForEach(lines.indices, id: \.self) { index in
        Text(lines[index].text)
          .foregroundStyle(Color(lines[index].isAccent ? .posterAccent : .posterText))
          .typeStyle(.poster(layout.titleSize))
          .fixedSize()
      }
    }
    // The layout already sized it for the learner's text size.
    .dynamicTypeSize(.large)
    .frame(
      width: layout.title.width, height: layout.title.height,
      alignment: layout.centersTitle ? .top : .topLeading
    )
    // One heading, however many lines it takes.
    .accessibilityRepresentation { Text(title.spoken).accessibilityAddTraits(.isHeader) }
    .position(x: layout.title.midX, y: layout.title.midY)
  }

  private func layout(_ proxy: GeometryProxy, title: UpdatePosterTitle, button: String)
    -> UpdatePosterLayout
  {
    UpdatePosterLayout(
      size: proxy.size, insets: proxy.safeAreaInsets, hinge: PaneSpace(proxy).hinge, title: title,
      textScale: scale(.heroTitle), buttonTextScale: scale(.button),
      buddy: ink.size, titleWidth: titleWidth,
      buttonWidth: TypeStyle.posterButton(100).width(
        of: button, dynamicTypeSize: .large, legibility: legibilityWeight) / 100)
  }

  private func scale(_ role: TypeStyle) -> Double {
    role.pointSize(dynamicTypeSize) / role.size
  }

  private func titleWidth(_ text: String) -> Double {
    TypeStyle.poster(100).width(of: text, dynamicTypeSize: .large, legibility: legibilityWeight)
      / 100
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
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @State private var wasAway = true
  @State private var buddy: BuddyLook?

  let restoresTestOut: Bool
  let update: AppUpdate

  func body(content: Content) -> some View {
    @Bindable var router = router

    content
      // The cover takes a moment to come up, and the page under it would flash by as the app opens.
      .opacity(router.showsUpdate ? 0 : 1)
      .accessibilityHidden(router.showsUpdate)
      .fullScreenCover(isPresented: $router.showsUpdate) {
        UpdateScreen(buddy: buddy ?? BuddyLook())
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
          rememberBuddy()
          router.showsUpdate = update.isDue(opening: router)
        }
      }
      // A lesson open in any window holds the screen back from all of them.
      .onChange(of: router.hasOpenWork, initial: true) {
        if router.hasOpenWork { update.workOpened() }
      }
      .onChange(of: update.isNeeded) {
        if !update.isNeeded { router.showsUpdate = false }
      }
  }

  /// The learner's buddy as the app last saved it. Offline, a session that can't be checked names no
  /// learner, so the buddy of the last opening stays.
  private func rememberBuddy() {
    guard buddy == nil || session.state != .unavailable else { return }
    var look = learner.buddyTabLook
    // The Energy it was saved with is from another day.
    look.energy = nil
    buddy = look
  }
}
