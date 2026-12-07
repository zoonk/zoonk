import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import Synchronization
import XCTest

@testable import Zoonk

/// A finished task of a running mock sends the learner to the mock only while a read made on this
/// visit says the mock still runs: one read earlier may predate the mock's end.
@MainActor
final class RunningMockRedirectTests: XCTestCase {
  func testATaskReadWhileItsMockRanOpensItsResultOnceTheMockEnded() async throws {
    let transport = TaskTransport(mockRuns: [true, false])
    let dependencies = AppDependencies.hosted(transport: transport)
    let conversation = dependencies.voice.conversation(id: TaskTransport.taskId)
    await conversation.load()
    let router = try openTask(with: dependencies)

    try await waitForTestCondition("The task was never read again") {
      transport.reads == 2 && conversation.value?.runningMockId == nil
    }
    try await Task.sleep(for: .milliseconds(100))

    XCTAssertEqual(router.tasks, [])
  }

  func testATaskWhoseMockStillRunsOpensTheMock() async throws {
    let transport = TaskTransport(mockRuns: [true, true])
    let dependencies = AppDependencies.hosted(transport: transport)
    await dependencies.voice.conversation(id: TaskTransport.taskId).load()
    let router = try openTask(with: dependencies)

    try await waitForTestCondition("The mock never opened") {
      router.tasks == [.mock(blockId: TaskTransport.mockId)]
    }
    XCTAssertEqual(transport.reads, 2)
  }

  private func openTask(with dependencies: AppDependencies) throws -> AppRouter {
    let router = AppRouter()
    try show(
      ConversationScreen(conversationId: TaskTransport.taskId)
        .appDependencies(dependencies)
        .environment(router)
        .zoonkStyles())
    return router
  }
}

/// Answers each read of one exam task: the task of a mock still running (no result yet), or the
/// graded task once the mock has ended, in the order given.
private final class TaskTransport: ClientTransport, Sendable {
  static let taskId = "44444444-1111-4111-8111-111111111111"
  static let mockId = "55555555-1111-4111-8111-111111111111"

  private let mockRuns: [Bool]
  private let count = Mutex(0)

  init(mockRuns: [Bool]) {
    self.mockRuns = mockRuns
  }

  var reads: Int { count.withLock { $0 } }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard operationID == "getLanguageConversation" else {
      throw URLError(.notConnectedToInternet)
    }

    let read = count.withLock { count in
      count += 1
      return count
    }
    let running = mockRuns[min(read, mockRuns.count) - 1]

    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
      HTTPBody(try Self.task(running: running))
    )
  }

  private static func task(running: Bool) throws -> Data {
    var task = try XCTUnwrap(
      JSONSerialization.jsonObject(with: Data(CallFixtures.examTask.utf8)) as? [String: Any])

    if running {
      task["result"] = NSNull()
      task["runningMockId"] = mockId
    }

    return try JSONSerialization.data(withJSONObject: task)
  }
}
