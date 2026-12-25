import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

@MainActor
final class GoalContentStoreTests: XCTestCase {
  func testAPracticeAnsweredAfterItsLearnerLeftChangesNothing() async throws {
    let transport = HeldPracticeTransport()
    let cache = AppCache(session: .preview(account: .planTestAccount))
    let store = GoalContentStore(
      api: GoalContentAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: transport)),
      cache: cache)

    let practicing = Task { await store.practice(goalId: "g1", areaId: "c1") }
    try await transport.held.waitUntilHeld()
    await cache.session.expire(try XCTUnwrap(cache.session.authenticatedSession))
    transport.held.release()
    let result = await practicing.value

    guard case .obsolete = result else {
      return XCTFail("the next learner's chapter must not show the last one's practice")
    }
  }

  func testACancelledPracticeChangesNothing() async throws {
    let transport = HeldPracticeTransport()
    let store = GoalContentStore(
      api: GoalContentAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: transport)),
      cache: AppCache(session: .preview(account: .planTestAccount)))

    let practicing = Task { await store.practice(goalId: "g1", areaId: "c1") }
    try await transport.held.waitUntilHeld()
    practicing.cancel()
    transport.held.release()
    let result = await practicing.value

    guard case .obsolete = result else {
      return XCTFail("a chapter the learner left must not open its practice")
    }
  }

  private static let baseURL = URL(string: "https://api.zoonk.test")!
}

private actor HeldPracticeTransport: ClientTransport {
  let held = HeldReply()

  func send(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    try await held.wait()

    return (
      HTTPResponse(status: .conflict, headerFields: [.contentType: "application/json"]),
      HTTPBody(#"{"error":{"code":"EXTRA_TIME_UNAVAILABLE","message":"No more time today"}}"#)
    )
  }
}
