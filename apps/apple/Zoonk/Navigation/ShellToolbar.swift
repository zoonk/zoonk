import SwiftUI

struct ShellToolbar: ViewModifier {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.horizontalSizeClass) private var horizontalSizeClass
  @Environment(\.isToolbarVertical) private var isToolbarVertical
  @Environment(\.tabBarPlacement) private var tabBarPlacement
  @Environment(\.topTabsWidth) private var topTabsWidth
  @Environment(\.windowControlsWidth) private var windowControlsWidth
  @State private var barWidth: CGFloat?
  @State private var hasScreenOptions = false
  @State private var goalRequest = VisitRequest<GoalSwitcher.Outcome>()
  /// What the bar keeps beside the goal's name: its margins (20 each), the menu's padding and
  /// chevron (34), the gap the bar leaves before its next item (12), the level, the spacer (20) and
  /// the account (52). Less, and the bar sends the level and the account to its overflow menu. The
  /// level is "Level 12" (95) in words and "12" (58) as a number, each beside its 22-point belt.
  private var besideName: CGFloat { scaled(256) }
  private var besideNameByNumber: CGFloat { scaled(219) }
  private let besideNameByTabs: CGFloat = 70
  private var barEndWithLevelInWords: CGFloat { scaled(196) }
  private var barEndWithLevelByNumber: CGFloat { scaled(159) }
  private var barEndWithOptions: CGFloat { scaled(252) }
  private var shortestName: CGFloat { scaled(96) }

  let isShown: Bool

  func body(content: Content) -> some View {
    if !isShown {
      content
    } else if #available(iOS 27, *) {
      measured(content).toolbar {
        items(
          goal: goal.visibilityPriority(.high),
          account: account(at: .topBarPinnedTrailing),
          level: level.visibilityPriority(.low),
          visitorPlaces: visitorPlaces.visibilityPriority(.low),
          logIn: logIn.visibilityPriority(.high))
      }
    } else {
      measured(content).toolbar {
        items(
          goal: goal, account: account(at: .topBarTrailing), level: level,
          visitorPlaces: visitorPlaces, logIn: logIn)
      }
    }
  }

  /// With the text size, up to where the bar stops growing its items.
  private func scaled(_ points: CGFloat) -> CGFloat {
    let size = UIContentSizeCategory(min(dynamicTypeSize, .xxLarge))
    return UIFontMetrics(forTextStyle: .body).scaledValue(
      for: points, compatibleWith: UITraitCollection(preferredContentSizeCategory: size))
  }

  private func measured(_ content: Content) -> some View {
    content
      .toolbar(removing: learner.summary.value == nil ? nil : .title)
      .onGeometryChange(for: CGFloat.self, of: \.size.width) { barWidth = $0 }
      .onPreferenceChange(ScreenOptionsKey.self) { hasScreenOptions = $0 }
      .onVisitEnd { goalRequest.leave() }
  }

  /// The name keeps a readable minimum; lower-priority items overflow when they no longer fit.
  /// Where the tabs sit in the bar, centered, the name has the side they leave.
  private var nameWidth: CGFloat {
    guard let barWidth else {
      return shortestName
    }

    if tabBarPlacement == .topBar {
      return max(1, (barWidth - topTabsWidth) / 2 - besideNameByTabs - windowControlsWidth)
    }

    return max(shortestName, barWidth - (isLevelInWords ? besideName : besideNameByNumber))
  }

  /// The level keeps its word where accessibility sizes or the page's own options can push it
  /// into the overflow menu, which lists it by its text, including beside the iPad tabs.
  private var isLevelInWords: Bool {
    if hasScreenOptions || isStacked { return true }

    if tabBarPlacement == .topBar {
      guard let barWidth else { return false }
      return (barWidth - topTabsWidth) / 2 >= barEndWithLevelInWords
    }

    guard horizontalSizeClass == .compact else {
      return true
    }

    return (barWidth ?? .infinity) - besideNameByNumber < shortestName
  }

  /// iOS 26 can't pin the account, so a bar short of room would hide it in the overflow menu before
  /// the level. Beside the iPad's tabs the level goes instead: it only opens Statistics, a tab there.
  private var levelFitsBesideAccount: Bool {
    if #available(iOS 27, *) {
      return true
    }

    guard tabBarPlacement == .topBar, let barWidth else {
      return true
    }

    let barEnd =
      hasScreenOptions
      ? barEndWithOptions : isLevelInWords ? barEndWithLevelInWords : barEndWithLevelByNumber

    return (barWidth - topTabsWidth) / 2 >= barEnd
  }

  /// iPhone Duo's folded vertical bar can't fit the tab's title and the goal's name, and the system
  /// would drop the title; the menu still names every goal.
  private var isSwitcherCompact: Bool {
    (isToolbarVertical && horizontalSizeClass == .compact)
      || (tabBarPlacement == .topBar && nameWidth < 44)
  }

  @ToolbarContentBuilder
  private func items(
    goal: some ToolbarContent, account: some ToolbarContent, level: some ToolbarContent,
    visitorPlaces: some ToolbarContent, logIn: some ToolbarContent
  ) -> some ToolbarContent {
    switch session.state {
    case .restoring where session.authenticatedSession == nil:
      ToolbarItem(placement: .topBarTrailing) {
        EmptyView()
      }
    // Main's bar for someone without a session, who has no tabs: search, the catalog, the prices
    // and the way in, which a bar short of room keeps.
    case .signedOut:
      ToolbarItem(placement: .topBarLeading) {
        Button {
          router.open(.search)
        } label: {
          Label {
            Text(AppTab.search.title)
          } icon: {
            Image(systemName: AppTab.search.systemImage)
          }
        }
      }

      visitorPlaces
      logIn
    case .restoring, .signedIn, .unavailable:
      if showsGoalSwitcher {
        goal
      }

      if learner.summary.value?.level != nil, levelFitsBesideAccount {
        level
        ToolbarSpacer(.fixed, placement: .topBarTrailing)
      }

      account
    }
  }

  /// As on main, a phone's bar has no plain "New goal" on Learn, whose goal box starts a goal; the
  /// iPad's bar and sidebar keep it.
  private var showsGoalSwitcher: Bool {
    guard router.selectedTab == .learn, tabBarPlacement != .topBar, tabBarPlacement != .sidebar,
      let summary = learner.summary.value
    else {
      return true
    }

    return !GoalSwitcher.startsPlainly(
      followed: summary.followedGoals.count, waiting: summary.waitingGoals.count,
      explanations: summary.openExplanations.count)
  }

  private var visitorPlaces: some ToolbarContent {
    ToolbarItemGroup(placement: .topBarTrailing) {
      Button {
        router.open(.catalog)
      } label: {
        Text(
          "Courses", tableName: "Navigation",
          comment:
            "For someone not logged in, beside “Pricing” and “Log in”: opens the list of every course"
        )
      }

      Button {
        router.present(.subscription)
      } label: {
        Text(
          "Pricing", tableName: "Navigation",
          comment:
            "For someone not logged in, beside “Courses” and “Log in”: opens the plans and their prices"
        )
      }
    }
  }

  private var logIn: some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      LogInButton()
    }
  }

  private var goal: some ToolbarContent {
    ToolbarItem(placement: .topBarLeading) {
      if let summary = learner.summary.value {
        GoalSwitcher(
          request: goalRequest, summary: summary, isCompact: isSwitcherCompact,
          maxTitleWidth: nameWidth)
      } else if case .failed = learner.summary.state {
        GoalSwitcherRetry(isCompact: isSwitcherCompact)
      }
    }
  }

  private var level: some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      if let level = learner.summary.value?.level {
        LevelButton(level: level, inWords: isLevelInWords)
      }
    }
  }

  private func account(at placement: ToolbarItemPlacement) -> some ToolbarContent {
    ToolbarItem(placement: placement) {
      AccountToolbarButton {
        router.present(.account())
      }
    }
  }
}

extension View {
  /// "Log in" in the bar for a visitor and for a guest, whose plan comes along when they do.
  func offersLogIn() -> some View {
    modifier(OffersLogIn())
  }
}

private struct OffersLogIn: ViewModifier {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session

  private var lacksAccount: Bool {
    session.state.isSignedOut || learner.summary.value?.identity.isAnonymous == true
  }

  func body(content: Content) -> some View {
    content.toolbar {
      if lacksAccount {
        ToolbarItem(placement: .topBarTrailing) {
          LogInButton()
        }
      }
    }
  }
}

struct LogInButton: View {
  @Environment(AppRouter.self) private var router

  var body: some View {
    Button {
      router.present(.signIn)
    } label: {
      Text("Log in", tableName: "Navigation", comment: "Opens sign-in")
    }
  }
}

private struct LevelButton: View {
  @Environment(AppRouter.self) private var router

  let level: LearnerLevel
  let inWords: Bool

  var body: some View {
    let belt = level.belt

    Button {
      router.open(.statistics())
    } label: {
      LevelLabel(belt: belt, level: level.level, inWords: inWords)
        // Set again here, the type follows the text size the bar limits its items to, not the
        // window's, which would draw the level over the iPad's tabs.
        .typeStyle(.body)
    }
    .accessibilityLabel(
      Text(
        "\(String(localized: belt.localizedTitle)), Level \(level.level.formatted(.number.locale(.appLanguage)))",
        tableName: "Progress",
        comment:
          "Accessible label of the chip that opens Statistics. The first placeholder is the translated belt name; the second is the learner’s level number. Each locale controls their order and punctuation."
      )
    )
    .accessibilityHint(Text(AppTab.statistics.title))
  }
}

private struct GoalSwitcherRetry: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let isCompact: Bool

  var body: some View {
    Button {
      Task { await learner.summary.refresh() }
    } label: {
      HStack(spacing: 4) {
        Image(systemName: "arrow.clockwise")

        if !isCompact {
          Text("Try again", tableName: "Navigation", comment: "Reads the learner's goals again")
            .lineLimit(1)
        }
      }
      .typeWeight(.semibold)
    }
    .accessibilityLabel(
      Text(
        "Your goals didn’t load. Try again", tableName: "Navigation",
        comment: "Spoken label of the toolbar button shown when the learner's goals didn't load"
      ))
  }
}

private struct LevelLabel: View {
  let belt: ProgressBelt
  let level: Int
  let inWords: Bool

  var body: some View {
    HStack(spacing: 6) {
      Belt(belt: belt)
        .frame(width: 22)

      if inWords {
        Text(
          "Level \(level)", tableName: "Navigation",
          comment: "Beside the belt's dot in a wide top bar: the learner's level")
      } else {
        Text(verbatim: level.formatted(.number.locale(.appLanguage)))
      }
    }
  }
}

/// Acting on one goal (pause, archive) lives on the Plan.
struct GoalSwitcher: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(SettingsStore.self) private var settings
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.displayScale) private var displayScale
  @Environment(\.colorScheme) private var colorScheme
  @Environment(\.imageLoader) private var images
  @ScaledMetric(relativeTo: .subheadline) private var markWidth: CGFloat = 18
  @State private var pendingGoalId: String?
  /// The logos read so far, which the marks draw again with: a mark drawn into an image can't wait.
  @State private var logosRead = 0
  /// Switching to a goal or starting one, held by the screen above the bar's items, which a resize
  /// draws again.
  let request: VisitRequest<Outcome>
  let summary: LearnerSummary
  let isCompact: Bool
  let maxTitleWidth: CGFloat
  var activeOnly = false

  private var nameWidth: CGFloat {
    guard shownGoal != nil else { return maxTitleWidth }
    return max(44, maxTitleWidth - markWidth - 4)
  }

  /// The plain "New goal" row, with nothing in a menu to switch to: one quick explanation
  /// doesn't need a menu, two or more are listed in it.
  static func startsPlainly(followed: Int, waiting: Int, explanations: Int) -> Bool {
    followed == 0 && waiting == 0 && explanations <= 1
  }

  /// The menu's "Your goals" section: the goals followed and the ones waiting to start.
  static func listsGoals(followed: Int, waiting: Int) -> Bool {
    followed > 0 || waiting > 0
  }

  /// A failure is said in an alert, since the menu the learner chose from has closed.
  enum Outcome: Equatable {
    case started(OnboardingStore.CreatedGoals)
    case startFailed
    case switchFailed
  }

  private var showsFailure: Binding<Bool> {
    Binding(
      get: { request.outcome == .startFailed || request.outcome == .switchFailed },
      set: { if !$0 { request.outcome = nil } })
  }

  var body: some View {
    menu
      .menuSwitches()
      .task(id: logos) {
        for logo in logos where await images?.image(for: logo, token: nil) != nil {
          logosRead += 1
        }
      }
      .loads(
        !isGuest && summary.waitingGoals.contains(where: \.locked) ? [settings.allowance] : [],
        refreshable: false
      )
      .alert(failureTitle, isPresented: showsFailure) {}
      .reportsShownFailure(.change, when: showsFailure.wrappedValue)
  }

  @ViewBuilder
  private var menu: some View {
    let followed = summary.followedGoals
    let explanations = summary.openExplanations

    if activeOnly {
      Menu {
        ForEach(followed.filter { $0.status == .active }, id: \.id) { goal in
          Toggle(isOn: isShown(goal)) {
            Text(goal.displayName)
          }
        }
      } label: {
        Text("Your goals", tableName: "Navigation")
      }
      .buttonStyle(.mainAction)
    } else if GoalSwitcher.startsPlainly(
      followed: followed.count, waiting: summary.waitingGoals.count,
      explanations: explanations.count)
    {
      Button {
        router.open(.startGoal())
      } label: {
        // A toolbar draws a Label as its icon alone; main's link says "New goal" beside it.
        HStack(spacing: 4) {
          Image(systemName: "plus")

          if !isCompact {
            startGoalTitle
              .lineLimit(1)
              .frame(maxWidth: maxTitleWidth)
          }
        }
        .typeWeight(.semibold)
      }
      .accessibilityLabel(startGoalTitle)
    } else {
      Menu {
        if GoalSwitcher.listsGoals(followed: followed.count, waiting: summary.waitingGoals.count) {
          Section {
            ForEach(followed, id: \.id) { goal in
              Toggle(isOn: isShown(goal)) {
                Text(goal.displayName)
                goalMark(goal)

                if let line = goalLine(goal) {
                  Text(verbatim: line)
                }
              }
              .accessibilityLabel(Text(verbatim: goal.spokenName))
            }

            ForEach(summary.waitingGoals) { goal in
              Button {
                start(goal)
              } label: {
                Text(goal.displayName)
                goalMark(goal.displayName, flag: goal.languageFlag)

                if goal.locked && isGuest {
                  Text(
                    "Starts with a free account", tableName: "Navigation",
                    comment:
                      "Status under a goal in the goal switcher that a guest typed with their goals but can't start yet, read like \"Starts with Plus\" under an account's waiting goal: a short status, not a button or a command. Without an account a learner follows one goal at a time; a free account (signed up, on the free plan, not the paid plan) follows more goals at once. This counts goals followed at the same time, not new goals started per day or month. The goal comes with them when they create the account. Tapping the row opens sign-up"
                  )
                } else if goal.locked,
                  settings.allowance.value?.activeGoals.needsSeveralPauses == true
                {
                  makeRoomTitle
                } else if goal.locked {
                  Text(
                    "Pause a goal to start it", tableName: "Navigation",
                    comment:
                      "Under a goal in the goal switcher that waits for room: another goal must be paused first"
                  )
                } else {
                  Text(
                    "Ready to start", tableName: "Navigation",
                    comment:
                      "Under a goal in the goal switcher that the learner typed and can start now")
                }
              }
              .disabled(request.isRunning)
            }
          } header: {
            Text(
              "Your goals", tableName: "Navigation",
              comment: "Heading over the learner's goals in the goal switcher")
          }
        }

        if !explanations.isEmpty {
          Section {
            ForEach(explanations, id: \.id) { goal in
              Button {
                router.open(.explain(goalId: goal.id))
              } label: {
                Label(goal.displayName, systemImage: "lightbulb")
              }
            }
          } header: {
            Text(
              "Quick explanations", tableName: "Navigation",
              comment: "Heading over the quick explanations the learner hasn't finished")
          }
        }

        Section {
          Button {
            router.open(.startGoal())
          } label: {
            Label {
              Text(
                "New goal", tableName: "Navigation",
                comment: "Goal switcher option that starts another goal")
            } icon: {
              Image(systemName: "plus")
            }
          }

          Button {
            router.open(.catalog)
          } label: {
            Label {
              Text(
                "Explore courses", tableName: "Navigation",
                comment: "Goal switcher option that opens the course catalog")
            } icon: {
              Image(systemName: "square.grid.2x2")
            }
          }
        }
      } label: {
        // A crowded bar lists this button in its "•••" menu by the label's first text and image, so
        // the mark is an image and the name is whole even where the bar cuts it short.
        if isCompact {
          Label {
            triggerTitle
          } icon: {
            if let goal = shownGoal {
              goalMark(goal)
            } else {
              Image(systemName: "target")
            }
          }
          .labelStyle(.iconOnly)
        } else {
          HStack(spacing: 4) {
            if let goal = shownGoal {
              goalMark(goal)
            }

            WidthCap(cap: nameWidth) {
              triggerTitle
                .lineLimit(1)
            }

            Image(systemName: "chevron.down")
              .imageScale(.small)
              .foregroundStyle(.secondary)
              .accessibilityHidden(true)
          }
          .typeWeight(.semibold)
        }
      }
      .accessibilityLabel(shownGoal.map { Text(verbatim: $0.spokenName) } ?? triggerTitle)
      // Main's says "current goal" only after a goal's name.
      .accessibilityHint(
        shownGoal == nil
          ? Text(verbatim: "")
          : Text(
            "Current goal. Switch goal", tableName: "Navigation",
            comment: "Spoken hint of the goal switcher, after the current goal's title"))
    }
  }

  private var logos: [URL] {
    summary.followedGoals.compactMap { $0.company?.brand.logoURL }
  }

  private func goalMark(_ goal: LearnerGoal) -> Image? {
    goalMark(goal.displayName, flag: goal.languageFlag, company: goal.company?.brand)
  }

  /// Drawn into an image, the only picture a menu row takes.
  private func goalMark(_ title: String, flag: String?, company: Brand? = nil) -> Image? {
    // Read here, so a logo that arrives draws the marks again.
    _ = logosRead
    let renderer = ImageRenderer(
      content: GoalMark(title: title, flag: flag.flatMap(flagEmoji), company: company)
        .environment(\.imageLoader, images)
        .environment(\.colorScheme, colorScheme)
        .environment(\.dynamicTypeSize, dynamicTypeSize))
    renderer.scale = displayScale
    return renderer.uiImage.map { Image(uiImage: $0.withRenderingMode(.alwaysOriginal)) }
  }

  private var triggerTitle: Text {
    if let shownGoal {
      Text(shownGoal.displayName)
    } else if GoalSwitcher.listsGoals(
      followed: summary.followedGoals.count, waiting: summary.waitingGoals.count)
    {
      Text(
        "Your goals", tableName: "Navigation",
        comment: "Heading over the learner's goals in the goal switcher")
    } else {
      Text(
        "Quick explanations", tableName: "Navigation",
        comment: "Heading over the quick explanations the learner hasn't finished")
    }
  }

  private var failureTitle: Text {
    if request.outcome == .startFailed {
      Text(
        "We couldn’t start this goal. Try again.", tableName: "Navigation",
        comment: "A goal waiting in the goal switcher didn't start")
    } else {
      Text(
        "We couldn’t switch goals. Try again.", tableName: "Navigation",
        comment: "Switching to another goal in the goal switcher didn't go through")
    }
  }

  private func start(_ goal: LearnerWaitingGoal) {
    guard !goal.locked else {
      router.present(isGuest ? .signIn : .makeRoom(goal))
      return
    }

    pendingGoalId = nil

    request.run {
      do {
        return .started(try await onboarding.startWaitingGoal(goal))
      } catch is CancellationError {
        return nil
      } catch {
        return .startFailed
      }
    } then: { outcome in
      if case .started(let goals) = outcome {
        router.open(.goalSetup(goalId: goals.first))
        router.celebrate(goals.missions)
      }
    }
  }

  private var isGuest: Bool {
    summary.identity.isAnonymous
  }

  private var shownGoal: LearnerGoal? {
    summary.followedGoals.first { request.isRunning && $0.id == pendingGoalId }
      ?? summary.shownGoal
  }

  private func isShown(_ goal: LearnerGoal) -> Binding<Bool> {
    Binding(
      get: { shownGoal?.id == goal.id },
      set: { isOn in
        guard isOn, !request.isRunning, shownGoal?.id != goal.id else {
          return
        }

        pendingGoalId = goal.id

        request.run {
          switch await learner.switchGoal(to: goal.id) {
          case .failed: .switchFailed
          case .done, .obsolete: nil
          }
        }
      })
  }
}

/// Offers its view no more than `cap`, its ideal width included: a toolbar moves a button whose ideal
/// width doesn't fit to its overflow menu instead of cutting it short.
private struct WidthCap: Layout {
  let cap: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = min(proposal.width ?? cap, cap)
    return subviews.first?.sizeThatFits(ProposedViewSize(width: width, height: proposal.height))
      ?? .zero
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    subviews.first?.place(
      at: bounds.origin, proposal: ProposedViewSize(width: bounds.width, height: bounds.height))
  }
}

private var startGoalTitle: Text {
  Text(
    "New goal", tableName: "Navigation",
    comment: "Opens Learn, where the learner starts a goal")
}

/// Nil for a goal under way with nothing to say of it: only an exam's last 30 days are counted.
private func goalLine(_ goal: LearnerGoal) -> String? {
  switch goal.status {
  case .paused:
    String(
      localized: "Paused", table: "Navigation", comment: "[goal-tag] A goal the learner paused")
  case .completed:
    String(
      localized: "Finished", table: "Navigation", comment: "A goal the learner finished")
  case .active, .archived:
    examCountdown(goal)
  }
}

private func examCountdown(_ goal: LearnerGoal) -> String? {
  guard goal.kind == .exam, let rawDate = goal.targetDate,
    let examDate = ProgressDate(rawDate)?.date(in: .current)
  else { return nil }

  let calendar = Calendar.autoupdatingCurrent
  let days = calendar.dateComponents(
    [.day], from: calendar.startOfDay(for: .now), to: calendar.startOfDay(for: examDate)
  ).day

  return days.flatMap { (0...30).contains($0) ? daysLeftText($0, estimated: false).shown : nil }
}

extension EnvironmentValues {
  var isToolbarVertical: Bool {
    if #available(iOS 27.1, *) {
      toolbarVerticalEdge != nil
    } else {
      false
    }
  }
}

extension Components.Schemas.GoalNumber {
  /// "27%", or "A1 27%" where it counts a language level's lessons.
  var words: String {
    let percent = goalProgressPercent(value)
    guard let level, level != .unrecognized else { return percent }
    return "\(level.rawValue) \(percent)"
  }
}

struct GoalShare: View {
  let progress: Components.Schemas.GoalNumber

  var body: some View {
    HStack(spacing: 4) {
      GoalRing(share: progress.value, size: 14) {}
      Text(verbatim: progress.words)
    }
    .typeStyle(.meta.weight(.semibold).monospacedDigit())
    .foregroundStyle(.success)
    .fixedSize()
    .accessibilityElement(children: .combine)
  }
}
