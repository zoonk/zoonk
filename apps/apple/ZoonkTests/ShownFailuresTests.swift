import HTTPTypes
import OpenAPIRuntime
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

  /// The feature still reads the refusal's code, which decides what the learner is told.
  func testTheNextShownFailureNamesTheRefusalBehindItOnce() async throws {
    let failures = FailedRequests()
    let refusal = #"{"error":{"code":"VALIDATION_ERROR","message":"Invalid"}}"#
    let body = try await answer(400, refusal, through: failures)
    var sent: [ShownFailureReport] = []
    let shown = ShownFailures(
      screen: .settings, failedRequests: { failures.take() }, send: { sent.append($0) })

    shown.report(.change)
    shown.report(.change)

    XCTAssertEqual(body, refusal)
    XCTAssertEqual(
      sent.map(\.request),
      [
        FailedRequest(
          operation: "updateCurrentUserLearningProfile", status: 400, code: "VALIDATION_ERROR"),
        nil,
      ])
  }

  /// What a learner wrote can be in an answer, and never reaches the report.
  func testAnUnreadableAnswerNamesWhereButNoneOfItsValues() async throws {
    struct Goal: Decodable {
      enum Kind: String, Decodable { case course }
      let rebuild: String?
      let kind: Kind?
    }
    struct Answer: Decodable { let goals: [Goal] }
    func failure(_ answer: String) -> ClientError {
      var decoding: any Error = URLError(.unknown)
      XCTAssertThrowsError(try JSONDecoder().decode(Answer.self, from: Data(answer.utf8))) {
        decoding = $0
      }
      return ClientError(
        operationID: "getCurrentUserSummary", operationInput: "",
        response: HTTPResponse(status: .ok), causeDescription: "", underlyingError: decoding)
    }
    let failures = FailedRequests()

    failures.heard(failure(#"{"goals":[{"kind":"Ana's private note"}]}"#))
    _ = try await answer(500, "Internal Server Error", through: failures)
    failures.heard(
      ClientError(
        operationID: "updateCurrentUserLearningProfile", operationInput: "",
        response: HTTPResponse(status: .internalServerError), causeDescription: "",
        underlyingError: DecodingError.dataCorrupted(.init(codingPath: [], debugDescription: ""))))
    failures.heard(
      ClientError(
        operationID: "listGoals", operationInput: "", causeDescription: "",
        underlyingError: URLError(.notConnectedToInternet)))

    XCTAssertEqual(
      failures.take(),
      [
        FailedRequest(operation: "getCurrentUserSummary", cause: "UnsupportedAPIEnum"),
        FailedRequest(
          operation: "updateCurrentUserLearningProfile", status: 500, cause: "DecodingError"),
      ])
    failures.heard(failure(#"{"title":"Ana's private note"}"#))
    XCTAssertEqual(failures.take().map(\.reason), ["missing goals"])
  }

  func testARefusedPasskeyAlwaysSaysWhyInWordsWeKnow() {
    func reason(
      _ userInfo: [String: Any], inGuidedAccess: Bool = false, hasPasscode: Bool = true
    ) -> String {
      PasskeyRefusal.reason(
        for: NSError(
          domain: "com.apple.AuthenticationServices.AuthorizationError", code: 1004,
          userInfo: userInfo),
        inGuidedAccess: inGuidedAccess, hasPasscode: hasPasscode)
    }
    let unknown = "ana@example.com has no passkey"

    XCTAssertEqual(
      reason([
        NSLocalizedFailureReasonErrorKey:
          "Unable to verify webcredentials association of T.com.zoonk with domain api.zoonk.com. Please try again in a few seconds."
      ]), "Unable to verify webcredentials association")
    XCTAssertEqual(reason([NSLocalizedFailureReasonErrorKey: unknown]), "unrecognized")
    XCTAssertEqual(reason([:]), "no reason given")
    XCTAssertEqual(
      reason(
        [
          NSUnderlyingErrorKey: NSError(
            domain: "AuthorizationError", code: 17, userInfo: [NSLocalizedDescriptionKey: unknown])
        ], inGuidedAccess: true, hasPasscode: false),
      "no reason given, AuthorizationError 17, in Guided Access, no passcode")
  }

  private func answer(
    _ status: Int, _ text: String, through failures: FailedRequests
  ) async throws -> String {
    let (_, body) = try await RefusalMiddleware(failures: failures).intercept(
      HTTPRequest(method: .patch, scheme: nil, authority: nil, path: "/v1/me/learning-profile"),
      body: nil, baseURL: URL(string: "https://api.zoonk.test")!,
      operationID: "updateCurrentUserLearningProfile"
    ) { _, _, _ in
      (HTTPResponse(status: .init(code: status)), HTTPBody(text))
    }

    return try await String(collecting: XCTUnwrap(body), upTo: .max)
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
