import HTTPTypes
import OpenAPIRuntime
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
      router.path(for: .learn).wrappedValue,
      path(.subject(subjectKey: "math"), .mindMaps(), .chapter(chapterId: "chapter")))
    XCTAssertEqual(router.shown, shown)

    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    XCTAssertEqual(router.selectedTab, .mindMaps)
    XCTAssertEqual(router.path(for: .mindMaps).wrappedValue, path(.chapter(chapterId: "chapter")))
    XCTAssertEqual(router.path(for: .learn).wrappedValue, path(.subject(subjectKey: "math")))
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
    XCTAssertEqual(router.path(for: .learn).wrappedValue, path(.mistakes))
    XCTAssertEqual(router.shown, shown)

    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    XCTAssertEqual(router.selectedTab, .mistakes)
    XCTAssertEqual(router.path(for: .mistakes).wrappedValue, pages)
    XCTAssertEqual(router.shown, shown)
  }

  func testPracticeLinkSelectsAVisiblePageBeforeAndAfterTheSidebarAppears() {
    let router = AppRouter()
    router.open(link: .tab(.practice))
    XCTAssertEqual(router.selectedTab, .practice)
    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    XCTAssertEqual(router.selectedTab, .mistakes)
    router.open(.mindMaps())
    router.open(link: .tab(.practice))
    XCTAssertEqual(router.selectedTab, .mistakes)
  }

  func testWideningKeepsTheChapterOverThePlaceLinkedFromPractice() {
    let router = AppRouter()
    router.selectedTab = .practice
    let plan = router.path(for: .practice)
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
    XCTAssertEqual(router.path(for: .learn).wrappedValue, path(.statistics()))

    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    XCTAssertEqual(router.selectedTab, .statistics)
    XCTAssertEqual(router.shown, overview)
    XCTAssertTrue(router.path(for: .learn).wrappedValue.isEmpty)

    router.open(.statistics(section: .energy))
    router.leaveStudyTab(keepingPlace: true)
    router.sidebarTabs = []
    XCTAssertEqual(router.path(for: .learn).wrappedValue, path(.statistics(section: .energy)))

    router.sidebarTabs = Set(AppTab.sidebarPlaces)
    XCTAssertEqual(router.selectedTab, .stats(.energy))
  }

  func testResizingKeepsTheExamAndItsOpenDateNote() async throws {
    try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == .pad, "Requires the iPad tab bar.")
    try await readsWhatVoiceOverReads()
    let json = DeleExamTransport.json
      .replacingOccurrences(of: DeleExamTransport.goalId, with: PageServer.goalID)
      .replacingOccurrences(of: #""daysEstimated":false"#, with: #""daysEstimated":true"#)
    let dependencies = AppDependencies.hosted(
      transport: DeleExamTransport(json: json), learnerSummaryAPI: OneGoalSummary(kind: .exam))
    await dependencies.learnerSummaryStore.summary.load()
    let router = AppRouter()
    let window = try showTabs(dependencies, router: router)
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
    try await waitForTestCondition { router.selectedTab == .learn }
    XCTAssertEqual(router.path(for: .learn).wrappedValue, path(.exam()))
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

private struct DeleExamTransport: ClientTransport {
  static let goalId = "00000000-0000-4000-8000-0000000000d1"

  let json: String

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard operationID == "getExam" else { return (HTTPResponse(status: .noContent), nil) }

    return jsonResponse(json)
  }

  static let json = #"""
    {
      "map":null,
      "progress":{"improved":[],"mocks":[{"finishedAt":"2026-12-07T00:29:10.476Z","number":1,"percent":70,"purpose":"planned","shape":null}],"needsWork":[],"subjects":[{"change":null,"name":"Comprensión de lectura","percents":[75],"colorKey":"general"},{"change":null,"name":"Comprensión auditiva","percents":[64],"colorKey":"health"}]},
      "calibration":null,
      "checklist":["documents","blackPen"],
      "cutoff":null,
      "dayBefore":"light",
      "days":[{"date":"2027-05-21","label":null,"startTime":"09:00"}],
      "daysEstimated":false,
      "daysLeft":340,
      "estimate":null,
      "examDocument":"notice",
      "examName":"DELE B1",
      "format":[{"date":"2027-05-21","day":1,"minutes":220,"parts":[{"name":"Comprensión de lectura","questions":30,"written":false},{"name":"Comprensión auditiva","questions":25,"written":false},{"name":"Expresión e interacción escritas","questions":null,"written":true}]}],
      "goalId":"00000000-0000-4000-8000-0000000000d1",
      "mocks":[{"blockId":"d0790c31-d96e-8a01-823f-778161887c13","correct":38,"examQuestions":55,"finishedAt":"2026-12-07T00:29:10.476Z","measure":69,"number":1,"purpose":"planned","scoring":"raw","shape":null,"total":55}],
      "mocksRequirePlus":false,
      "namedMonth":false,
      "nextMock":null,
      "runningMocks":[],
      "noSitting":null,
      "noticeDay":null,
      "passMarks":null,
      "prepared":true,
      "remainingPlannedMocks":2,
      "result":null,
      "scoring":{"method":"raw","note":null,"noticeScale":null,"rule":null,"scale":null,"stated":true,"wrongPenalty":0},
      "sessionsDone":15,
      "speaking":{"exam":"dele","language":"es","level":"B1","paper":"Expresión e interacción orales","source":"https://examenes.cervantes.es/es/dele/examenes/b1","title":"DELE B1","access":"open","minutes":{"min":15,"max":15},"prepMinutes":15,"prepTasks":["t1","t2"],"tasks":[{"activity":"presentTopic","key":"t1","minutes":{"min":2,"max":3},"mode":"monologue","name":"Presentación de un tema","options":2,"prepMinutes":15,"prepShared":{"minutes":15,"tasks":[1,2]},"role":"examiner","stimulus":"topic","criteria":[{"key":"coherence","name":"Coherencia"},{"key":"fluency","name":"Fluidez"}],"lastTry":{"atLevel":1,"nearLevel":1,"rated":3,"conversationId":"00000000-0000-4000-8000-0000000000c1"}},{"activity":"interviewOnTalk","key":"t2","minutes":{"min":3,"max":4},"mode":"interaction","name":"Conversación sobre la presentación","options":1,"prepMinutes":0,"prepShared":null,"role":"examiner","stimulus":"topic","criteria":[{"key":"interaction","name":"Interacción"}],"lastTry":null},{"activity":"describePhoto","key":"t3","minutes":{"min":2,"max":3},"mode":"monologue","name":"Descripción de una fotografía","options":2,"prepMinutes":0,"prepShared":null,"role":"examiner","stimulus":"photos","criteria":[{"key":"range","name":"Alcance"}],"lastTry":null},{"activity":"negotiate","key":"t4","minutes":{"min":2,"max":3},"mode":"rolePlay","name":"Diálogo en una situación simulada","options":1,"prepMinutes":0,"prepShared":null,"role":"examiner","stimulus":"topic","criteria":[{"key":"accuracy","name":"Corrección"}],"lastTry":null}]},
      "speakingMock":null,
      "speakingMockPaused":false,
      "stage":"preparing",
      "targetScore":null,
      "timeZone":"Europe/Madrid",
      "tools":[],
      "writtenProjection":null
    }
    """#
}
