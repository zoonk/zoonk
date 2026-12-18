import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

final class MockResultChangeTests: XCTestCase {
  func testDecodesTheOverallAndAreaScoreScales() throws {
    let scale = MockResult.IRT.Scale(max: 1000, min: 0)
    let score = #"{"high":680,"low":610,"scale":{"max":1000,"min":0},"score":645}"#
    let area = """
      {"correct":2,"name":"Mathematics","score":\(score),
       "colorKey":"math","secondsPerQuestion":60,"targetSecondsPerQuestion":null,"total":3}
      """
    let decoder = JSONDecoder()

    XCTAssertEqual(try decoder.decode(MockResult.IRT.self, from: Data(score.utf8)).scale, scale)
    XCTAssertEqual(
      try decoder.decode(MockResult.Area.self, from: Data(area.utf8)).score?.scale, scale)
  }

  @MainActor
  func testSharesTheNamedAttachmentWithoutLosingFieldsOrReformatting() async throws {
    let transport = MockAttachment()
    let clients = APIClientFactory(
      baseURL: URL(string: "https://api.zoonk.test")!, transport: transport)
    let file = try await ExamAPI(clients: clients).exportMock(token: "test", blockId: "exam")
    XCTAssertEqual(file.url.lastPathComponent, transport.name)
    XCTAssertEqual(try Data(contentsOf: file.url), transport.bytes)
  }
}

private struct MockAttachment: ClientTransport {
  let name = "zoonk-enem-mock-2-2026-12-18.md"
  let bytes = Data("# Simulado 2 · ENEM\n\n### Questão 4 · Errada · Em dúvida\n".utf8)

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    XCTAssertEqual(request.method, .get)
    XCTAssertEqual(request.path, "/mocks/exam/export")
    XCTAssertEqual(request.headerFields[.authorization], "Bearer test")
    return (
      HTTPResponse(
        status: .ok,
        headerFields: [
          .contentType: "text/markdown; charset=utf-8",
          .contentDisposition: "attachment; filename=\"\(name)\"",
        ]), HTTPBody(bytes)
    )
  }
}
