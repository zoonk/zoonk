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

  /// Of two requests that failed together, either could be behind what the learner saw, so the
  /// report lists both and names neither.
  func testOfSeveralFailedRequestsNoneIsNamed() async throws {
    let failures = FailedRequests()
    _ = try await answer(400, "Bad Request", through: failures)
    _ = try await answer(
      500, "Internal Server Error", operation: "getCurrentUserSummary", through: failures)
    var sent: [ShownFailureReport] = []

    ShownFailures(failedRequests: { failures.take() }, send: { sent.append($0) }).report(.change)

    XCTAssertEqual(sent.map(\.requests.count), [2])
    XCTAssertEqual(sent.map(\.request), [nil])
  }

  /// Android leaves these out, since a screen explains each, and a refusal from before a failure
  /// showed isn't the one behind it.
  func testExpectedOrOldRefusalsArentNamed() async throws {
    let failures = FailedRequests()

    for (status, code) in [(401, "UNAUTHORIZED"), (404, "NOT_FOUND"), (403, "PLUS_REQUIRED")] {
      _ = try await answer(
        status, #"{"error":{"code":"\#(code)","message":"No"}}"#, through: failures)
      XCTAssertEqual(failures.take(), [], code)
    }

    _ = try await answer(500, "Internal Server Error", through: failures)
    XCTAssertEqual(failures.take(at: .now + FailedRequests.window + .seconds(1)), [])
  }

  /// An answer missing a field names its request and the field, a value the app doesn't know
  /// names where it was and not the value, and a refusal the app couldn't read keeps its status.
  func testAnUnreadableAnswerNamesWhereButNoneOfItsValues() async throws {
    struct Goal: Decodable {
      enum Kind: String, Decodable { case course }
      let rebuild: String?
      let kind: Kind?
    }
    struct Answer: Decodable { let goals: [Goal] }
    func failure(_ answer: String, status: HTTPResponse.Status = .ok) -> ClientError {
      var decoding: any Error = URLError(.unknown)
      XCTAssertThrowsError(try JSONDecoder().decode(Answer.self, from: Data(answer.utf8))) {
        decoding = $0
      }
      return ClientError(
        operationID: "getCurrentUserSummary", operationInput: "",
        response: HTTPResponse(status: status), causeDescription: "", underlyingError: decoding)
    }
    let failures = FailedRequests()

    failures.heard(failure(#"{"title":"Ana's private note"}"#))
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
        FailedRequest(
          operation: "getCurrentUserSummary", cause: "DecodingError",
          reason: "an unreadable value at $.goals[0].kind"),
        FailedRequest(
          operation: "updateCurrentUserLearningProfile", status: 500, cause: "DecodingError",
          reason: "an unreadable value at $"),
      ])
    failures.heard(failure(#"{"title":"Ana's private note"}"#))
    XCTAssertEqual(failures.take().map(\.reason), ["goals is missing at $"])
  }

  /// The body the feature reads after `RefusalMiddleware` hears the answer.
  private func answer(
    _ status: Int, _ text: String, operation: String = "updateCurrentUserLearningProfile",
    through failures: FailedRequests
  ) async throws -> String {
    let (_, body) = try await RefusalMiddleware(failures: failures).intercept(
      HTTPRequest(method: .patch, scheme: nil, authority: nil, path: "/v1/me/learning-profile"),
      body: nil, baseURL: URL(string: "https://api.zoonk.test")!, operationID: operation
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
