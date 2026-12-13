import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class CallStartTests: XCTestCase {
  func testASecondTapWhileStartingSendsNothing() async throws {
    let transport = HeldCallTransport()
    let voice = makeVoice(transport)
    let start = CallVisit()
    var opened: [String] = []

    start.call(
      Self.practice, intent: try intent, voice: voice, microphone: { true },
      onReady: { id, _ in
        if let id { opened.append(id) }
      })
    await transport.waitForHeldRequest()
    start.call(
      Self.practice, intent: try intent, voice: voice, microphone: { true },
      onReady: { id, _ in
        if let id { opened.append(id) }
      })
    await transport.release()
    await waitUntilStarted(start)

    let requests = await transport.requests
    XCTAssertEqual(requests, 1)
    XCTAssertEqual(opened, [HeldCallTransport.conversationID])
  }

  func testAStartWhoseScreenLeftOpensNothing() async throws {
    let transport = HeldCallTransport()
    let start = CallVisit()
    var opened: [String] = []

    start.call(
      Self.practice, intent: try intent, voice: makeVoice(transport), microphone: { true },
      onReady: {
        id, _ in if let id { opened.append(id) }
      })
    await transport.waitForHeldRequest()
    start.leave()
    await transport.release()
    await waitUntilStarted(start)

    XCTAssertEqual(opened, [])
    XCTAssertNil(start.refusal)
  }

  func testBackgroundingEndsAStartEvenWhenItReturnsInTheForeground() async throws {
    let transport = HeldCallTransport()
    let visit = CallVisit()
    visit.call(
      Self.practice, intent: try intent, voice: makeVoice(transport), microphone: { true },
      onReady: {
        _, _ in
        XCTFail("An abandoned call opened")
      })
    await transport.waitForHeldRequest()
    visit.scene(.background)
    visit.scene(.active)
    await transport.release()
    XCTAssertFalse(visit.request.isRunning)
  }

  func testRefusingTheMicrophoneCreatesNothing() async throws {
    let transport = HeldCallTransport()
    let visit = CallVisit()
    visit.call(
      Self.practice, intent: try intent, voice: makeVoice(transport), microphone: { false },
      onReady: {
        _, _ in
        XCTFail("An unanswered permission opened the call")
      })
    await waitUntilStarted(visit)
    let count = await transport.requests
    XCTAssertEqual(count, 0)
    XCTAssertTrue(visit.micBlocked)
  }

  func testAPrivateDraftRetriesTheSameScenarioUntilItsWordsChange() async throws {
    let transport = HeldCallTransport()
    let voice = makeVoice(transport)
    let visit = CallVisit()
    let source = CallSource.personal(goalId: CallFixtures.goalID, scenarioId: nil)
    for draft in ["Order tea", " Order tea ", "Buy a ticket"] {
      visit.prepare(source, situation: draft, voice: voice) { _ in
        XCTFail("A failed preparation must stay on the draft")
      }
      await waitUntilStarted(visit)
    }
    let sent = await transport.preparations
    XCTAssertEqual(sent.compactMap(\.situation), ["Order tea", "Order tea", "Buy a ticket"])
    guard sent.count == 3 else { return XCTFail("Each explicit tap sends one draft") }
    let id = try XCTUnwrap(sent[0].scenarioId)
    XCTAssertEqual(id, sent[1].scenarioId)
    XCTAssertNotEqual(id, sent[2].scenarioId)
  }

  func testAReservationThatArrivesAfterSigningOutIsReleased() async throws {
    let transport = HeldCallTransport()
    let voice = makeVoice(transport)
    let client = LiveCallClient.live(
      conversationId: HeldCallTransport.conversationID,
      voice: voice, api: voice.liveCalls)
    let task = Task { await client.connect(false) }
    await transport.waitForHeldRequest()
    let session = voice.cache.session
    await session.expire(try XCTUnwrap(session.authenticatedSession))
    await transport.release()
    let result = await task.value
    let ended = await transport.ended
    XCTAssertEqual(result, .failed)
    XCTAssertTrue(ended)
  }

  func testTheTapDoesNotCarryToANewScenarioOrLength() throws {
    var read = try JSONDecoder().decode(
      LanguageConversation.self, from: Data(CallFixtures.practiceCall.utf8))
    read.result = nil
    read.status = .ready
    let tap = try intent
    XCTAssertTrue(tap.matches(read))
    let minutes = read.minutes
    read.minutes += 1
    XCTAssertFalse(tap.matches(read))
    read.minutes = minutes
    read.situation = "Ordering dinner"
    XCTAssertFalse(tap.matches(read))
  }

  private var intent: CallIntent {
    get throws {
      let conversation = try JSONDecoder().decode(
        LanguageConversation.self, from: Data(CallFixtures.practiceCall.utf8))
      return CallIntent(intro: CallIntro(conversation), typing: false)
    }
  }

  private static let practice = Components.Schemas.LanguageConversationStartInput
    .LanguageConversationStartInputPractice(
      .init(
        chapterId: "c3b30782-4de7-8386-83fa-934eee74e049", goalId: CallFixtures.goalID,
        kind: .practice, minutes: 5))

  private func makeVoice(_ transport: HeldCallTransport) -> VoiceServices {
    VoiceServices(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: transport),
      cache: AppCache(session: .preview(account: .callStartTestFixture)))
  }

  /// It stops starting and opens the call in one main-actor turn, so once it isn't starting, it has
  /// done all it will.
  private func waitUntilStarted(
    _ start: CallVisit, file: StaticString = #filePath, line: UInt = #line
  ) async {
    _ = try? await waitForTestCondition("The start never answered", file: file, line: line) {
      !start.request.isRunning
    }
  }
}

private actor HeldCallTransport: ClientTransport {
  static let conversationID = "01a18235-e60e-7dbb-a938-b0ae54987c58"

  private(set) var requests = 0
  private(set) var ended = false
  private(set) var preparations: [CallPreparation] = []
  private var held: TestContinuation<Void>?

  func send(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    requests += 1
    if operationID == "prepareCall" {
      let bytes = try await Data(collecting: try XCTUnwrap(body), upTo: 1 << 20)
      preparations.append(try JSONDecoder().decode(CallPreparation.self, from: bytes))
      throw APIError.network
    }
    if operationID == "endLanguageConversationConnection" {
      ended = true
      return (
        HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
        HTTPBody(#"{"endReason":"deadline"}"#)
      )
    }
    await withTestVoidContinuation { held = $0 }
    if operationID == "connectLanguageConversation" {
      let encoder = JSONEncoder()
      encoder.dateEncodingStrategy = .custom { value, coder in
        var wrapped = coder.singleValueContainer()
        try wrapped.encode(value.ISO8601Format(.init(includingFractionalSeconds: true)))
      }
      let setup = Components.Schemas.LanguageConversationSetup.fixture(
        connectionId: "11111111-1111-4111-8111-111111111111")
      return (
        HTTPResponse(status: .created, headerFields: [.contentType: "application/json"]),
        HTTPBody(try encoder.encode(setup))
      )
    }

    return (
      HTTPResponse(status: .created, headerFields: [.contentType: "application/json"]),
      HTTPBody(#"{"conversationId":"\#(Self.conversationID)"}"#)
    )
  }

  func waitForHeldRequest(file: StaticString = #filePath, line: UInt = #line) async {
    _ = try? await waitForTestCondition("waitForHeldRequest did not arrive", file: file, line: line)
    { await self.held != nil }
  }

  func release() {
    held?.resume()
    held = nil
  }
}

extension CurrentAccount {
  fileprivate static let callStartTestFixture = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test", id: "call-start-test-user",
      image: nil, name: "Learner", username: "learner"))
}
