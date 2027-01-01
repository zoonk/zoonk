import Observation
import SwiftUI

enum AppSheet: Hashable, Identifiable {
  case account(AccountPage? = nil)
  case chooseFocus(goalId: String?)
  case feedback(screen: String)
  case examDateNote(label: String, text: String)
  /// The list `?` opens: main's keyboard shortcuts.
  case keyboardShortcuts
  case makeRoom(LearnerWaitingGoal)
  case makeRoomForPlan(String)
  /// The box that makes a mind map, from the Mind maps page's "New map".
  case mindMapMaker
  /// The lessons to play now, over the page or the wait that offered them.
  case readyLessons(TriedLesson)
  /// Main's ⌘K palette over a task, which closing leaves where it was.
  case search
  case signIn
  case signInAfterLesson
  case subscription
  case tutor(TutorScope, quote: String?)

  var id: Self { self }
}

/// A conversation the Buddy tab shows, under the goal it was opened for.
struct BuddyOpenConversation: Equatable {
  let goalId: String
  let id: String
}

enum BuddyRequest: Equatable {
  /// Under the goal the tab tutors.
  case conversation(id: String)
  /// A question waits in its composer, for the learner's own send.
  case new(ask: String?)
}

@MainActor
@Observable
final class AppRouter {
  private(set) var pickedStageID: Int?
  var selectedTab = AppTab.learn {
    didSet {
      if selectedTab != oldValue, stacks[oldValue]?.isFromEarlierGoal == true {
        stacks[oldValue] = nil
      }
    }
  }
  /// The places the window's sidebar lists, where opening one marks its own row (main's
  /// `getActiveTab`); none where the window has no sidebar. A place opened before the sidebar listed
  /// it, such as by a link the app starts with, moves to its own row once it does, under whatever
  /// task is open over it.
  var sidebarTabs: Set<AppTab> = [] {
    didSet {
      moveListedPlaceToItsRow()
      if selectedTab == .practice, sidebarTabs.contains(.mistakes) {
        stacks[.mistakes] = stacks.removeValue(forKey: .practice)
        selectedTab = .mistakes
      }
    }
  }
  var sheet: AppSheet?
  /// Every sheet open in this window, a page's own included, which `sheet` doesn't name.
  private var openSheets: Set<UUID> = []
  /// What the learner wrote on this window's pages and hasn't sent.
  @ObservationIgnored private let unsentWork = NSHashTable<UnsentWork>.weakObjects()
  /// A timed test the window had open as the app closed, which opens again once sign-in is checked.
  var isRestoringTest = false
  /// The update screen covers this window.
  var showsUpdate = false
  /// The Buddy conversation open in this window, as main's `/buddy/{id}`.
  var buddyConversation: BuddyOpenConversation?
  /// What a link or search asked the Buddy tab to open, taken as it shows.
  var buddyRequest: BuddyRequest?
  /// The goal whose plan lesson 1's "See plan" counted seen, taken as its setup shows.
  var planReveal: String?
  private(set) var tasks: [AppRoute] = [] {
    didSet {
      hiddenTasks.remove(tasks.count - 1)
    }
  }
  /// Depths kept out of sight until uncovered, or as they close with the task over them.
  private var hiddenTasks: Set<Int> = []
  private var stacks: [AppTab: TabStack] = [:]
  /// A sidebar place's pages that a resize couldn't carry to Learn because the router doesn't know
  /// them, kept to put back over the place while Learn shows it as the resize left it.
  private var parked: (place: AppTab, home: NavigationPath, stack: TabStack)?
  let playback = SessionPlayback()
  let ratings = RatingRequests()
  @ObservationIgnored private let openBlock: BlockOpener

  typealias BlockOpener =
    @MainActor (_ blockID: String, _ router: AppRouter) async -> MutationResult<StudyDestination>

  init(openBlock: @escaping BlockOpener = { _, _ in .obsolete }) {
    self.openBlock = openBlock
  }

  func path(for tab: AppTab) -> Binding<NavigationPath> {
    Binding(
      get: { self.stacks[tab]?.path ?? NavigationPath() },
      set: { self.stacks[tab, default: TabStack()].show($0) })
  }

  /// Clearing it closes it and the tasks it opened.
  func task(at depth: Int) -> Binding<AppRoute?> {
    Binding(
      get: { self.tasks.indices.contains(depth) ? self.tasks[depth] : nil },
      set: { route in
        guard route == nil, self.tasks.count > depth else {
          return
        }

        self.tasks.removeSubrange(depth...)
      })
  }

  /// The tabs are layer 0 and each task the next. Only the topmost layer presents the sheet, since a
  /// view a task covers can't present.
  func sheet(presentedBy layer: Int) -> Binding<AppSheet?> {
    Binding(
      get: { layer == self.tasks.count ? self.sheet : nil },
      set: { sheet in
        guard layer == self.tasks.count else {
          return
        }

        self.sheet = sheet
      })
  }

  func leaveLearn() {
    pickedStageID = nil
  }

  func select(_ tab: AppTab) {
    if tab == .learn { leaveLearn() }
    selectedTab = tab
  }

  /// A push closes any task first. A place the sidebar lists opens at its own row's root, and a
  /// route already on the stack, or a task already open, is gone back to, instead of stacking
  /// itself again.
  func open(_ route: AppRoute) {
    switch route.presentation {
    case .task:
      if let depth = tasks.lastIndex(of: route) {
        task(at: depth + 1).wrappedValue = nil
      } else {
        tasks.append(route)
      }
    case .push:
      if route == .collection {
        openCollection()
        return
      }

      if let tab = route.studyTab, sidebarTabs.contains(tab) {
        showRoot(of: tab)
        return
      }

      tasks = []

      var stack = stacks[selectedTab] ?? TabStack()

      if route.studyTab == selectedTab {
        stack = TabStack()
      } else if let depth = Self.depth(of: route, in: stack.path) {
        stack.removeLast(stack.path.count - depth)
      } else {
        stack.append(route)
      }

      stacks[selectedTab] = stack
    }
  }

  /// A value the selected tab's own `navigationDestination` shows.
  func push(_ value: some Hashable) {
    stacks[selectedTab, default: TabStack()].push(value)
  }

  /// `NavigationPath` doesn't show its elements, but paths compare by them.
  private static func depth(of route: AppRoute, in path: NavigationPath) -> Int? {
    var prefix = path

    while !prefix.isEmpty {
      var before = prefix
      before.removeLast()
      var candidate = before
      candidate.append(route)

      if candidate == prefix {
        return prefix.count
      }

      prefix = before
    }

    return nil
  }

  /// `beneath` takes its place at once and out of sight, so the learner sees only `route` come in,
  /// and closing `route` shows `beneath`, such as a lesson over the session that goes on after it.
  func open(_ route: AppRoute, over beneath: AppRoute) {
    var instant = Transaction()
    instant.disablesAnimations = true

    withTransaction(instant) {
      tasks.append(beneath)
      hiddenTasks.insert(tasks.count - 1)
    }

    // On the next turn, so the task beneath is in place without animation (a change in the same
    // turn would carry its own transaction to both) and `route` comes in with its own.
    let depth = tasks.count - 1
    Task { @MainActor [weak self] in
      guard let self, tasks.count == depth + 1, tasks.last == beneath else {
        return
      }

      open(route)
    }
  }

  func isHidden(taskAt depth: Int) -> Bool {
    hiddenTasks.contains(depth)
  }

  /// Changes whenever the window goes somewhere: another tab, task, pushed screen or sheet. A
  /// sidebar place, with the pages over it, is on its own row and pushed on the tab it was opened
  /// from, so a resize that moves it between them goes nowhere.
  var shown: Shown {
    let stack = stacks[selectedTab] ?? TabStack()
    let page: Shown.Page =
      if let parked = parkedPages(on: stack) {
        .stack(parked.place, parked.stack.path)
      } else if let listed = Self.listedPlace(of: selectedTab, stack: stack) {
        .place(listed.place, listed.above)
      } else {
        .stack(selectedTab, stack.path)
      }

    return Shown(page: page, tasks: tasks, sheet: sheet)
  }

  struct Shown: Equatable {
    enum Page: Equatable {
      case place(AppTab, [AppRoute])
      case stack(AppTab, NavigationPath)
    }

    let page: Page
    let tasks: [AppRoute]
    let sheet: AppSheet?
  }

  /// The sidebar place a tab shows, with the pages over it: the tab itself, or the last place on its
  /// stack.
  private static func listedPlace(
    of tab: AppTab, stack: TabStack
  ) -> (place: AppTab, above: [AppRoute])? {
    if tab.studyRoute != nil {
      return stack.routes.map { (tab, $0) }
    }

    let places = AppTab.sidebarPlaces.compactMap(\.studyRoute)

    if let index = stack.top.lastIndex(where: { places.contains($0) }) {
      return stack.top[index].studyTab.map { ($0, Array(stack.top[(index + 1)...])) }
    }

    // A NavigationLink can have pushed the place just below the routes the router pushed.
    guard stack.path.count > stack.top.count else {
      return nil
    }

    var below = stack.path
    below.removeLast(stack.top.count)
    let linked = below
    below.removeLast()

    let place = places.first { route in
      var candidate = below
      candidate.append(route)
      return candidate == linked
    }

    return place?.studyTab.map { ($0, stack.top) }
  }

  @discardableResult
  func open(url: URL) -> Bool {
    guard let link = AppLink(url: url) else { return false }
    open(link: link)
    return true
  }

  func open(link: AppLink) {
    switch link {
    case .tab(let tab):
      showRoot(of: tab)
    case .route(.stages(let chapters)): showStages(chapters: chapters)
    case .stage(let id): showStage(id)
    // The company's page is the way back from what it teaches, and a course from its lessons.
    case .route(.companyLesson(let place)):
      open(.brand(slug: place.brandSlug))
      if place.lessonSlug != nil {
        open(.companyCourse(slug: place.courseSlug, brandSlug: place.brandSlug))
      }
      open(.companyLesson(place))
    case .route(.companyCourse(let slug, let brandSlug)):
      open(.brand(slug: brandSlug))
      open(.companyCourse(slug: slug, brandSlug: brandSlug))
    case .route(let route):
      open(route)
    case .block(let blockID):
      Task { await open(blockID: blockID) }
    case .sheet(let sheet):
      present(sheet)
    case .buddy(let request):
      openBuddy(request)
    }
  }

  /// A block no longer free to start shows Learn as it stands.
  @discardableResult
  func open(blockID: String) async -> MutationResult<StudyDestination> {
    let result = await openBlock(blockID, self)

    if case .done(.changed) = result {
      showRoot(of: .learn)
    }

    return result
  }

  /// A block a buddy answer links, which says itself when the block isn't free to start anymore.
  func openAnswerLink(blockID: String) async -> MutationResult<StudyDestination> {
    await openBlock(blockID, self)
  }

  func openBuddy(_ request: BuddyRequest) {
    buddyRequest = request
    showRoot(of: .buddy)
  }

  /// Over the buddy, whichever tab or task asked, so its way back is the buddy, as main's.
  private func openCollection() {
    tasks = []
    stacks[.buddy] = TabStack([.collection])
    selectedTab = .buddy
  }

  func showStages(chapters: Bool = false) {
    showRoot(of: .learn)
    open(.stages(chapters: chapters))
  }

  func showStage(_ id: Int?) {
    showRoot(of: .learn)
    pickedStageID = id
  }

  func showRoot(of requested: AppTab) {
    let tab: AppTab =
      requested == .practice && sidebarTabs.contains(.mistakes) ? .mistakes : requested
    if tab == .learn { pickedStageID = nil }
    tasks = []
    stacks[tab] = TabStack()
    selectedTab = tab
  }

  /// Opening a task now would close a sheet the learner is still using.
  var hasSheet: Bool { showsUpdate || hasOpenSheet }

  private var hasOpenSheet: Bool { sheet != nil || !openSheets.isEmpty }

  /// Something closing the app would take away: a task (a lesson, a practice, a mock, a call), a
  /// sheet, or words not sent yet.
  var hasOpenWork: Bool {
    !tasks.isEmpty || hasOpenSheet || isRestoringTest
      || unsentWork.allObjects.contains(where: \.isHeld)
  }

  fileprivate func track(_ work: UnsentWork) {
    unsentWork.add(work)
  }

  fileprivate func count(sheet id: UUID, isOpen: Bool) {
    if isOpen {
      openSheets.insert(id)
    } else {
      openSheets.remove(id)
    }
  }

  /// Main's ⌘K: Search from its start. Over a task it opens as a sheet, so closing it goes back to
  /// the lesson; elsewhere it's the Search tab, whatever was pushed on it before.
  func openSearch() {
    if tasks.isEmpty {
      showRoot(of: .search)
    } else {
      present(.search)
    }
  }

  func present(_ sheet: AppSheet) {
    if case .chooseFocus = sheet {
      showStages()
    }
    self.sheet = sheet
  }

  /// Learn on the goal that still has work, made the active goal as the goal switcher does; when
  /// that fails, Learn on the active goal. A learner who went somewhere meanwhile stays there.
  func openStudyReminder(
    goalID: String, switchGoal: (String) async -> MutationResult<Void>
  ) async {
    let start = shown
    _ = await switchGoal(goalID)

    guard shown == start else {
      return
    }

    sheet = nil
    popToRoots()
    select(.learn)
  }

  func dismissTask() {
    _ = tasks.popLast()
  }

  /// A task's ✕. Leaving a step of the session leaves what it came from there too (the session
  /// beneath it, a lost fight under its rematch), unseen, back to where the learner started, as
  /// main's; finishing one closes only itself (`dismissTask`), so the session goes on.
  func leaveTask() {
    var kept = Array(tasks.reversed().drop(while: \.isSessionStep).reversed())

    guard kept.count < tasks.count else {
      dismissTask()
      return
    }

    if kept.last == .session {
      kept.removeLast()
    }

    hiddenTasks.formUnion(kept.count..<(tasks.count - 1))
    tasks = kept
  }

  /// The lessons to play belong to the goal, or the learner, whose page offered them.
  private func closeReadyLessons() {
    if case .readyLessons = sheet { sheet = nil }
  }

  func popToRoots() {
    closeReadyLessons()
    pickedStageID = nil
    tasks = []
    stacks = [:]
    parked = nil
  }

  /// The tabs show another goal now, started or switched to, so a page opened before it, such as
  /// the catalog it was found in, doesn't come back in place of its plan. The page the learner is
  /// on stays until they leave its tab.
  func activeGoalChanged() {
    closeReadyLessons()
    pickedStageID = nil
    stacks = stacks.filter { $0.key == selectedTab }
    stacks[selectedTab]?.isFromEarlierGoal = true
  }

  /// Signing in keeps a visitor's place, and a guest's: their plan and progress move to the account.
  /// Any other change leaves what was open, which belongs to no one now. The server ends a guest's
  /// session while they sign in (`isSigningIn`), before the account's arrives.
  func accountChanged(
    from previous: String?, to current: String?, guestID: String?, isSigningIn: Bool
  ) {
    let keepsPlace =
      previous == nil || previous == current
      || (previous == guestID && (current != nil || isSigningIn))

    if !keepsPlace {
      popToRoots()

      // Logged out, the frame has no tabs: Learn is a visitor's home.
      if current == nil {
        selectedTab = .learn
      }
    }
  }

  private func moveListedPlaceToItsRow() {
    guard selectedTab.studyRoute == nil, var stack = stacks[selectedTab] else {
      return
    }

    if let (tab, above) = Self.listedPlace(of: selectedTab, stack: stack), sidebarTabs.contains(tab)
    {
      let kept = parkedPages(on: stack)?.stack
      stack.removeLast(above.count + 1)
      stacks[selectedTab] = stack
      stacks[tab] = kept ?? TabStack(above)
      selectedTab = tab
      parked = nil
    }
  }

  private func parkedPages(on stack: TabStack) -> (place: AppTab, stack: TabStack)? {
    guard let parked, selectedTab == .learn, parked.home == stack.path else {
      return nil
    }

    return (parked.place, parked.stack)
  }

  /// `keepingPlace` when the place still exists (the window became compact) rather than gone (a
  /// goal switch took it away).
  func leaveStudyTab(keepingPlace: Bool) {
    guard let route = selectedTab.studyRoute else {
      return
    }

    let place = selectedTab
    let left = stacks.removeValue(forKey: place) ?? TabStack()
    selectedTab = .learn
    parked = nil

    guard keepingPlace else {
      return
    }

    var home = stacks[.learn] ?? TabStack()
    home.append(route)

    if let above = left.routes {
      for page in above {
        home.append(page)
      }
    } else {
      parked = (place, home.path, left)
    }

    stacks[.learn] = home
  }
}

/// A tab's pushed pages. `NavigationPath` doesn't show its elements, so the routes the router pushed
/// on top are kept beside it, for a resize to carry a sidebar place's pages to Learn and back.
struct TabStack: Equatable {
  private(set) var path = NavigationPath()
  /// The routes at the top of `path`, as far down as they're known.
  private(set) var top: [AppRoute] = []
  /// Its pages were open before the active goal changed.
  var isFromEarlierGoal = false

  init(_ routes: [AppRoute] = []) {
    path = NavigationPath(routes)
    top = routes
  }

  /// Every page on it, when each is known.
  var routes: [AppRoute]? {
    top.count == path.count ? top : nil
  }

  mutating func append(_ route: AppRoute) {
    startOverAtRoot()
    path.append(route)
    top.append(route)
  }

  mutating func push(_ value: some Hashable) {
    startOverAtRoot()
    path.append(value)
    top = []
  }

  mutating func removeLast(_ count: Int) {
    path.removeLast(count)
    top.removeLast(min(count, top.count))
  }

  /// The path the stack shows after its own back and links: going back keeps what's known below.
  mutating func show(_ shown: NavigationPath) {
    var kept = self

    if shown.count <= path.count {
      kept.removeLast(path.count - shown.count)
    }

    startOverAtRoot()
    top = kept.path == shown ? kept.top : []
    path = shown
  }

  /// A page opened from the root belongs to the goal the root shows.
  private mutating func startOverAtRoot() {
    if path.isEmpty {
      isFromEarlierGoal = false
    }
  }
}

extension View {
  /// For a sheet's content. SwiftUI holds back a modal the window opens while a sheet is up, and a
  /// push lands under it, so the sheet closes wherever the window goes, and for any place opened
  /// from it, even one the window already shows.
  func closesOnNavigation() -> some View {
    modifier(ClosesOnNavigation())
  }
}

extension View {
  /// For a sheet's content: the window knows it's open (`AppRouter.hasSheet`).
  func countsAsOpenSheet() -> some View {
    modifier(CountsAsOpenSheet())
  }
}

extension View {
  /// For a box on a page of the window: `isHeld` while it holds what the learner wrote or added and
  /// hasn't sent (`AppRouter.hasOpenWork`).
  func countsAsUnsentWork(_ isHeld: Bool) -> some View {
    modifier(CountsAsUnsentWork(isHeld: isHeld))
  }
}

/// Kept by the view, so it goes with the words, not as the page is left for another tab.
@MainActor
private final class UnsentWork {
  var isHeld = false
}

private struct CountsAsUnsentWork: ViewModifier {
  @Environment(AppRouter.self) private var router: AppRouter?
  @State private var work = UnsentWork()

  let isHeld: Bool

  func body(content: Content) -> some View {
    content.onChange(of: isHeld, initial: true) {
      work.isHeld = isHeld
      router?.track(work)
    }
  }
}

private struct CountsAsOpenSheet: ViewModifier {
  @Environment(AppRouter.self) private var router: AppRouter?
  @State private var id = UUID()

  func body(content: Content) -> some View {
    content
      .onAppear { router?.count(sheet: id, isOpen: true) }
      .onDisappear { router?.count(sheet: id, isOpen: false) }
  }
}

private struct ClosesOnNavigation: ViewModifier {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.tutorPlaces) private var places
  @Environment(AppRouter.self) private var router

  func body(content: Content) -> some View {
    content
      .onChange(of: router.shown) { dismiss() }
      .environment(
        \.tutorPlaces,
        TutorPlaces { place in
          dismiss()
          places.open(place)
        })
  }
}
