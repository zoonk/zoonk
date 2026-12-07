import Foundation
import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

final class BaseMapStoreTests: XCTestCase {
  private var directory: URL!

  override func setUp() {
    directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
  }

  override func tearDown() {
    try? FileManager.default.removeItem(at: directory)
  }

  func testASavedDrawingIsAskedForByItsETagAndKeptOffline() async throws {
    let server = BaseMapServer()
    let api = BaseMapAPI(clients: clients(server), directory: directory)

    let first = try await api.getBaseMap(id: "brazil-regions")
    await server.answer(.notModified)
    let unchanged = try await api.getBaseMap(id: "brazil-regions")
    await server.answer(.offline)
    let offline = try await api.getBaseMap(id: "brazil-regions")

    XCTAssertEqual(first.regions.map(\.id), ["BR-N"])
    XCTAssertEqual(unchanged, first)
    XCTAssertEqual(offline, first)
    let asked = await server.etags
    XCTAssertEqual(asked, [nil, #""v1""#, #""v1""#])
  }

  func testWithoutASavedDrawingAFailedLoadFails() async {
    let server = BaseMapServer()
    await server.answer(.offline)
    let api = BaseMapAPI(clients: clients(server), directory: directory)

    do {
      _ = try await api.getBaseMap(id: "brazil-regions")
      XCTFail("Expected a failure")
    } catch {
      XCTAssertEqual(error as? APIError, .network)
    }
  }

  func testAResponseNamingAMapArrivesOnceItsDrawingIsAsked() async {
    let server = BaseMapServer()
    let factory = clients(server)
    let loads = Loads()
    factory.baseMaps.connect { await loads.load($0) }

    // The stub lesson isn't one the client can read; what matters is that its maps were asked
    // before it came back.
    _ = try? await factory.perform(token: nil) {
      try await $0.getLibraryLesson(path: .init(lessonId: "lesson"))
    }

    let loaded = await loads.ids
    XCTAssertEqual(loaded, [["brazil-states"]])
  }

  private func clients(_ server: BaseMapServer) -> APIClientFactory {
    APIClientFactory(baseURL: URL(string: "https://api.zoonk.test")!, transport: server)
  }
}

private actor Loads {
  private(set) var ids: [Set<String>] = []

  func load(_ ids: Set<String>) async {
    self.ids.append(ids)
  }
}

private actor BaseMapServer: ClientTransport {
  enum Answer {
    case drawing, notModified, offline
  }

  private var next = Answer.drawing
  private(set) var etags: [String?] = []

  func answer(_ answer: Answer) {
    next = answer
  }

  nonisolated func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    try await respond(request, operationID: operationID)
  }

  private func respond(_ request: HTTPRequest, operationID: String) throws -> (
    HTTPResponse, HTTPBody?
  ) {
    var headers = HTTPFields()
    headers[.contentType] = "application/json"

    guard operationID == "getBaseMap" else {
      return (
        HTTPResponse(status: .ok, headerFields: headers),
        HTTPBody(#"{"steps": [{"visual": {"kind": "map", "baseMapId": "brazil-states"}}]}"#)
      )
    }

    etags.append(request.headerFields[.ifNoneMatch])

    switch next {
    case .offline:
      throw URLError(.notConnectedToInternet)
    case .notModified:
      headers[.eTag] = #""v1""#
      return (HTTPResponse(status: .notModified, headerFields: headers), nil)
    case .drawing:
      headers[.eTag] = #""v1""#
      return (
        HTTPResponse(status: .ok, headerFields: headers),
        HTTPBody(
          #"""
          {"width": 1000, "height": 1015, "maxZoom": 4, "insets": [], "labels": [],
           "legend": [], "sphere": null, "streets": [], "regions": [
            {"id": "BR-N", "name": "North", "tone": "focus", "path": "M0 0H10V10H0Z",
             "box": {"x": 0, "y": 0, "width": 10, "height": 10}}]}
          """#)
      )
    }
  }
}
