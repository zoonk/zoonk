import Foundation
import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

@MainActor
final class OwnMindMapsStoreTests: XCTestCase {
  func testAMapAlreadyMadeOpensFromTheAnswerWithoutAnotherRead() async {
    let api = OwnMindMapsAPIStub(reads: [])
    let store = makeStore(api: api)

    let made = await store.make(MindMapAsk(words: "photosynthesis", sourceIds: []))
    let map = store.map(id: "map")
    await map.load()

    let calls = await api.calls
    guard case .done(.made(let answer)) = made else {
      return XCTFail("The ask wasn't answered with its map")
    }
    XCTAssertEqual(map.value, answer)
    XCTAssertEqual(calls.reads, 0)
  }

  func testAMapOnItsWayIsFollowedUntilItsDone() async {
    let api = OwnMindMapsAPIStub(
      answer: .fixture(status: .reading),
      reads: [.fixture(status: .drawing), .fixture(status: .drawing), .fixture(status: .ready)])
    let store = makeStore(api: api)
    _ = await store.make(MindMapAsk(words: "photosynthesis", sourceIds: []))
    await store.map(id: "map").load()

    await store.follow(id: "map")

    let calls = await api.calls
    XCTAssertEqual(store.map(id: "map").value?.status, .ready)
    XCTAssertEqual(calls.reads, 3)
  }

  func testLeavingAMapWhileItsDeletedStillDeletesItAndTakesItOffTheList() async throws {
    let api = OwnMindMapsAPIStub(listed: [.fixture(status: .ready)], reads: [])
    let store = makeStore(api: api)
    await store.list.load()
    await api.holdDelete()

    let visit = VisitRequest<Bool>()
    visit.run({ await store.delete(id: "map") }, then: { _ in XCTFail("The map's page is gone") })
    try await waitForTestCondition("The map wasn't deleted") { await api.isHoldingDelete }
    visit.leave()
    await api.releaseDelete()

    try await waitForTestCondition("The deleted map is still listed") {
      store.list.value?.mindMaps.isEmpty != false
    }
    let deleted = await api.deleted
    XCTAssertEqual(deleted, ["map"])
  }

  func testTheMakerSendsTheSameKeyAgainAfterALostAnswer() async {
    let api = OwnMindMapsAPIStub(reads: [], failsFirstMake: true)
    let store = makeStore(api: api)
    let onboarding = makeOnboarding()
    let maker = MindMapMaker()
    maker.words = "photosynthesis"

    maker.make(with: store, onboarding: onboarding) { _ in }
    _ = try? await waitForTestCondition("The first ask didn't end") { !maker.isMaking }
    XCTAssertEqual(maker.failure, .unreachable)

    var opened: String?
    maker.make(with: store, onboarding: onboarding) { opened = $0 }
    _ = try? await waitForTestCondition("The second ask didn't end") { opened != nil }

    let asks = await api.asks
    XCTAssertEqual(asks.count, 2)
    XCTAssertEqual(asks[0].clientKey, asks[1].clientKey)
    XCTAssertEqual(maker.words, "")
  }

  func testAStatusThisBuildDoesntKnowReadsAsFailed() throws {
    let json = #"""
      {"createdAt":"2026-12-10T12:00:00.000Z","generationId":null,"id":"map","image":null,
       "nearMatches":[{"slug":"atom","thumbnailUrl":null,"title":"Atom"}],"outline":null,
       "shareCode":null,"slug":null,"status":"paused","title":null,"visibility":"secret",
       "words":"atoms"}
      """#

    let map = try JSONDecoder().decode(OwnMindMap.self, from: Data(json.utf8))

    XCTAssertEqual(map.status, .failed)
    XCTAssertEqual(map.visibility, .private)
    XCTAssertEqual(map.nearMatches.first?.slug, "atom")
  }

  /// Words alone add no material, so nothing reaches it.
  private func makeOnboarding() -> OnboardingStore {
    let session = SessionStore.preview(account: .ownMindMapsTestAccount)
    return OnboardingStore(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: NoMaterialTransport()),
      cache: AppCache(session: session), session: session)
  }

  private func makeStore(api: OwnMindMapsAPIStub) -> OwnMindMapsStore {
    OwnMindMapsStore(
      api: api, cache: AppCache(session: .preview(account: .ownMindMapsTestAccount)), poll: .zero)
  }
}

/// Answers every ask with `answer`, and the map's reads in turn; the last read answers every read
/// after it.
private actor OwnMindMapsAPIStub: OwnMindMapsAPIClient {
  struct Calls {
    var reads = 0
  }

  private(set) var calls = Calls()
  private(set) var asks: [MindMapAsk] = []
  private(set) var deleted: [String] = []
  private let listed: [OwnMindMap]
  private var holdsDelete = false
  private var heldDelete: TestContinuation<Void>?
  private let answer: OwnMindMap
  private var reads: [OwnMindMap]
  private var failsFirstMake: Bool

  init(
    answer: OwnMindMap = .fixture(status: .ready), listed: [OwnMindMap] = [], reads: [OwnMindMap],
    failsFirstMake: Bool = false
  ) {
    self.answer = answer
    self.listed = listed
    self.reads = reads
    self.failsFirstMake = failsFirstMake
  }

  func list(token: String) async throws -> OwnMindMapList {
    OwnMindMapList(mindMaps: listed.filter { !deleted.contains($0.id) })
  }

  func map(token: String, id: String) async throws -> OwnMindMap {
    calls.reads += 1
    return reads.count > 1 ? reads.removeFirst() : reads.first ?? answer
  }

  func make(token: String, clientKey: String, words: String?, sourceIds: [String]) async throws
    -> MindMapMakeAnswer
  {
    asks.append(MindMapAsk(words: words, sourceIds: sourceIds, clientKey: clientKey))

    if failsFirstMake {
      failsFirstMake = false
      throw APIError.network
    }

    return .made(answer)
  }

  func holdDelete() { holdsDelete = true }

  var isHoldingDelete: Bool { heldDelete != nil }

  func releaseDelete() { heldDelete?.resume() }

  func delete(token: String, id: String) async throws {
    if holdsDelete {
      await withTestVoidContinuation { heldDelete = $0 }
    }

    try Task.checkCancellation()
    deleted.append(id)
  }

  func share(token: String, id: String) async throws -> MindMapShare {
    MindMapShare(shareCode: "CODE", slug: nil)
  }

  func stopSharing(token: String, id: String) async throws {}

  func publicMap(token: String?, slug: String) async throws -> PublicMindMap {
    throw APIError.notFound
  }

  func save(token: String, slug: String) async throws -> OwnMindMap {
    answer
  }

  func retry(token: String, id: String, clientKey: String) async throws -> MindMapMakeAnswer {
    throw APIError.unavailable
  }

  func librarySave(token: String, slug: String) async throws -> LibraryMindMapSave {
    LibraryMindMapSave(mindMapID: nil)
  }

  func sharedMap(code: String) async throws -> SharedMindMap {
    throw APIError.notFound
  }

  nonisolated func sharedPicture(code: String) -> URL {
    URL(string: "https://api.zoonk.test/v1/shared/mind-maps/\(code)/image")!
  }
}

extension OwnMindMap {
  fileprivate static func fixture(status: Status) -> OwnMindMap {
    OwnMindMap(
      id: "map", image: nil, nearMatches: [], outline: nil, shareCode: nil, slug: "photosynthesis",
      status: status, title: "Photosynthesis", visibility: .public, words: "photosynthesis")
  }
}

extension CurrentAccount {
  fileprivate static let ownMindMapsTestAccount = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false),
      subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test",
      id: "own-mind-maps-test-user",
      image: nil,
      name: "Learner",
      username: "learner"))
}

private struct NoMaterialTransport: ClientTransport {
  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    XCTFail("No material was added, so nothing is sent for it")
    return (HTTPResponse(status: .internalServerError), nil)
  }
}
