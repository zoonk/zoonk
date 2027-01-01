import SwiftUI

struct AppTabView: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.horizontalSizeClass) private var horizontalSizeClass
  @Environment(\.verticalSizeClass) private var verticalSizeClass
  @Environment(\.isToolbarVertical) private var isToolbarVertical
  @State private var tabBarPlacement: TabBarPlacement?
  @State private var guestID: String?
  /// The last one read, kept while signing in leaves the summary unread.
  @State private var activeGoal: ActiveGoal?
  @State private var windowWidth: CGFloat = 0
  @State private var windowControlsWidth: CGFloat = 0

  var body: some View {
    frame
      .landsActsOnInput()
      .playsMissionMoments()
      .asksForRating()
      .environment(\.isCoveredByTask, !router.tasks.isEmpty)
      .environment(\.topTabsWidth, topTabsWidth(listsGroups: topBarListsGroups))
      .environment(\.windowControlsWidth, windowControlsWidth)
      .onGeometryChange(for: CGFloat.self, of: \.size.width) { windowWidth = $0 }
      .onGeometryChange(for: CGFloat.self, of: \.containerCornerInsets.topLeading.width) {
        windowControlsWidth = $0
      }
      .presentsCover(item: router.task(at: 0)) { route in
        PresentedTask(route: route, depth: 0)
      }
      .presentsSheet(item: router.sheet(presentedBy: 0)) { sheet in
        AppSheetView(sheet: sheet)
          .environment(\.sidebarHasFeedback, tabBarPlacement == .sidebar)
      }
      .onChange(of: session.account?.user.id) { previous, current in
        router.accountChanged(
          from: previous, to: current, guestID: guestID, isSigningIn: session.isWorking)
        learner.rememberBuddyTab()
      }
      .onChange(of: learner.summary.value, initial: true) { _, summary in
        if let summary {
          follow(ActiveGoal(id: summary.activeGoalID))
        }
        if let identity = summary?.identity {
          guestID = identity.isAnonymous ? identity.userID : nil
        }
        learner.rememberBuddyTab()
      }
      .onChange(of: showsSidebarPlaces) {
        if !showsSidebarPlaces {
          // Let TabView finish writing back Learn's old path before moving the place onto it.
          Task { @MainActor in
            if !showsSidebarPlaces {
              router.leaveStudyTab(keepingPlace: true)
            }
          }
        }
      }
      .onChange(of: practiceTabs) {
        if AppTab.practicePlaces.contains(router.selectedTab),
          !practiceTabs.contains(router.selectedTab)
        {
          router.leaveStudyTab(keepingPlace: false)
        }
      }
      .onChange(of: showsSidebarPlaces ? Set(practiceTabs + AppTab.stats) : [], initial: true) {
        router.sidebarTabs = $1
      }
      .onChange(of: router.selectedTab) { _, tab in
        if isVisitor, tab != .learn {
          router.selectedTab = .learn

          if tab == .search {
            router.open(.search)
          }
        }
      }
  }

  private func follow(_ goal: ActiveGoal) {
    if let activeGoal, activeGoal != goal {
      router.activeGoalChanged()
    }

    activeGoal = goal
  }

  /// As on main, someone without a session gets no tabs: each would only ask them to log in. Their
  /// frame is Learn, whose bar has search, the catalog, the prices and the way in.
  @ViewBuilder private var frame: some View {
    if isVisitor {
      TabRoot(tab: .learn, tabBarPlacement: $tabBarPlacement)
    } else {
      tabs
    }
  }

  private var isVisitor: Bool {
    if case .signedOut = session.state {
      return true
    }

    return false
  }

  private var tabs: some View {
    TabView(selection: Binding(get: { router.selectedTab }, set: router.select)) {
      Tab(value: AppTab.learn) {
        TabRoot(tab: .learn, tabBarPlacement: $tabBarPlacement)
      } label: {
        TabLabel(tab: .learn)
      }

      if showsSidebarPlaces {
        TabSection {
          ForEach(practiceTabs, id: \.self) { tab in
            Tab(value: tab) {
              TabRoot(tab: tab, tabBarPlacement: $tabBarPlacement)
            } label: {
              TabLabel(tab: tab)
            }
          }
        } header: {
          Text(AppTab.practice.title)
        }
        .defaultVisibility(topBarListsGroups ? .automatic : .hidden, for: .tabBar)
      } else {
        Tab(value: AppTab.practice) {
          TabRoot(tab: .practice, tabBarPlacement: $tabBarPlacement)
        } label: {
          TabLabel(tab: .practice)
        }
      }

      Tab(value: AppTab.buddy) {
        TabRoot(tab: .buddy, tabBarPlacement: $tabBarPlacement)
      } label: {
        Label {
          Text(verbatim: learner.buddyTabName)
        } icon: {
          BuddyTabIcon()
            .frame(width: 20)
        }
      }

      Tab(value: AppTab.search, role: .search) {
        TabRoot(tab: .search, tabBarPlacement: $tabBarPlacement)
      }

      if showsSidebarPlaces {
        TabSection {
          ForEach(AppTab.stats, id: \.self) { tab in
            Tab(value: tab) {
              TabRoot(tab: tab, tabBarPlacement: $tabBarPlacement)
            } label: {
              TabLabel(tab: tab)
            }
            .defaultVisibility(tab == .statistics ? .hidden : .automatic, for: .sidebar)
          }
        } header: {
          Text(AppTab.statistics.title)
        }
        .defaultVisibility(topBarListsGroups ? .automatic : .hidden, for: .tabBar)
      }
    }
    // No `defaultTabBarPlacement(.sidebar)`: on the open iPhone Duo a sidebar would take the room
    // its two panes need.
    .tabViewStyle(.sidebarAdaptable)
    .tabViewSidebarBottomBar {
      Button {
        router.present(.feedback(screen: "sidebar"))
      } label: {
        Label {
          Text(
            "Send feedback", tableName: "Navigation",
            comment: "Sidebar button that opens the form to write to Zoonk")
        } icon: {
          Image(systemName: "bubble.left")
        }
        .font(.body)
        .labelReservedIconWidth(20)
        .labelIconToTitleSpacing(15)
        // The sidebar's rows center their icons 50pt in and start their titles 75pt in (iOS 27.2),
        // where its bottom bar starts at its edge.
        .padding(.leading, 40)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
  }

  /// How wide the tabs are where they sit in the top bar: the system centers them there but says
  /// neither their width nor the room it leaves beside them. As iOS 27.2 lays them out, their
  /// titles and the sidebar and search icons at the ends follow the text size from large to extra
  /// extra large, and the rest is padding.
  private func topTabsWidth(listsGroups: Bool) -> CGFloat {
    let size = UIContentSizeCategory(min(max(dynamicTypeSize, .large), .xxLarge))
    let body = UIFont.preferredFont(
      forTextStyle: .body, compatibleWith: UITraitCollection(preferredContentSizeCategory: size))
    let font = UIFont.systemFont(ofSize: body.pointSize, weight: .medium)
    var titles = [String(localized: AppTab.learn.title), learner.buddyTabName]

    if listsGroups {
      titles.append(String(localized: AppTab.practice.title))
    }

    if listsGroups, showsSidebarPlaces {
      titles.append(String(localized: AppTab.statistics.title))
    }

    let icons = body.pointSize * 2.5
    return titles.reduce(70 + icons) { width, title in
      width + (title as NSString).size(withAttributes: [.font: font]).width.rounded(.up) + 32
    }
  }

  /// Whether the top bar has Practice and Statistics beside Learn. In a small window on iOS 26, whose
  /// controls take the bar's start, they would push the goal and the account into the overflow menu,
  /// so there only the sidebar lists them. iOS 27 pins the account and always lists both.
  private var topBarListsGroups: Bool {
    if #available(iOS 27, *) {
      return true
    }

    let side = (windowWidth - topTabsWidth(listsGroups: true)) / 2
    return windowControlsWidth == 0 || side - windowControlsWidth >= 114
  }

  /// The Practice and Statistics places are a learner's own pages, so someone logged out gets none,
  /// as on main.
  private var showsSidebarPlaces: Bool {
    !isVisitor && (tabBarPlacement?.listsStudyPlaces ?? startsWithSidebarPlaces)
  }

  /// What the window's size says until the tabs report their place, so the iPad's top bar has all
  /// its tabs from the first frame.
  private var startsWithSidebarPlaces: Bool {
    horizontalSizeClass == .regular && verticalSizeClass == .regular && !isToolbarVertical
  }

  private var practiceTabs: [AppTab] {
    AppTab.listedPractice(for: learner.summary.value?.places, showing: router.selectedTab)
  }
}

/// No `id` is a learner without an active goal, unlike one whose goals aren't read yet.
private struct ActiveGoal: Equatable {
  let id: String?
}

private struct TabLabel: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.colorScheme) private var colorScheme
  @Environment(\.displayScale) private var displayScale

  let tab: AppTab

  var body: some View {
    Label {
      Text(tab.title)
    } icon: {
      if let image = learnerImage {
        Image(uiImage: image)
      } else {
        Image(systemName: tab.systemImage)
      }
    }
  }

  /// The learner's belt and battery once the summary says them; a placeholder until then, as main
  /// draws them.
  private var learnerImage: UIImage? {
    guard tab == .stats(.level) || tab == .stats(.energy) else { return nil }

    guard let summary = learner.summary.value else {
      return rendered(
        Image(systemName: tab.systemImage).redacted(reason: .placeholder).frame(width: 22))
    }

    if tab == .stats(.energy) {
      return rendered(iconColumn(EnergyBattery(share: (summary.buddy.energy ?? 0) / 100)))
    }

    return summary.level.flatMap { rendered(iconColumn(Belt(belt: $0.belt))) }
  }

  /// As wide as the sidebar makes a system icon, so every row's words start on one edge.
  private func iconColumn(_ mark: some View) -> some View {
    mark.frame(width: 22).frame(width: 28)
  }

  private func rendered(_ content: some View) -> UIImage? {
    let renderer = ImageRenderer(content: content.environment(\.colorScheme, colorScheme))
    renderer.scale = displayScale
    return renderer.uiImage?.withRenderingMode(.alwaysOriginal)
  }
}

/// Main's buddy tab: the buddy's face in home's missions ring. A tab item takes only an image, so
/// the face is drawn into one, in the tab bar's color scheme.
private struct BuddyTabIcon: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(LearnStore.self) private var home
  @Environment(\.colorScheme) private var colorScheme
  @Environment(\.displayScale) private var displayScale

  var body: some View {
    if let image = rendered {
      Image(uiImage: image)
    } else {
      Image(systemName: AppTab.buddy.systemImage)
    }
  }

  private var rendered: UIImage? {
    let missions =
      home.view?.missions ?? []

    let renderer = ImageRenderer(
      content: MissionsRing(done: missions.count(where: \.isDone), total: missions.count) {
        BuddyCharacter(
          look: learner.buddyTabLook, expression: .happy, crop: .face
        )
        .frame(width: 22, height: 22)
      }
      .environment(\.colorScheme, colorScheme))
    renderer.scale = displayScale

    return renderer.uiImage?.withRenderingMode(.alwaysOriginal)
  }
}

private struct TabRoot: View {
  @Environment(\.tabBarPlacement) private var placement
  @Environment(AppRouter.self) private var router

  let tab: AppTab
  /// Only a tab's content can read where the tabs show.
  @Binding var tabBarPlacement: TabBarPlacement?

  var body: some View {
    NavigationStack(path: router.path(for: tab)) {
      tab.root
        .modifier(ShellToolbar(isShown: tab != .search))
        .failureScreen(tab.failureScreen)
        .navigationDestination(for: AppRoute.self) { route in
          route.destination
        }
    }
    .onChange(of: placement, initial: true) { _, placement in
      // Once the tabs are in place: drawing them again while they're added, as at sign-in, leaves
      // the iPad's top bar on a second row under them (iOS 27.3).
      Task { @MainActor in
        tabBarPlacement = placement
      }
    }
  }
}

struct AppSheetView: View {
  @Environment(AppRouter.self) private var router

  let sheet: AppSheet

  var body: some View {
    Group {
      switch sheet {
      case .account(let page):
        AccountSheet(page: page)
      case .chooseFocus(let goalId):
        PlanFocusArrival(goalId: goalId)
      case .feedback(let screen):
        FeedbackSheet(api: FeedbackAPI.live(), context: FeedbackContext(screen: screen))
      case .examDateNote(let label, let text):
        DetailsSheet(title: Text(label)) {
          Text(text)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
        }
        .closesOnNavigation()
      case .keyboardShortcuts:
        KeyboardShortcutsSheet()
      case .makeRoom(let waitingGoal):
        WaitingGoalRoomSheet(waitingGoal: waitingGoal)
      case .makeRoomForPlan(let name):
        SharedPlanRoomSheet(displayName: name)
      case .mindMapMaker:
        MindMapMakerSheet()
      case .readyLessons(let tried):
        ReadyLessonsSheet(tried: tried)
      case .search:
        NavigationStack {
          SearchScreen(isFieldActive: true)
            .sheetClose { router.sheet = nil }
        }
        .closesOnNavigation()
      case .signIn:
        AccountSheet(signsIn: true)
      case .signInAfterLesson:
        AccountSheet(signsIn: true) {
          router.sheet = nil
          router.showRoot(of: .learn)
        }
      case .subscription:
        SubscriptionScreen()
      case .tutor(let scope, let quote):
        TutorPanel(
          scope: scope,
          quote: quote.map {
            LessonTutorQuote(subject: $0, answer: scope.isAboutCheckedAnswer ? .checked : nil)
          })
      }
    }
    .failureScreen(sheet.failureScreen)
    .zoonkSheet()
  }
}

extension EnvironmentValues {
  /// How wide the tabs are in the top bar, where `tabBarPlacement` puts them there.
  @Entry var topTabsWidth: CGFloat = 0
  /// How much of the top bar's start an iPad window's own controls take; 0 in full screen.
  @Entry var windowControlsWidth: CGFloat = 0
}
