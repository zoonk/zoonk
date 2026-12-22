import SwiftUI
import XCTest

@testable import Zoonk

/// What Today asked belongs to the visit: coming back while it saves sends nothing twice, and a
/// request that failed after the learner left leaves its button working on return.
@MainActor
final class TodayVisitTests: XCTestCase {
  func testResizingTodayKeepsTheExamChoiceOpenWhenSavingFails() async throws {
    let day = try todayWithNotice(examChoice: [
      "group": "Foreign language", "take": 1,
      "options": [["name": "English"], ["name": "Spanish"]],
    ])
    let visit = try await todayVisit(day, goal: .exam, holding: "createPlanExamChoice")
    try await visit.activate(String(localized: "Choose", table: "Plan"))
    try await visit.activate("Spanish")
    try await visit.server.waitForHeldRequest()
    let sheet = try XCTUnwrap(visit.window.rootViewController?.presentedViewController)

    visit.window.frame.size.width = 1200
    try await waitForLayout(in: visit.window)
    try await visit.server.release()
    let failure = String(localized: "That didn’t save. Try again.", table: "Today")
    try await waitForTestCondition("The lost answer needs a visible retry") {
      spoken(in: visit.window).contains(failure)
    }

    visit.window.frame.size.width = 420
    try await waitForLayout(in: visit.window)
    try await visit.activate("Spanish")
    try await waitForTestCondition("Could not retry the same answer in the open sheet") {
      await visit.server.writes.filter { $0 == "createPlanExamChoice" }.count == 2
    }
    XCTAssertTrue(
      visit.window.rootViewController?.presentedViewController === sheet,
      "A resize closed the sheet, and another opened in its place")
  }

  func testTodayShowsAStoppedRebuildEvenWhenTheSummaryHasNotSeenIt() async throws {
    var day = try todayWithNotice()
    day.rebuild = .preparing
    let api = StudyAPIStub(today: .goal(day))
    let store = TodayStore(api: api, cache: AppCache(session: .preview(account: .planTestAccount)))
    await store.today.load()

    let visit = try await PageVisit(in: self, goal: .learn) {
      if let day = store.view {
        TodayGoalView(view: day).pageGoalSwitch()
          .environment(store)
      }
    }
    let preparing = String(localized: "Getting your new plan ready", table: "Plan")
    try await waitForTestCondition("Today did not show the rebuild starting") {
      spoken(in: visit.window).contains(preparing)
    }

    day.rebuild = .failed
    await api.serve(.goal(day))

    let retry = String(localized: "Try again", table: "Plan")
    try await waitForTestCondition("Today stayed on the rebuild wait", timeout: .seconds(15)) {
      spoken(in: visit.window).contains(retry)
    }
  }

  func testReturningWhileARebuildRetryIsPendingLetsTheLearnerRetryAgain() async throws {
    let operation = "createGoalGeneration"
    var day = try todayWithNotice()
    day.rebuild = .failed
    let visit = try await todayVisit(day, goal: .learn, holding: operation)
    let label = String(localized: "Try again", table: "Plan")
    try await visit.activate(label)
    try await visit.server.waitForHeldRequest()
    try await visit.leaveAndComeBack()
    try await visit.activate(label)
    try await visit.server.release()

    try await waitForTestCondition("The next visit could not retry") {
      await visit.server.writes.filter { $0 == operation }.count == 2
    }
  }

  func testARebuildThatStopsBeforeTodaySeesItPreparingCanBeRetriedAgain() async throws {
    let operation = "createGoalGeneration"
    var failed = try todayWithNotice()
    failed.rebuild = .failed
    let api = StudyAPIStub(today: .goal(failed))
    let store = TodayStore(api: api, cache: AppCache(session: .preview(account: .planTestAccount)))
    await store.today.load()

    let visit = try await PageVisit(
      in: self, goal: .learn, holding: operation, accepting: operation
    ) {
      if let day = store.view {
        TodayGoalView(view: day).pageGoalSwitch()
          .environment(store)
      }
    }
    let retry = String(localized: "Try again", table: "Plan")
    try await visit.activate(retry)
    try await visit.server.waitForHeldRequest()
    try await visit.server.release()
    await store.today.refresh()
    let busy = String(localized: "In progress", table: "DesignSystem")
    try await waitForTestCondition("The first retry never settled") {
      !accessibilityElements(in: visit.window).contains {
        $0.accessibilityLabel == retry && $0.accessibilityValue == busy
      }
    }

    try await visit.activate(retry)
    try await waitForTestCondition("Today never sent the second retry") {
      await visit.server.writes.filter { $0 == operation }.count == 2
    }
  }

  /// The Resume that went out before the learner left ends with that visit, so Resume works again
  /// on return instead of spinning.
  func testAResumeThatFailsAfterTheLearnerLeftSaysNothingAndResumesAgainOnReturn() async throws {
    let plans = PlanAPIStub()
    await plans.setStatusFails(true)
    await plans.hold(.setStatus)
    let paused = try await PausedToday(in: self, plans: plans)

    try await activate(Self.resume, in: paused.window)
    try await plans.waitForHeldCall()
    try await paused.leave()
    await plans.releaseHeldCall()
    try await paused.comeBack()
    XCTAssertFalse(
      paused.says(Self.resumeFailure), "Nothing of it on return: \(spoken(in: paused.window))")

    try await activate(Self.resume, in: paused.window)
    try await waitForTestCondition("Resume was not sent again") {
      await plans.calls.statuses.count == 2
    }
    let statuses = await plans.calls.statuses
    XCTAssertEqual(statuses, [.active, .active], "Resume asks again")
  }

  private static let resume = String(localized: "Resume", table: "Today")
  private static let resumeFailure = String(
    localized: "Couldn’t save. Check your connection and try again.", table: "Today")

  /// Today in a tab tall enough to draw all of it.
  private func todayVisit(_ view: TodayView, goal: LearnerGoal.Kind, holding: String) async throws
    -> PageVisit
  {
    let visit = try await PageVisit(in: self, goal: goal, holding: holding) {
      TodayGoalView(view: view).pageGoalSwitch()
    }
    visit.window.frame = CGRect(x: 0, y: 0, width: 420, height: 1600)
    return visit
  }

  private func todayWithNotice(examChoice: [String: Any]? = nil) throws -> TodayView {
    var fixtures = try XCTUnwrap(
      JSONSerialization.jsonObject(with: StudyFixtures.data("today")) as? [String: Any])
    var view = try XCTUnwrap(fixtures.removeValue(forKey: "mid-block") as? [String: Any])
    view["notice"] = examChoice == nil ? "rebuild" : "examChoice"
    view["examChoice"] = examChoice
    view["goal"] = [
      "examDocument": "notice", "id": PageServer.goalID,
      "kind": examChoice == nil ? "learn" : "exam", "title": "Biology",
    ]
    return try JSONDecoder().decode(
      TodayView.self, from: JSONSerialization.data(withJSONObject: view))
  }
}

/// Today for a learner whose goal is paused, in a tab, with another tab to leave it for.
@MainActor
private struct PausedToday {
  let window: UIWindow
  private let test: XCTestCase
  private let tabs: PausedTabs

  init(in test: XCTestCase, plans: PlanAPIStub) async throws {
    let dependencies = AppDependencies.hosted()
    let cache = AppCache(session: dependencies.sessionStore)
    let learner = LearnerSummaryStore(api: PausedGoalSummary(), cache: cache)
    await learner.summary.load()
    let tabs = PausedTabs()

    try await test.readsWhatVoiceOverReads()
    let window = try test.show(
      PausedTodayHost(tabs: tabs)
        .environment(TodayStore(api: StudyAPIStub(), cache: cache))
        .environment(learner)
        .environment(PlanStore(api: plans, cache: cache))
        .appDependencies(dependencies)
        .environment(AppRouter())
        .zoonkStyles())
    window.frame = CGRect(x: 0, y: 0, width: 420, height: 912)
    self.window = window
    self.test = test
    self.tabs = tabs
  }

  func says(_ words: String) -> Bool {
    test.spoken(in: window).contains { $0.contains(words) }
  }

  func leave() async throws {
    tabs.selected = 1
    try await waitForTestCondition("Left Today") { !tabs.pageVisible && says("Elsewhere") }
  }

  func comeBack() async throws {
    tabs.selected = 0
    try await waitForTestCondition("Returned to Today") { tabs.pageVisible && !says("Elsewhere") }
  }
}

@MainActor
@Observable
private final class PausedTabs {
  var selected = 0
  var pageVisible = false
}

private struct PausedTodayHost: View {
  @Bindable var tabs: PausedTabs

  var body: some View {
    TabView(selection: $tabs.selected) {
      NavigationStack {
        TodayScreen()
          .onAppear { tabs.pageVisible = true }
          .onDisappear { tabs.pageVisible = false }
      }
      .tag(0)

      Text(verbatim: "Elsewhere")
        .tag(1)
    }
  }
}

/// One paused goal, the active one.
private struct PausedGoalSummary: LearnerSummaryAPIClient {
  func getSummary(token: String) async throws -> LearnerSummary {
    LearnerSummary(
      activeGoalID: PageServer.goalID,
      analytics: LearnerAnalytics(
        disabled: false, goalKind: nil, plan: "free", planStage: nil, usageDataSharing: nil,
        username: nil),
      buddy: BuddyLook(), buddyName: nil,
      goals: [
        LearnerGoal(
          id: PageServer.goalID, kind: .exam, language: "en", status: .paused,
          targetDate: "2027-11-14", displayName: "ENEM", title: "ENEM")
      ],
      identity: LearnerIdentity(isAnonymous: false, signedInAt: .now, userID: "learner"),
      level: nil, nextChangeAt: .distantFuture,
      places: LearnerPlaces(
        certificates: false, exam: true, lessons: false, mindMaps: false,
        mistakes: false, speaking: false),
      readAt: .now, tier: .plus, timeZone: "America/Sao_Paulo")
  }

  func switchGoal(token: String, goalID: String) async throws {}
  func setReadingScript(token: String, language: String, script: ReadingScript) async throws
    -> Bool
  {
    true
  }

  func setTargetRegion(token: String, goalID: String, region: String?) async throws -> Bool {
    true
  }
  func setContentCountry(token: String, goalID: String, country: String?) async throws
    -> ContentCountryChange
  {
    .notOffered
  }
  func retryRebuild(token: String, goalID: String) async throws {}
  func setAudience(token: String, goalID: String, audience: String) async throws {}
}
