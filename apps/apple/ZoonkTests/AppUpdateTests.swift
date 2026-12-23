import Foundation
import HTTPTypes
import OpenAPIRuntime
import Synchronization
import XCTest

@testable import Zoonk

@MainActor
final class AppUpdateTests: XCTestCase {
  func testShowsOnTheOpeningAfterTheAPIStopsSupportingTheVersion() async {
    let defaults = ownDefaults()
    let window = AppRouter()
    let update = appUpdate(defaults)
    XCTAssertFalse(update.isDue(opening: window))

    update.heard(isRequired: true)
    await until { update.isNeeded }

    XCTAssertTrue(appUpdate(defaults).isDue(opening: window))
    XCTAssertFalse(appUpdate(defaults, version: "2.15.0").isDue(opening: window))
  }

  func testNeverShowsWithoutAnUpdateTheDeviceCanInstall() async {
    let defaults = ownDefaults()
    let asked = Mutex(0)
    let update = AppUpdate(version: "2.14.0", defaults: defaults) { _ in
      asked.withLock { $0 += 1 }
      return false
    }

    update.heard(isRequired: true)
    await until { asked.withLock { $0 } == 1 }
    update.heard(isRequired: true)
    await settle()

    XCTAssertFalse(update.isNeeded)
    XCTAssertEqual(asked.withLock { $0 }, 1)
  }

  func testAnAnswerWithoutTheHeaderClearsIt() async {
    let defaults = ownDefaults()
    let update = appUpdate(defaults)
    update.heard(isRequired: true)
    await until { update.isNeeded }

    update.heard(isRequired: false)
    await until { !update.isNeeded }

    XCTAssertFalse(appUpdate(defaults).isNeeded)
  }

  func testNothingOpenInAnyWindowIsCovered() async {
    let update = appUpdate(ownDefaults())
    let window = AppRouter()
    update.heard(isRequired: true)
    await until { update.isNeeded }
    XCTAssertTrue(update.isDue(opening: window))

    let lesson = AppRouter()
    lesson.open(.startGoal())
    XCTAssertFalse(update.isDue(opening: lesson))
    XCTAssertFalse(update.isDue(opening: window))
    lesson.dismissTask()
    XCTAssertTrue(update.isDue(opening: window))

    window.sheet = .search
    XCTAssertFalse(update.isDue(opening: window))
    window.sheet = nil
    window.speakingTask = "1"
    XCTAssertFalse(update.isDue(opening: window))
    window.speakingTask = nil
    window.isRestoringTestOut = true
    XCTAssertFalse(update.isDue(opening: window))
  }

  func testUpdateIsOfferedOnlyWhileTheStoresLatestAnswerHasOne() async {
    let answer = Mutex<Bool?>(nil)
    let update = AppUpdate(version: "2.14.0", defaults: ownDefaults()) { _ in
      answer.withLock { $0 }
    }
    XCTAssertFalse(update.isOffered)

    for found in [true, nil, true, false] {
      answer.withLock { $0 = found }
      await update.askStore()
      XCTAssertEqual(update.isOffered, found == true)
    }
    XCTAssertFalse(update.isNeeded)
  }

  /// A refusal is heard as well as an answer, on what the generated client sends and on files.
  func testEveryAPIRequestNamesTheVersionAndHearsTheAnswer() async throws {
    let update = appUpdate(ownDefaults())
    let client = ClientVersion(name: "ios/2.14.0", update: update)
    let base = try XCTUnwrap(URL(string: "https://api.zoonk.test"))
    let server = RetiringServer()
    let clients = APIClientFactory(baseURL: base, transport: server, client: client)

    _ = try? await clients.makeClient().getGeneration(path: .init(generationId: "1"))
    await until { update.isNeeded }
    XCTAssertEqual(server.names.withLock { $0 }, ["ios/2.14.0"])

    let sent = Mutex<[String?]>([])
    func load(_ path: String) async throws {
      let url = try XCTUnwrap(URL(string: path))
      _ = try await client.send(URLRequest(url: url), to: base) { request in
        sent.withLock { $0.append(request.value(forHTTPHeaderField: "Zoonk-Client")) }
        let answer = HTTPURLResponse(
          url: url, statusCode: 200, httpVersion: nil, headerFields: [:])!
        return (Data(), answer)
      }
    }

    try await load("https://files.zoonk.test/v1/files/picture.webp")
    await settle()
    XCTAssertTrue(update.isNeeded, "Only the API's own answers count")

    try await load("https://api.zoonk.test/v1/files/picture.webp")
    await until { !update.isNeeded }
    XCTAssertEqual(sent.withLock { $0 }, [nil, "ios/2.14.0"])
  }

  func testOffersOnlyANewerVersionTheSystemRuns() {
    let store = AppStoreVersion(version: "2.14.0", minimumOsVersion: "27.0")

    XCTAssertTrue(store.updates("2.9.0", onSystem: "27.0.0"))
    XCTAssertFalse(store.updates("2.14", onSystem: "27.2.0"))
    XCTAssertFalse(store.updates("2.15.0", onSystem: "27.2.0"))
    XCTAssertFalse(store.updates("2.9.0", onSystem: "26.4.1"))
  }

  private func appUpdate(_ defaults: UserDefaults, version: String = "2.14.0") -> AppUpdate {
    AppUpdate(version: version, defaults: defaults) { _ in true }
  }

  private func settle() async {
    for _ in 0..<50 { await Task.yield() }
  }

  private func until(
    _ isDone: () -> Bool, file: StaticString = #filePath, line: UInt = #line
  ) async {
    for _ in 0..<2000 where !isDone() { try? await Task.sleep(for: .milliseconds(1)) }
    XCTAssertTrue(isDone(), file: file, line: line)
  }
}

/// Refuses every request of a version it no longer supports.
private final class RetiringServer: ClientTransport {
  let names = Mutex<[String?]>([])

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    names.withLock { $0.append(request.headerFields[ClientVersion.requestHeader]) }
    return (
      HTTPResponse(
        status: .internalServerError, headerFields: [ClientVersion.updateHeader: "required"]),
      nil
    )
  }
}
