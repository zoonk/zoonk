import Foundation
import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

@MainActor
final class ContentWritingTests: XCTestCase {
  func testDecodesThePlanRoleOfAWeeklyConversationIntro() throws {
    let payload = """
      {"challenge":null,"character":{"name":"Linda","place":"Toronto","role":"Landlord"},
      "exam":null,"examTask":null,"kind":"practice","level":"A2","minutes":2,"objectives":[],
      "situation":"Call about a flat","targetLanguage":"en","title":"Renting a flat",
      "weeklyActivity":"conversation"}
      """

    let intro = try JSONDecoder().decode(
      Components.Schemas.LanguageConversationIntro.self, from: Data(payload.utf8))

    XCTAssertEqual(intro.kind, .practice)
    XCTAssertEqual(intro.weeklyActivity, .conversation)
  }

  func testFinishingPreparationDoesNotCreateOrConnectACall() async throws {
    let transport = ContentWritingTransport(
      run: "run-1",
      events: [
        "run-1": #"data: {"entityId":"run-2","status":"started","step":"joinRunningCall"}"#,
        "run-2": #"data: {"status":"completed","step":"callReady"}"#,
      ])
    let ready = try await LiveCallAPI(clients: clients(transport)).prepare(
      Self.checkpoint, token: "learner-token")
    guard case .done = ready else { return XCTFail("the preview is ready to read") }
    let requests = await transport.requests
    XCTAssertEqual(
      requests, ["prepareCall", "streamGenerationEvents run-1", "streamGenerationEvents run-2"])
  }

  func testASetupLessonIsChosenAgainOnceItsRunEnds() async throws {
    let transport = ContentWritingTransport(
      events: [
        "run-1": #"data: {"status":"started","step":"writeSetupLessons"}"# + "\n\n"
          + #"data: {"status":"completed","step":"setupLessonsReady"}"#
      ])
    var answers: [Written<String>] = [.writing(generationID: "run-1"), .done("applied")]

    let chosen = try await clients(transport).sendOnceWritten(token: "learner-token") {
    } _: {
      answers.removeFirst()
    }

    XCTAssertEqual(chosen, "applied")
    XCTAssertTrue(answers.isEmpty)
  }

  private static let checkpoint = CallSource.checkpoint(blockId: "block-1").preparation

  private func clients(_ transport: ContentWritingTransport) throws -> APIClientFactory {
    APIClientFactory(
      baseURL: try XCTUnwrap(URL(string: "https://api.zoonk.test")), transport: transport)
  }
}

private actor ContentWritingTransport: ClientTransport {
  private let run: String?
  private let events: [String: String]
  private(set) var requests: [String] = []

  init(run: String? = nil, events: [String: String]) {
    self.run = run
    self.events = events
  }

  func send(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var headerFields = HTTPFields()

    switch operationID {
    case "prepareCall":
      requests.append(operationID)
      headerFields[.contentType] = "application/json"

      let run = try XCTUnwrap(run)
      headerFields[HTTPField.Name("Location")!] = "/v1/generations/\(run)"
      return (
        HTTPResponse(status: .accepted, headerFields: headerFields),
        HTTPBody(#"{"generationId":"\#(run)","status":"generating"}"#)
      )
    case "streamGenerationEvents":
      let run = request.path?.split(separator: "/").dropLast().last.map(String.init) ?? ""
      requests.append("\(operationID) \(run)")
      headerFields[.contentType] = "text/event-stream"
      return (
        HTTPResponse(status: .ok, headerFields: headerFields),
        HTTPBody((events[run] ?? "") + "\n\n")
      )
    default:
      XCTAssertEqual(operationID, "getGeneration")
      headerFields[.contentType] = "application/json"
      return (
        HTTPResponse(status: .ok, headerFields: headerFields),
        HTTPBody(#"{"id":"run","status":"completed"}"#)
      )
    }
  }
}
