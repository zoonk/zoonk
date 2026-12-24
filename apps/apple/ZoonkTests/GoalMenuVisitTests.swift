import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class GoalMenuVisitTests: XCTestCase {
  func testALessonOpenedWhileAGoalSwitchesStaysOpen() async throws {
    let menu = try await GoalMenu(in: self)
    try await menu.pick("Spanish")
    menu.router.open(.lesson(lessonId: "l1"))
    await menu.api.answerSwitch()
    try await waitForTestCondition("The goal didn't switch") {
      menu.learner.summary.value?.activeGoalID == TwoGoals.spanish
    }
    // What the menu does with the answer follows within a few turns.
    try await Task.sleep(for: .milliseconds(500))

    XCTAssertEqual(menu.router.tasks, [.lesson(lessonId: "l1")])
  }

  /// A learner who browses the courses from Plan and starts one finds its plan there afterwards.
  func testPlanDropsTheCatalogOpenedBeforeAGoalStarted() async throws {
    let menu = try await GoalMenu(in: self)
    menu.router.select(.plan)
    menu.router.open(.catalog)
    try await waitForLayout(in: menu.window)

    await menu.api.start(TwoGoals.spanish)
    await menu.learner.summary.refresh()
    menu.router.showRoot(of: .today)

    try await waitForTestCondition("Plan kept the catalog over the new goal's plan") {
      menu.router.path(for: .plan).wrappedValue.isEmpty
    }

    menu.router.select(.plan)
    // The tab could still write back the pages it had.
    try await Task.sleep(for: .milliseconds(500))
    XCTAssertTrue(menu.router.path(for: .plan).wrappedValue.isEmpty, "The catalog came back")
  }
}

@MainActor
private struct GoalMenu {
  let api = TwoGoals()
  let router = AppRouter()
  let window: UIWindow
  let learner: LearnerSummaryStore
  private let test: XCTestCase

  init(in test: XCTestCase) async throws {
    try await test.readsWhatVoiceOverReads()
    let dependencies = AppDependencies(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: OfflineTransport()),
      session: .preview(account: .planTestAccount), imageLoader: .live(),
      subscriptionStore: .live(), learnerSummaryAPI: api)
    learner = dependencies.learnerSummaryStore
    await learner.summary.load()
    window = try test.show(
      AppTabView().appDependencies(dependencies).environment(router).zoonkStyles())
    self.test = test
  }

  func pick(_ goal: String) async throws {
    try await test.activate("Biology", in: window)
    try await test.pick(goal, in: window)
    try await waitForTestCondition("The switch wasn't asked for") { await api.isAsked }
  }
}

private actor TwoGoals: LearnerSummaryAPIClient {
  static let biology = PageServer.goalID
  static let spanish = "00000000-0000-4000-8000-000000000002"

  private var active = TwoGoals.biology
  private var held: TestContinuation<Void>?

  var isAsked: Bool { held != nil }

  func start(_ goalID: String) { active = goalID }

  func answerSwitch() { held?.resume(returning: ()) }

  func switchGoal(token: String, goalID: String) async throws {
    try await withTestContinuation { held = $0 }
    active = goalID
  }

  func getSummary(token: String) async throws -> LearnerSummary {
    let one = try await OneGoalSummary(kind: .learn).getSummary(token: token)
    let spanish = LearnerGoal(
      id: Self.spanish, kind: .language, language: "en", status: .active, targetDate: nil,
      displayName: "Spanish", title: "Spanish")

    return LearnerSummary(
      activeGoalID: active, analytics: one.analytics, buddy: one.buddy, buddyName: one.buddyName,
      goals: one.goals + [spanish], identity: one.identity, level: one.level,
      nextChangeAt: one.nextChangeAt, places: one.places, readAt: one.readAt, tier: one.tier,
      timeZone: one.timeZone)
  }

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
