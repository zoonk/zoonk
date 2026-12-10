import XCTest

@testable import Zoonk

@MainActor
final class ShownFailuresTests: XCTestCase {
  func testAFailureShownOfflineIsntReported() {
    var sent: [ShownFailureReport] = []
    let failures = ShownFailures(
      screen: .plan, isOnline: { false }, send: { sent.append($0) })

    failures.report(.line)

    XCTAssertEqual(sent, [])
  }

  /// Main's `reportShownFailure`, so web's and the app's issues for a screen sit side by side.
  func testAFailureShownOnlineIsReportedOnceAsMainReportsIt() {
    var sent: [ShownFailureReport] = []
    let failures = ShownFailures(
      screen: .plan, isOnline: { true }, send: { sent.append($0) })

    failures.report(.change)

    XCTAssertEqual(
      sent,
      [
        ShownFailureReport(
          message: "A learner was shown: a change that didn't save",
          fingerprint: ["shown-failure", "a change that didn't save", "plan"],
          route: "/plan")
      ])
  }

  /// Android's `accountFailure` names: one issue per failure across both apps.
  func testAccountFailuresOnOurSideAreReportedAsAndroidNamesThem() {
    XCTAssertEqual(AccountFailure.signIn.shown?.rawValue, "a sign-in that didn't go through")
    XCTAssertEqual(AccountFailure.accountDeletion.shown?.rawValue, "a change that didn't save")
    XCTAssertEqual(AccountFailure.emailCodeDelivery.shown?.rawValue, "a change that didn't save")
    XCTAssertNil(AccountFailure.network.shown)
    XCTAssertNil(AccountFailure.invalidCode.shown)
  }
}
