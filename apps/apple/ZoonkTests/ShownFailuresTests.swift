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

  /// A screen knows only that something failed, so its report names the refusal that came just
  /// before, as Android's does, once; the feature still reads the refusal's body.
  func testTheNextShownFailureNamesTheRefusalBehindItOnce() async throws {
    let failures = FailedRequests()
    let refusal = #"{"error":{"code":"VALIDATION_ERROR","message":"Invalid"}}"#
    let body = try await answer(400, refusal, through: failures)
    var sent: [ShownFailureReport] = []
    let shown = ShownFailures(
      screen: .settings, failedRequest: { failures.take() }, send: { sent.append($0) })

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

  /// Android leaves these out, since a screen explains each, and a refusal from long before a
  /// failure isn't the one behind it.
  func testExpectedOrOldRefusalsArentNamed() async throws {
    let failures = FailedRequests()

    _ = try await answer(401, #"{"error":{"code":"UNAUTHORIZED","message":"No"}}"#, through: failures)
    XCTAssertNil(failures.take())
    _ = try await answer(404, #"{"error":{"code":"NOT_FOUND","message":"No"}}"#, through: failures)
    XCTAssertNil(failures.take())
    _ = try await answer(403, #"{"error":{"code":"PLUS_REQUIRED","message":"No"}}"#, through: failures)
    XCTAssertNil(failures.take())
    _ = try await answer(500, "Internal Server Error", through: failures)
    XCTAssertNil(failures.take(at: .now + FailedRequests.window + .seconds(1)))
  }

  /// An answer missing a field names its request and the field, and none of the answer's values.
  func testAnAnswerMissingAFieldNamesTheRequestAndTheFieldButNotALostConnection() throws {
    struct Goal: Decodable { let rebuild: String }
    struct Summary: Decodable { let goals: [Goal] }
    struct Answer: Decodable { let summary: Summary }
    let answer = Data(#"{"summary":{"goals":[{"title":"Ana's private note"}]}}"#.utf8)
    var decoding: (any Error)?
    do {
      _ = try JSONDecoder().decode(Answer.self, from: answer)
    } catch {
      decoding = error
    }
    func failure(_ underlying: any Error) -> ClientError {
      ClientError(
        operationID: "getCurrentUserSummary", operationInput: "", causeDescription: "",
        underlyingError: underlying)
    }
    let failures = FailedRequests()

    failures.heard(failure(try XCTUnwrap(decoding)))
    XCTAssertEqual(
      failures.take(),
      FailedRequest(
        operation: "getCurrentUserSummary", cause: "DecodingError",
        reason: "rebuild is missing at $.summary.goals[0]"))

    failures.heard(failure(URLError(.notConnectedToInternet)))
    XCTAssertNil(failures.take())
  }

  /// The body the feature reads after `RefusalMiddleware` hears the answer.
  private func answer(_ status: Int, _ text: String, through failures: FailedRequests) async throws
    -> String
  {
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
