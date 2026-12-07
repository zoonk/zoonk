import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

/// A question the allowance refuses is refused when it's asked, the way an answer is: the
/// conversation shows the same limit for either.
final class TutorAPITests: XCTestCase {
  func testAskingAndAnsweringReadARefusalAlike() async {
    let refusals: [(status: Int, json: String, failure: TutorFailure)] = [
      (
        402,
        #"{"error":{"code":"USAGE_LIMIT_REACHED","message":"Limit","details":{"limit":{"period":"day","tier":"free"}}}}"#,
        .limit(.limitReached(period: .day, tier: .free))
      ),
      (403, #"{"error":{"code":"SIGN_UP_REQUIRED","message":"Sign up"}}"#, .signUpRequired),
      (
        429,
        #"{"error":{"code":"USAGE_LIMIT_REACHED","message":"Limit","details":{"limit":{"period":"day","tier":"plus"}}}}"#,
        .limit(.limitReached(period: .day, tier: .plus))
      ),
    ]

    for refusal in refusals {
      let api = refusingAPI(status: refusal.status, json: refusal.json)

      let asking = await askFailure(api)
      let answering = await answerFailure(api)

      XCTAssertEqual(asking, refusal.failure, "asking, \(refusal.status)")
      XCTAssertEqual(answering, refusal.failure, "answering, \(refusal.status)")
    }
  }

  func testASlowDownLiftsOnceItsBreakIsOver() async throws {
    let api = refusingAPI(
      status: 429,
      json: #"{"error":{"code":"SLOW_DOWN","message":"Wait","details":{"retryAfterSeconds":30}}}"#)
    let asked = Date.now

    let failure = await askFailure(api)

    guard case .slowDown(let until) = failure else {
      return XCTFail("Expected a short break, got \(String(describing: failure))")
    }

    XCTAssertEqual(until.timeIntervalSince(asked), 30, accuracy: 5)
    XCTAssertFalse(try XCTUnwrap(failure).isLifted(at: until.addingTimeInterval(-1)))
    XCTAssertTrue(try XCTUnwrap(failure).isLifted(at: until))
  }

  /// The question may have been saved before the error, so the conversation asks it again with the
  /// same request id rather than as a new question.
  func testAServerErrorWhileAskingLeavesTheQuestionToAskAgain() async {
    let api = refusingAPI(status: 500, json: #"{"error":{"code":"INTERNAL","message":"Oops"}}"#)

    do {
      _ = try await api.ask(
        .plan(goalId: "goal", conversationId: "conversation"), question: "Why?", suggestion: nil,
        requestId: "request", token: "token")
      XCTFail("Expected the ask to fail")
    } catch {
      XCTAssertEqual(error as? APIError, .unavailable)
    }
  }

  /// A finished call keeps its own thread on its own route, and what's asked there reads as about
  /// the call, never as about the plan.
  func testACallsQuestionsGoToItsOwnThreadAndReadAsAboutTheCall() async throws {
    let callId = "11111111-1111-4111-8111-111111111111"
    let transport = CallThreadTransport()
    let api = TutorAPI(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: transport))
    let scope = TutorScope.call(callId: callId, topic: .call, goalId: "goal", suggestions: [])

    let page = try await api.thread(scope, cursor: nil, token: "token")
    let asked = try await api.ask(
      scope, question: "Why?", suggestion: nil, requestId: "request", token: "token")

    XCTAssertEqual(page.turns.map(\.about), [.call])
    XCTAssertEqual(asked.turn.about, .call)
    XCTAssertEqual(
      transport.requests.map(\.operationID),
      ["getLanguageConversationQuestionThread", "createLanguageConversationQuestion"])
    let route = "/language-conversations/\(callId)/questions"
    XCTAssertTrue(transport.requests.allSatisfy { $0.path.hasPrefix(route) })
    XCTAssertEqual(transport.requests.last?.contextKind, "call")
  }

  private func refusingAPI(status: Int, json: String) -> TutorAPI {
    TutorAPI(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!,
        transport: RefusingTransport(status: .init(code: status), json: json)))
  }

  private func askFailure(_ api: TutorAPI) async -> TutorFailure? {
    do {
      _ = try await api.ask(
        .plan(goalId: "goal", conversationId: "conversation"), question: "Why?", suggestion: nil,
        requestId: "request", token: "token")
      return nil
    } catch {
      return error as? TutorFailure
    }
  }

  private func answerFailure(_ api: TutorAPI) async -> TutorFailure? {
    do {
      for try await _ in api.answer(questionId: "question", token: "token") {}
      return nil
    } catch {
      return error as? TutorFailure
    }
  }
}

private struct RefusingTransport: ClientTransport {
  let status: HTTPResponse.Status
  let json: String

  func send(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    (
      HTTPResponse(status: status, headerFields: [.contentType: "application/json"]),
      HTTPBody(json)
    )
  }
}

/// Answers a call's thread and a question asked about it, and keeps what was asked.
private final class CallThreadTransport: ClientTransport, @unchecked Sendable {
  struct Request {
    let operationID: String
    let path: String
    let contextKind: String?
  }

  private let lock = NSLock()
  private var recorded: [Request] = []

  var requests: [Request] {
    lock.withLock { recorded }
  }

  func send(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var contextKind: String?

    if let body {
      let data = try await Data(collecting: body, upTo: 1 << 16)
      let sent = try JSONSerialization.jsonObject(with: data) as? [String: Any]
      contextKind = (sent?["context"] as? [String: Any])?["kind"] as? String
    }

    lock.withLock {
      recorded.append(
        Request(operationID: operationID, path: request.path ?? "", contextKind: contextKind))
    }

    let isAsk = request.method == .post
    return (
      HTTPResponse(
        status: isAsk ? .created : .ok, headerFields: [.contentType: "application/json"]),
      HTTPBody(isAsk ? "{\(Self.question),\"missionMoment\":null}" : Self.thread)
    )
  }

  private static let question = """
    "answer":null,"context":{"kind":"call"},"createdAt":"2026-12-05T10:00:00.000Z",\
    "id":"33333333-3333-4333-8333-333333333333","planChange":null,"question":"Why?",\
    "status":"pending","toolOffer":null,"updatedAt":"2026-12-05T10:00:00.000Z"
    """

  private static let thread = """
    {"hasMore":false,"id":"22222222-2222-4222-8222-222222222222","lessonId":null,\
    "nextCursor":null,"questions":[{\(question)}]}
    """
}
