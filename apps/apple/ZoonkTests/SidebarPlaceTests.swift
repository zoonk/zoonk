import SwiftUI
import XCTest

@testable import Zoonk

/// Where the sidebar lists a page, opening it marks that page's own row, as main's sidebar does,
/// never the tab it was opened from (main's `getActiveTab`).
@MainActor
final class SidebarPlaceTests: XCTestCase {
  /// Narrowing the window and widening it again keeps what the learner started open.
  func testAResizeKeepsAPracticeStartedFromASidebarPlace() {
    let router = AppRouter()
    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    router.open(.mistakes)
    router.open(.mistakePractice())

    router.leaveStudyTab(keepingPlace: true)
    router.sidebarTabs = []
    router.sidebarTabs = Set(AppTab.sidebarPlaces)

    XCTAssertEqual(router.selectedTab, .mistakes)
    XCTAssertEqual(router.tasks, [.mistakePractice()])
  }

  /// A chapter opened from a mind map stays open as the window narrows and widens again.
  func testAResizeKeepsAPagePushedOnASidebarPlace() {
    let router = AppRouter()
    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    router.open(.subject(subjectKey: "math"))
    router.open(.mindMaps())
    router.open(.chapter(chapterId: "chapter"))
    router.present(.feedback(screen: "chapter"))
    let shown = router.shown

    router.leaveStudyTab(keepingPlace: true)
    router.sidebarTabs = []
    XCTAssertEqual(
      router.path(for: .today).wrappedValue,
      path(.subject(subjectKey: "math"), .mindMaps(), .chapter(chapterId: "chapter")))
    XCTAssertEqual(router.shown, shown)

    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    XCTAssertEqual(router.selectedTab, .mindMaps)
    XCTAssertEqual(router.path(for: .mindMaps).wrappedValue, path(.chapter(chapterId: "chapter")))
    XCTAssertEqual(router.path(for: .today).wrappedValue, path(.subject(subjectKey: "math")))
    XCTAssertEqual(router.shown, shown)
  }

  /// The catalog pushes a course itself, so the router doesn't know the pages over Mistakes. The
  /// narrow window shows Mistakes, and widening it again shows the course with its back stack.
  func testAResizeKeepsPagesTheRouterDidntPush() {
    let router = AppRouter()
    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    router.open(.mistakes)
    router.open(.catalog)
    router.push("course")
    router.present(.feedback(screen: "course"))
    let pages = router.path(for: .mistakes).wrappedValue
    let shown = router.shown

    router.leaveStudyTab(keepingPlace: true)
    router.sidebarTabs = []
    XCTAssertEqual(router.path(for: .today).wrappedValue, path(.mistakes))
    XCTAssertEqual(router.shown, shown)

    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    XCTAssertEqual(router.selectedTab, .mistakes)
    XCTAssertEqual(router.path(for: .mistakes).wrappedValue, pages)
    XCTAssertEqual(router.shown, shown)
  }

  func testWideningKeepsTheChapterOverThePlaceLinkedFromPlan() {
    let router = AppRouter()
    router.selectedTab = .plan
    let plan = router.path(for: .plan)
    plan.wrappedValue.append(AppRoute.mindMaps())
    router.open(.mindMapStudy(goalId: "goal", tab: .chapters))
    router.open(.chapter(chapterId: "chapter"))
    let shown = router.shown

    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    XCTAssertEqual(router.selectedTab, .mindMaps)
    XCTAssertTrue(plan.wrappedValue.isEmpty)
    XCTAssertEqual(router.shown, shown)
    let maps = router.path(for: .mindMaps)
    XCTAssertEqual(maps.wrappedValue, path(.chapter(chapterId: "chapter")))
    maps.wrappedValue = NavigationPath()
    XCTAssertEqual(router.selectedTab, .mindMaps)
    XCTAssertTrue(router.tasks.isEmpty)
  }

  func testStatisticsOpensOnTheOverviewAndKeepsTheSelectedDetailOnResize() throws {
    let router = AppRouter()
    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    router.select(try XCTUnwrap(AppTab.stats.first))
    XCTAssertEqual(router.selectedTab.studyRoute, .statistics())
    let overview = router.shown
    router.leaveStudyTab(keepingPlace: true)
    router.sidebarTabs = []
    XCTAssertEqual(router.path(for: .today).wrappedValue, path(.statistics()))

    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    XCTAssertEqual(router.selectedTab, .statistics)
    XCTAssertEqual(router.shown, overview)
    XCTAssertTrue(router.path(for: .today).wrappedValue.isEmpty)

    router.open(.statistics(section: .energy))
    router.leaveStudyTab(keepingPlace: true)
    router.sidebarTabs = []
    XCTAssertEqual(router.path(for: .today).wrappedValue, path(.statistics(section: .energy)))

    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    XCTAssertEqual(router.selectedTab, .stats(.energy))
  }

  func testResizingKeepsTheExamAndItsOpenDateNote() async throws {
    try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == .pad, "Requires the iPad tab bar.")
    try await readsWhatVoiceOverReads()
    let json = DeleExamTransport.json
      .replacingOccurrences(of: DeleExamTransport.goalId, with: PageServer.goalID)
      .replacingOccurrences(of: #""daysEstimated":false"#, with: #""daysEstimated":true"#)
    let dependencies = AppDependencies(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: DeleExamTransport(json: json)),
      session: .preview(account: .planTestAccount), imageLoader: .live(),
      subscriptionStore: .live(), learnerSummaryAPI: OneGoalSummary(kind: .exam))
    await dependencies.learnerSummaryStore.summary.load()
    let router = AppRouter()
    let window = try show(
      AppTabView().appDependencies(dependencies).environment(router).zoonkStyles())
    let root = try XCTUnwrap(window.rootViewController)

    func resize(_ width: CGFloat, to size: UIUserInterfaceSizeClass) async throws {
      window.frame = CGRect(x: 0, y: 0, width: width, height: 960)
      root.traitOverrides.horizontalSizeClass = size
      try await waitForLayout(in: window)
    }

    try await resize(1024, to: .regular)
    try await waitForTestCondition { router.sidebarTabs.contains(.exam) }
    router.open(.exam())
    try await activate("Estimated dates", in: window)
    try await waitForTestCondition { root.presentedViewController?.isBeingPresented == false }
    let note = try XCTUnwrap(root.presentedViewController)

    try await resize(393, to: .compact)
    try await waitForTestCondition { router.selectedTab == .today }
    XCTAssertEqual(router.path(for: .today).wrappedValue, path(.exam()))
    XCTAssertTrue(root.presentedViewController === note)
    try await resize(1024, to: .regular)
    try await waitForTestCondition { router.selectedTab == .exam }
    XCTAssertTrue(root.presentedViewController === note)
    try await closeRequestSheet(in: window)
  }

  private func path(_ routes: AppRoute...) -> NavigationPath {
    NavigationPath(routes)
  }

}
