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

  private func path(_ routes: AppRoute...) -> NavigationPath {
    NavigationPath(routes)
  }

}
