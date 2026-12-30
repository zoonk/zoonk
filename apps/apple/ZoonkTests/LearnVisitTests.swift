import SwiftUI
import XCTest

@testable import Zoonk

/// What Learn asked belongs to the visit: coming back while it saves sends nothing twice, and a
/// request that failed after the learner left leaves its button working on return.
@MainActor
final class LearnVisitTests: XCTestCase {
  func testResizingLearnKeepsTheExamChoiceOpenWhenSavingFails() async throws {
    let day = try learnWithNotice(examChoice: [
      "group": "Foreign language", "take": 1,
      "options": [["name": "English"], ["name": "Spanish"]],
    ])
    let visit = try await learnVisit(day, goal: .exam, holding: "createPlanExamChoice")
    try await visit.activate("Foreign language: which one will you take?")
    try await visit.activate("Spanish")
    try await visit.server.held.waitUntilHeld()
    let sheet = try XCTUnwrap(visit.window.rootViewController?.presentedViewController)

    visit.window.frame.size.width = 1200
    try await waitForLayout(in: visit.window)
    try await visit.server.release()
    let failure = String(localized: .didntSave)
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

  func testLearnShowsAStoppedRebuildEvenWhenTheSummaryHasNotSeenIt() async throws {
    var day = try learnWithNotice()
    day.rebuild = .preparing
    let (visit, api, _) = try await rebuildVisit(day)
    let preparing = String(localized: "Getting your new plan ready", table: "Plan")
    try await waitForTestCondition("Learn did not show the rebuild starting") {
      spoken(in: visit.window).contains(preparing)
    }

    day.rebuild = .failed
    await api.serve(.goal(day))

    let retry = String(localized: "Try again", table: "Plan")
    try await waitForTestCondition("Learn stayed on the rebuild wait", timeout: .seconds(15)) {
      spoken(in: visit.window).contains(retry)
    }
  }

  func testReturningWhileARebuildRetryIsPendingLetsTheLearnerRetryAgain() async throws {
    let operation = "createGoalGeneration"
    var day = try learnWithNotice()
    day.rebuild = .failed
    let visit = try await learnVisit(day, goal: .learn, holding: operation)
    let label = String(localized: "Try again", table: "Plan")
    try await visit.activate(label)
    try await visit.server.held.waitUntilHeld()
    try await visit.leaveAndComeBack()
    try await visit.activate(label)
    try await visit.server.release()

    try await waitForTestCondition("The next visit could not retry") {
      await visit.server.writes.filter { $0 == operation }.count == 2
    }
  }

  func testARebuildThatStopsBeforeLearnSeesItPreparingCanBeRetriedAgain() async throws {
    let operation = "createGoalGeneration"
    var failed = try learnWithNotice()
    failed.rebuild = .failed
    let (visit, _, store) = try await rebuildVisit(failed, holding: operation)
    let retry = String(localized: "Try again", table: "Plan")
    try await visit.activate(retry)
    try await visit.server.held.waitUntilHeld()
    try await visit.server.release()
    await store.learn.refresh()
    let busy = String(localized: "In progress", table: "DesignSystem")
    try await waitForTestCondition("The first retry never settled") {
      !accessibilityElements(in: visit.window).contains {
        $0.accessibilityLabel == retry && $0.accessibilityValue == busy
      }
    }

    try await visit.activate(retry)
    try await waitForTestCondition("Learn never sent the second retry") {
      await visit.server.writes.filter { $0 == operation }.count == 2
    }
  }

  /// The Resume that went out before the learner left ends with that visit, so Resume works again
  /// on return instead of spinning.
  func testAResumeThatFailsAfterTheLearnerLeftSaysNothingAndResumesAgainOnReturn() async throws {
    let plans = PlanAPIStub()
    await plans.setStatusFails(true)
    await plans.hold(.setStatus)
    let paused = try await PausedLearn(in: self, plans: plans)

    try await activate(Self.resume, in: paused.window)
    try await plans.heldCall.waitUntilHeld()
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

  private static let resume = String(localized: "Resume", table: "Home")
  private static let resumeFailure = String(
    localized: "Couldn’t save. Check your connection and try again.", table: "Home")

  private func rebuildVisit(_ view: LearnView, holding: String? = nil) async throws
    -> (PageVisit, StudyAPIStub, LearnStore)
  {
    let api = StudyAPIStub(home: .goal(view))
    let store = LearnStore(api: api, cache: AppCache(session: .preview(account: .planTestAccount)))
    await store.learn.load()
    let visit = try await PageVisit(in: self, goal: .learn, holding: holding, accepting: holding) {
      if let day = store.view {
        LearnGoalView(view: day).pageGoalSwitch().environment(store)
      }
    }
    return (visit, api, store)
  }

  /// Learn in a tab tall enough to draw all of it.
  private func learnVisit(_ view: LearnView, goal: LearnerGoal.Kind, holding: String) async throws
    -> PageVisit
  {
    let visit = try await PageVisit(in: self, goal: goal, holding: holding) {
      LearnGoalView(view: view).pageGoalSwitch()
    }
    visit.window.frame = CGRect(x: 0, y: 0, width: 420, height: 1600)
    return visit
  }

  private func learnWithNotice(examChoice: [String: Any]? = nil) throws -> LearnView {
    var fixtures = try XCTUnwrap(
      JSONSerialization.jsonObject(with: StudyFixtures.data("learn")) as? [String: Any])
    var view = try XCTUnwrap(fixtures.removeValue(forKey: "mid-stage") as? [String: Any])
    view["quiet"] = ["kind": examChoice == nil ? "rebuild" : "examChoice"]
    view["examChoice"] = examChoice
    view["goal"] = [
      "displayName": "Biology",
      "examDocument": "notice", "id": PageServer.goalID,
      "kind": examChoice == nil ? "learn" : "exam", "title": "Biology",
    ]
    return try JSONDecoder().decode(
      LearnView.self, from: JSONSerialization.data(withJSONObject: view))
  }
}

/// Learn for a learner whose goal is paused, in a tab, with another tab to leave it for.
@MainActor
private struct PausedLearn {
  let window: UIWindow
  private let test: XCTestCase
  private let tabs: PausedTabs

  init(in test: XCTestCase, plans: PlanAPIStub) async throws {
    let dependencies = AppDependencies.hosted()
    let cache = AppCache(session: dependencies.sessionStore)
    let learner = LearnerSummaryStore(
      api: OneGoalSummary(kind: .exam, status: .paused), cache: cache)
    await learner.summary.load()
    let tabs = PausedTabs()

    try await test.readsWhatVoiceOverReads()
    let window = try test.show(
      PausedLearnHost(tabs: tabs)
        .environment(LearnStore(api: StudyAPIStub(), cache: cache))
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
    try await waitForTestCondition("Left Learn") { !tabs.pageVisible && says("Elsewhere") }
  }

  func comeBack() async throws {
    tabs.selected = 0
    try await waitForTestCondition("Returned to Learn") { tabs.pageVisible && !says("Elsewhere") }
  }
}

@MainActor
@Observable
private final class PausedTabs {
  var selected = 0
  var pageVisible = false
}

private struct PausedLearnHost: View {
  @Bindable var tabs: PausedTabs

  var body: some View {
    TabView(selection: $tabs.selected) {
      NavigationStack {
        LearnScreen()
          .onAppear { tabs.pageVisible = true }
          .onDisappear { tabs.pageVisible = false }
      }
      .tag(0)

      Text(verbatim: "Elsewhere")
        .tag(1)
    }
  }
}
