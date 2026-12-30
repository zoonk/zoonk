import Foundation
import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

@MainActor
final class SkillTestTests: XCTestCase {
  func testPausedTestOnlyHasTimeAfterItResumesAndUsesTheServersClock() async throws {
    let paused = try await sitting(stage: "paused", due: "null")
    XCTAssertNil(paused.deadline)
    XCTAssertEqual(paused.secondsLeft, 480)

    let resumed = try await sitting(stage: "question", due: #""2026-02-03T11:08:00.000Z""#)
    let deadline = try XCTUnwrap(resumed.deadline)
    XCTAssertEqual(deadline.timeIntervalSinceNow, 480, accuracy: 1)
  }

  func testEachCompleteAnswerSurvivesTheSkillTestWireFormat() throws {
    for answer: PracticeAnswer in [
      .choice(2), .number(9), .order([2, 0, 1]), .matches([1, 0]), .text("basil"), .dontKnow,
    ] {
      let input = Components.Schemas.SkillTestAnswer(
        answer: try PracticeJSON.recode(answer), durationMs: 120, itemId: "q")
      XCTAssertEqual(try PracticeJSON.recode(input.answer, as: PracticeAnswer.self), answer)
    }
  }

  func testPageRefusalsStillReachTheFormAndTheSession() async throws {
    for (status, code, expected) in [
      (422, "CODE_WRONG", PageIssue.wrongCode), (409, "PAGE_FULL", .full),
      (410, "CODE_EXPIRED", .expired), (429, "RATE_LIMIT", .limited),
    ] {
      let client = APIClientFactory.test(
        ContractServer(
          json: Data(#"{"error":{"code":"\#(code)","message":"No"}}"#.utf8), status: status))
      do {
        _ = try await PageEdit.removeRole("id").send(client, token: "t")
        XCTFail("Accepted a refused edit")
      } catch let error as PageIssue { XCTAssertEqual(error, expected) }
    }
    let unauthenticated = APIClientFactory.test(ContractServer(json: Data(), status: 401))
    do {
      _ = try await PageEdit.removePhoto.send(unauthenticated, token: "t")
      XCTFail("Saved with an expired session")
    } catch let error as APIError { XCTAssertEqual(error, .unauthorized) }
  }

  func testACallWhereNobodyWasHeardGoesBackToTheCallInsteadOfFailing() async throws {
    let speaking = json(stage: "speaking", due: #""2026-02-03T11:08:00.000Z""#)
    let store = SkillTestStore(
      clients: .test(RefusingServer(refused: "submitSkillTestTalk", json: speaking)),
      cache: AppCache(session: .preview(account: .planTestAccount)))
    let next = await store.send(.talk, id: "a")
    XCTAssertEqual(next?.sitting.stage, .speaking)
  }

  private func sitting(stage: String, due: String) async throws -> SkillSitting {
    try await APIClientFactory.test(
      ContractServer(json: Data(json(stage: stage, due: due).utf8), status: 200)
    ).skillTest("a", token: "t")
  }

  private func json(stage: String, due: String) -> String {
    """
    {"id":"a","stage":"\(stage)","now":"2026-02-03T11:00:00.000Z","dueAt":\(due),"secondsLeft":480,
    "target":{"kind":"course","courseId":"c","courseLevel":"advanced"},"title":"Bread making",
    "answered":1,"total":24,"conversation":null,"profileSkillId":null,"writing":null,"result":null,"next":null}
    """
  }
}

private struct RefusingServer: ClientTransport {
  let refused: String
  let json: String

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    operationID == refused
      ? jsonResponse(
        #"{"error":{"code":"VALIDATION_ERROR","message":"No"}}"#, status: .unprocessableContent)
      : jsonResponse(json)
  }
}
