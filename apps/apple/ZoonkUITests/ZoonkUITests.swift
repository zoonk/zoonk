import StoreKitTest
import UIKit
import XCTest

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

final class ZoonkUITests: XCTestCase {
  private var storeKitSession: SKTestSession?

  override func tearDown() {
    storeKitSession?.clearTransactions()
    storeKitSession?.resetToDefaultState()
    storeKitSession = nil
    super.tearDown()
  }

  @MainActor
  func testFreeAccountOpensNativeSubscriptionStore() throws {
    continueAfterFailure = false

    let app = makeApp(for: .freeSubscription)
    addTeardownBlock {
      app.terminate()
    }
    // On a simulator that hasn't run the app yet, StoreKit ignores a test session made before the
    // first launch and reports the products unavailable in the storefront.
    launch(app)
    app.terminate()
    storeKitSession = try makeStoreKitSession()
    launch(app)
    openAccount(in: app)

    let subscription = app.buttons["Subscription"]
    XCTAssertTrue(subscription.waitForExistence(timeout: 5))
    subscription.tap()

    XCTAssertTrue(
      app.navigationBars["Subscription"].waitForExistence(timeout: 5),
      "Expected the free account to reach the native subscription screen")
    XCTAssertTrue(
      app.staticTexts["Plus Monthly"].waitForExistence(timeout: 30),
      "Expected StoreKit to load the localized monthly subscription")
    XCTAssertTrue(
      app.staticTexts["Subscription"].firstMatch.exists,
      "Expected the native subscription screen to show the Subscription heading")
    XCTAssertTrue(
      app.staticTexts["Plus"].firstMatch.exists,
      "Expected the subscription screen to use main's Plus offer")
    XCTAssertTrue(
      app.staticTexts["Plus Yearly"].waitForExistence(timeout: 5),
      "Expected StoreKit to load the localized yearly subscription")
    XCTAssertTrue(
      app.buttons["Restore Purchases"].waitForExistence(timeout: 5),
      "Expected a semantic App Store restore action")
    XCTAssertFalse(
      app.buttons["Close"].exists,
      "Expected navigation Back to be the only way out of the pushed subscription screen")

    let store = try XCTUnwrap(storeKitSession)
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Plus Yearly")).firstMatch.tap()
    app.buttons["Subscribe"].tap()
    let purchase = XCTNSPredicateExpectation(
      predicate: NSPredicate { _, _ in
        store.allTransactions().contains { $0.productIdentifier == "com.zoonk.plus.yearly" }
      }, object: nil)
    XCTAssertEqual(
      XCTWaiter().wait(for: [purchase], timeout: 10), .completed,
      "Expected Subscribe to buy the picked plan from the App Store")
  }

  @MainActor
  func testTabsAndStatisticsPassTheAccessibilityAudit() throws {
    continueAfterFailure = false

    let app = makeApp(for: .progress)
    launch(app)

    // Today and Plan have no fixtures, so they show the system's `ContentUnavailableView` for being
    // offline, whose title, message and button the audit finds don't follow Dynamic Type all the way.
    let offline = ["Check your connection and try again.", "Try again"]
    for destination in [
      (tabTitle: "Today", screenTitle: "Today", sizedBySystem: ["Today didn't load"] + offline),
      (tabTitle: "Plan", screenTitle: "Plan", sizedBySystem: ["Couldn't load your plan"] + offline),
      (tabTitle: "Zu", screenTitle: "Zu", sizedBySystem: []),
      (tabTitle: "Search", screenTitle: "Search", sizedBySystem: []),
    ] {
      app.primaryNavigationItem(destination.tabTitle).tap()
      XCTAssertTrue(
        app.navigationBars[destination.screenTitle].firstMatch.waitForExistence(timeout: 5),
        "Expected the \(destination.screenTitle) screen to render")
      try performAccessibilityAudit(in: app, sizedBySystem: destination.sizedBySystem)
    }

    openStatistics(in: app)
    XCTAssertTrue(
      statRow("Days studied", in: app).waitForExistence(timeout: 5),
      "Expected Search's Statistics row to open Statistics")
    try performAccessibilityAudit(in: app)
  }

  @MainActor
  func testStatisticsAuthenticationLossAsksToLogIn() {
    continueAfterFailure = false

    let app = makeApp(for: .progressActivityUnauthorized)
    launch(app)
    openStatistics(in: app)

    XCTAssertTrue(
      app.buttons["Log in"].firstMatch.waitForExistence(timeout: 5),
      "Expected authentication loss to sign the learner out, with the way to log in again")
  }

  @MainActor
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
  /// - Dynamic Type in labels no element covers, when the window shows iPad's floating tab bar: its
  ///   tab names are labels inside its buttons, which XCUITest can't find, and keep their size as
  ///   the iPhone's tab bar does.
  /// - Hit areas of elements that aren't controls, such as a chart's key.
  @MainActor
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
        return showsFloatingTabBar && issue.auditType == .dynamicType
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

  @MainActor
  private func launch(_ app: XCUIApplication) {
    app.launch()

    let fixtureFailure = app.staticTexts["ui-test-fixture-failure"]
    if fixtureFailure.exists {
      continueAfterFailure = false
      XCTFail(fixtureFailure.label)
    }
  }

  /// A shared simulator keeps the text size its last user picked, so every run sets its own.
  @MainActor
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

  @MainActor
  private func openStatistics(in app: XCUIApplication) {
    app.primaryNavigationItem("Search").tap()
    let statistics = app.buttons["Statistics"].firstMatch
    XCTAssertTrue(statistics.waitForExistence(timeout: 5), "Expected Search to list Statistics")
    statistics.tap()
  }

  @MainActor
  private func openAccount(in app: XCUIApplication) {
    let accountButton = app.buttons["Account"]
    XCTAssertTrue(
      accountButton.waitForExistence(timeout: 5), "Expected the account button to exist")
    accountButton.tap()
  }

  private func makeStoreKitSession() throws -> SKTestSession {
    let configurationURL = try XCTUnwrap(
      Bundle(for: ZoonkUITests.self).url(
        forResource: "Subscriptions", withExtension: "storekit"),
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
