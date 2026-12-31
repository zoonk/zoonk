import StoreKitTest
import Testing
import XCUIAutomation

private enum UITestScenario {
  case freeSubscription
  case progress
  case progressActivityUnauthorized

  var progressJSON: String? {
    switch self {
    case .progress, .progressActivityUnauthorized:
      progressUITestSnapshotJSON
    case .freeSubscription:
      nil
    }
  }

  var progressFailure: String? {
    switch self {
    case .progressActivityUnauthorized:
      "activity-unauthorized"
    case .freeSubscription, .progress:
      nil
    }
  }
}

private let uiTestAccountJSON = """
  {
    "account": {
      "deletion": { "hasAppleAccount": false },
      "subscription": null
    },
    "user": {
      "email": "ui-test@zoonk.test",
      "id": "7846d3f5-b9c4-4ded-b283-35f70a48af86",
      "image": null,
      "name": "UI Test User",
      "username": "ui_test_user"
    }
  }
  """

/// The tests drive one app, so they run one at a time, and each closes it when it ends: XCTest waits
/// for an app left open while the next test already runs, then cuts that test's own waits short.
@Suite(.serialized)
@MainActor
struct ZoonkUITests {
  @Test func aFreeAccountOpensTheNativeSubscriptionStore() async throws {
    let app = makeApp(for: .freeSubscription)
    defer { app.terminate() }
    // On a simulator that hasn't run the app yet, StoreKit ignores a test session made before the
    // first launch and reports the products unavailable in the storefront.
    try launch(app)
    app.terminate()
    let store = try makeStoreKitSession()
    defer {
      store.clearTransactions()
      store.resetToDefaultState()
    }
    try launch(app)
    try openAccount(in: app)

    let subscription = app.buttons["Subscription"]
    try #require(subscription.waitForExistence(timeout: 5))
    subscription.tap()

    try #require(
      app.navigationBars["Subscription"].waitForExistence(timeout: 5),
      "Expected the free account to reach the native subscription screen")
    let yearly = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Yearly"))
      .firstMatch
    try #require(
      yearly.waitForExistence(timeout: 30) && yearly.label.contains("$119.00"),
      "Expected the yearly plan with the App Store's price")
    try #require(
      app.staticTexts["Subscription"].firstMatch.exists,
      "Expected the native subscription screen to show the Subscription heading")
    try #require(
      app.buttons["Restore Purchases"].waitForExistence(timeout: 5),
      "Expected a semantic App Store restore action")
    try #require(
      !app.buttons["Close"].exists,
      "Expected navigation Back to be the only way out of the pushed subscription screen")

    yearly.tap()
    app.buttons["Subscribe"].tap()
    try #require(
      await waitForPurchase(of: "com.zoonk.plus.yearly", in: store),
      "Expected Subscribe to buy the picked plan from the App Store")
  }

  @Test func theTabsAndStatisticsPassTheAccessibilityAudit() throws {
    let app = makeApp(for: .progress)
    defer { app.terminate() }
    try launch(app)

    // Learn has no fixture, so it shows the system's `ContentUnavailableView` for being
    // offline, whose title, message and button the audit finds don't follow Dynamic Type all the way.
    let offline = ["Check your connection and try again.", "Try again"]
    let practice =
      app.buttons["ToggleSideBar"].firstMatch.exists ? "Mistakes notebook" : "Practice"
    for destination in [
      (tabTitle: "Learn", screenTitle: "Learn", sizedBySystem: ["Learn didn’t load"] + offline),
      (tabTitle: "Practice", screenTitle: practice, sizedBySystem: []),
      (tabTitle: "Zu", screenTitle: "Zu", sizedBySystem: []),
      (tabTitle: "Search", screenTitle: "Search", sizedBySystem: []),
    ] {
      app.primaryNavigationItem(destination.tabTitle).tap()
      try #require(
        app.navigationBars[destination.screenTitle].firstMatch.waitForExistence(timeout: 5),
        "Expected the \(destination.screenTitle) screen to render")
      try performAccessibilityAudit(in: app, sizedBySystem: destination.sizedBySystem)
    }

    try openStatistics(in: app)
    try #require(
      statRow("Days studied", in: app).waitForExistence(timeout: 5),
      "Expected Search's Statistics row to open Statistics")
    try performAccessibilityAudit(in: app)
  }

  @Test func losingAuthenticationInStatisticsAsksToLogIn() throws {
    let app = makeApp(for: .progressActivityUnauthorized)
    defer { app.terminate() }
    try launch(app)
    try openStatistics(in: app)

    try #require(
      app.buttons["Log in"].firstMatch.waitForExistence(timeout: 5),
      "Expected authentication loss to sign the learner out, with the way to log in again")
  }

  /// On iOS 26 SwiftUI draws part of what a touch animates off the main thread, where code that
  /// expects the main one closes the app. Only a real touch on the real app gets there.
  @Test func aLessonStaysOpenAsItsAnswersAreTapped() async throws {
    let folder = URL.temporaryDirectory
    let audio = folder.appending(path: "word.wav")
    try silentUITestAudio().write(to: audio)
    let lesson = folder.appending(path: "lesson.json")
    try Data(lessonUITestJSON(audio: audio).utf8).write(to: lesson)

    let app = XCUIApplication()
    app.launchArguments = ["-ZOONK_DEBUG_LESSON", lesson.path]
    defer { app.terminate() }
    app.launch()

    func tap(_ button: String) throws {
      try #require(
        app.buttons[button].firstMatch.waitForExistence(timeout: 10),
        "Expected the lesson to offer \(button)")
      app.buttons[button].firstMatch.tap()
    }

    for word in ["door", "key", "gate"] {
      try tap(word)
      // The word starts playing while its mark still fades in.
      try await Task.sleep(for: .seconds(1))
      try #require(app.state == .runningForeground, "Tapping \(word) closed the app")
    }
    try tap("Check")
    try tap("Continue")

    try tap("Platform two")
    try tap("Check")
    try tap("Continue")

    for word in ["A", "ticket", "please"] { try tap(word) }
    try tap("Send")
    try tap("Continue")
    try #require(
      app.staticTexts["Lesson complete"].firstMatch.waitForExistence(timeout: 10),
      "Expected the lesson to finish")
  }

  private func statRow(_ name: String, in app: XCUIApplication) -> XCUIElement {
    app.buttons.matching(
      NSPredicate(format: "label == %@ OR label BEGINSWITH %@", name, "\(name),")
    ).firstMatch
  }

  /// Skips what the audit misreads:
  /// - Contrast: on the simulator it measures pixels under iOS 26's glass bars and scroll edge
  ///   effects and fails primary text on the system background.
  /// - Dynamic Type and clipping in system bars and the search field, which keep their size (a long
  ///   press shows the Large Content Viewer) and truncate to their width, and in the elements
  ///   labeled `sizedBySystem`, which another system view sizes.
  /// - In iPad's floating bar, XCUITest can't resolve the labels inside its buttons to elements.
  ///   The tabs keep their size and the goal name truncates beside them, as in a navigation bar.
  /// - Hit areas of elements that aren't controls, such as a chart's key.
  private func performAccessibilityAudit(
    in app: XCUIApplication, skipping skipped: XCUIAccessibilityAuditType = [],
    sizedBySystem labels: [String] = []
  ) throws {
    let systemSized =
      [app.navigationBars.firstMatch, app.tabBars.firstMatch, app.searchFields.firstMatch]
      + labels.map { app.descendants(matching: .any)[$0].firstMatch }
    // Frames carry floating-point noise: Zu's bar starts at y 61.99999999999999 and its account
    // button at 61.99999999999997.
    let frames = systemSized.filter(\.exists).map { $0.frame.insetBy(dx: -0.01, dy: -0.01) }

    let showsFloatingTabBar = app.buttons["ToggleSideBar"].exists

    try app.performAccessibilityAudit(for: .all.subtracting(skipped.union(.contrast))) { issue in
      guard let element = issue.element else {
        return showsFloatingTabBar && [.dynamicType, .textClipped].contains(issue.auditType)
      }

      switch issue.auditType {
      case .dynamicType, .textClipped:
        return frames.contains { $0.contains(element.frame) }
      case .hitRegion:
        return [.other, .staticText, .image].contains(element.elementType)
      default:
        return false
      }
    }
  }

  private func launch(_ app: XCUIApplication) throws {
    app.launch()

    let fixtureFailure = app.staticTexts["ui-test-fixture-failure"]
    try #require(!fixtureFailure.exists, "\(fixtureFailure.label)")
  }

  /// A shared simulator keeps the text size its last user picked, so every run sets its own.
  private func makeApp(for scenario: UITestScenario) -> XCUIApplication {
    let app = XCUIApplication()
    app.launchArguments += [
      "--ui-testing", "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryL",
    ]
    app.launchEnvironment["ZOONK_UI_TEST_ACCOUNT"] = uiTestAccountJSON
    app.launchEnvironment["ZOONK_UI_TEST_SUMMARY"] = learnerSummaryUITestJSON
    app.launchEnvironment["ZOONK_UI_TEST_BUDDY"] = buddyStatusUITestJSON

    if let progressJSON = scenario.progressJSON {
      app.launchEnvironment["ZOONK_UI_TEST_PROGRESS"] = progressJSON
    }

    if let progressFailure = scenario.progressFailure {
      app.launchEnvironment["ZOONK_UI_TEST_PROGRESS_FAILURE"] = progressFailure
    }

    return app
  }

  private func openStatistics(in app: XCUIApplication) throws {
    app.primaryNavigationItem("Search").tap()
    let statistics = app.buttons["Statistics"].firstMatch
    if !statistics.exists || !statistics.isHittable {
      app.collectionViews.containing(.button, identifier: "All stages").firstMatch.swipeUp()
    }
    try #require(statistics.waitForExistence(timeout: 5), "Expected Search to list Statistics")
    statistics.tap()
  }

  private func openAccount(in app: XCUIApplication) throws {
    let accountButton = app.buttons["Account"]
    try #require(
      accountButton.waitForExistence(timeout: 5), "Expected the account button to exist")
    accountButton.tap()
  }

  private func waitForPurchase(of productID: String, in store: SKTestSession) async throws -> Bool {
    let deadline = ContinuousClock.now + .seconds(10)

    while ContinuousClock.now < deadline {
      if store.allTransactions().contains(where: { $0.productIdentifier == productID }) {
        return true
      }

      try await Task.sleep(for: .milliseconds(200))
    }

    return false
  }

  private func makeStoreKitSession() throws -> SKTestSession {
    let configurationURL = try #require(
      #bundle.url(forResource: "Subscriptions", withExtension: "storekit"),
      "Expected the UI-test bundle to contain Subscriptions.storekit")
    let session = try SKTestSession(contentsOf: configurationURL)
    session.resetToDefaultState()
    session.clearTransactions()
    session.disableDialogs = true
    return session
  }
}

extension XCUIApplication {
  @MainActor
  fileprivate func primaryNavigationItem(_ title: String) -> XCUIElement {
    // A sidebar item with a badge reads its count after its title.
    let sidebarItem = collectionViews.cells.matching(
      NSPredicate(format: "label == %@ OR label BEGINSWITH %@", title, "\(title), ")
    ).firstMatch
    return sidebarItem.exists ? sidebarItem : buttons[title].firstMatch
  }
}
