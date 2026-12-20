import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of Up next once the run writing a practice's questions ends short of ready,
/// written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/UpNextStopRunShots`.
/// Start asks for the questions, then the run stops, or its updates are lost.
@MainActor
final class UpNextStopRunShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    let next = try StudyFixtures.study("mid-block-review-later")
    let practice = try XCTUnwrap(next.block.stops.last { $0.kind == .practice })

    for ending in [StopRunTransport.Ending.stopped, .lost] {
      let dependencies = AppDependencies.hosted(transport: StopRunTransport(ending: ending))
      let window = try show(
        NavigationStack {
          UpNextScreen(goalID: PageServer.goalID, read: next, stopKey: practice.key)
        }
        .appDependencies(dependencies)
        .environment(AppRouter())
        .zoonkStyles())
      try await waitForLayout(in: window)
      try await Task.sleep(for: .seconds(1))
      try writeRender(
        scenario: "up-next-questions-ready", named: "up-next-questions-ready", in: folder)
      try await activate(where: { $0.hasPrefix("Start") }, in: window)
      try await Task.sleep(for: .seconds(ending == .lost ? 9 : 3))
      try writeRender(
        scenario: "up-next-questions-\(ending)", named: "up-next-questions-\(ending)", in: folder)
      window.isHidden = true
    }
  }
}

/// Start answers that the practice's questions are being written by `r1`, whose events then end
/// as `ending` says.
private struct StopRunTransport: ClientTransport {
  enum Ending: String { case stopped, lost }

  let ending: Ending

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var headerFields = HTTPFields()

    switch operationID {
    case "startGoalStop":
      headerFields[.contentType] = "application/json"
      return (
        HTTPResponse(status: .accepted, headerFields: headerFields),
        HTTPBody(#"{"generationId":"r1","kind":"questions","status":"preparing"}"#)
      )
    case "streamGenerationEvents" where ending == .stopped:
      headerFields[.contentType] = "text/event-stream"
      return (
        HTTPResponse(status: .ok, headerFields: headerFields),
        HTTPBody(
          #"data: {"status":"started","step":"writeChallengeQuestions"}"# + "\n\n"
            + #"data: {"status":"error","step":"writeChallengeQuestions"}"# + "\n\n")
      )
    default:
      throw APIError.network
    }
  }
}
