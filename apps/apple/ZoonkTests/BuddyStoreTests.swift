import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class BuddyStoreTests: XCTestCase {
  func testAnUnrecognizedBuddyCannotBeSentAsAChoice() {
    XCTAssertNil(BuddyChoice(kind: .unrecognized, name: "Octo", glasses: .round).input)
    XCTAssertNil(BuddyChoice(kind: .otto, name: nil, glasses: .unrecognized).input)
    XCTAssertEqual(BuddyChoice(kind: .otto, name: "Octo", glasses: .round).input?.kind, .otto)
  }

  func testWearingEarnedGlassesSendsOnlyTheGlasses() async throws {
    let transport = ProfileUpdateTransport()
    let api = BuddyAPI(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: transport))

    try await api.wear(.aviator, token: "preview-session")

    XCTAssertEqual(transport.sentBodies.value, [["buddyGlasses": "aviator"]])
  }

  func testPickedBuddyShowsAtOnceAndStaysWhenSaved() async {
    let api = BuddyAPIStub()
    let store = BuddyStore(api: api, cache: AppCache(session: .preview(account: .buddyTestAccount)))
    await store.status.load()

    let saved = await store.save(BuddyChoice(kind: .otto, name: "Octo", glasses: .round))

    XCTAssertEqual(store.status.value?.buddy.kind, .otto)
    XCTAssertEqual(store.status.value?.buddy.name, "Octo")
    XCTAssertEqual(store.status.value?.buddy.picked, true)
    guard case .done = saved else { return XCTFail("Expected a saved buddy") }
  }

  func testFailedSavePutsThePreviousBuddyBack() async {
    let api = BuddyAPIStub()
    api.saveFailure = APIError.network
    let store = BuddyStore(api: api, cache: AppCache(session: .preview(account: .buddyTestAccount)))
    await store.status.load()

    let saved = await store.save(BuddyChoice(kind: .otto, name: "Octo", glasses: .round))

    XCTAssertEqual(store.status.value?.buddy.kind, .zu)
    XCTAssertNil(store.status.value?.buddy.name)
    guard case .failed = saved else { return XCTFail("Expected a failed save") }
  }

  func testTwoFailedWearsPutBackThePairTheServerTook() async {
    let api = BuddyAPIStub()
    api.saveFailure = APIError.network
    let store = BuddyStore(api: api, cache: AppCache(session: .preview(account: .buddyTestAccount)))
    await store.status.load()
    await store.collection.load()

    let first = Task { await store.wear(.aviator) }
    let second = Task { await store.wear(.star) }
    _ = await (first.value, second.value)

    XCTAssertEqual(store.status.value?.buddy.glasses, .round)
    XCTAssertEqual(store.collection.value?.worn, .round)
  }

  func testExpiredSessionOnSaveSignsOutWithoutRollingBack() async {
    let session = SessionStore.preview(account: .buddyTestAccount)
    let api = BuddyAPIStub()
    api.saveFailure = APIError.unauthorized
    let store = BuddyStore(api: api, cache: AppCache(session: session))
    await store.status.load()

    let saved = await store.save(BuddyChoice(kind: .otto, name: "Octo", glasses: .round))

    XCTAssertNil(session.authenticatedSession)
    guard case .obsolete = saved else { return XCTFail("An expired session can't advance setup") }
  }

  func testShowMoreAddsTheNextConversationsOnce() async {
    let api = BuddyAPIStub()
    api.pages = [
      "": BuddyConversations(
        conversations: [.fixture("a"), .fixture("b")], currentId: "a", nextCursor: "b"),
      "b": BuddyConversations(
        conversations: [.fixture("b"), .fixture("c")], currentId: nil, nextCursor: nil),
    ]
    let store = BuddyStore(api: api, cache: AppCache(session: .preview(account: .buddyTestAccount)))
    let list = store.conversations(goalId: "goal")
    await list.load()

    await store.loadMoreConversations(goalId: "goal")

    XCTAssertEqual(list.value?.conversations.map(\.id), ["a", "b", "c"])
    XCTAssertEqual(list.value?.currentId, "a", "the first page says which one a visit opens")
    XCTAssertNil(list.value?.nextCursor)
    XCTAssertNil(store.nextConversations["goal"])
  }

  func testDeletionOnlyForgetsTheRemovedConversationAndItsTitle() async {
    let api = BuddyAPIStub()
    api.pages[""] = BuddyConversations(
      conversations: [.fixture("a"), .fixture("b")], currentId: "a", nextCursor: nil)
    let cache = AppCache(session: .preview(account: .buddyTestAccount))
    let store = BuddyStore(api: api, cache: cache)
    let clients = APIClientFactory(
      baseURL: URL(string: "https://api.zoonk.test")!, transport: OfflineTransport())
    let tutor = TutorStore(api: TutorAPI(clients: clients), cache: cache)
    let scope = TutorScope.plan(goalId: "goal", conversationId: "a")
    let old = tutor.conversation(scope)
    let other = tutor.conversation(.plan(goalId: "goal", conversationId: "b"))
    let list = store.conversations(goalId: "goal")
    await list.load()

    let result = await store.deleteConversation(goalId: "goal", id: "a", tutor: tutor)

    guard case .done = result else { return XCTFail("Expected deletion") }
    XCTAssertEqual(list.value?.conversations.map(\.id), ["b"])
    XCTAssertNil(list.value?.currentId)
    XCTAssertFalse(tutor.conversation(scope) === old)
    XCTAssertTrue(tutor.conversation(.plan(goalId: "goal", conversationId: "b")) === other)
  }

  func testAVisitOpensTodaysConversationOrANewOneOnceTheListSays() {
    XCTAssertNil(BuddyOpening.next(request: nil, isOpen: false, list: .waiting))
    XCTAssertEqual(
      BuddyOpening.next(request: nil, isOpen: false, list: .read(currentId: "today")),
      .conversation(id: "today"))
    XCTAssertEqual(
      BuddyOpening.next(request: nil, isOpen: false, list: .read(currentId: nil)), .new(ask: nil))
    XCTAssertEqual(
      BuddyOpening.next(request: nil, isOpen: false, list: nil), .new(ask: nil),
      "a guest has no list")
    XCTAssertNil(
      BuddyOpening.next(request: nil, isOpen: true, list: .read(currentId: "today")),
      "a conversation left open stays")
    XCTAssertEqual(
      BuddyOpening.next(
        request: .conversation(id: "linked"), isOpen: true, list: .read(currentId: "today")),
      .conversation(id: "linked"))
    XCTAssertEqual(
      BuddyOpening.next(request: .new(ask: "Why?"), isOpen: false, list: .waiting),
      .new(ask: "Why?"))
  }

  func testExpiredSessionOnAnInsightAnswerIsObsolete() async {
    let session = SessionStore.preview(account: .buddyTestAccount)
    let api = BuddyAPIStub()
    api.answerFailure = APIError.unauthorized
    let store = BuddyStore(api: api, cache: AppCache(session: session))

    let result = await store.answer(.fixture)

    guard case .obsolete = result else {
      return XCTFail("Expected an obsolete result, got \(result)")
    }
    XCTAssertNil(session.authenticatedSession)
  }
}

private final class BuddyAPIStub: BuddyAPIClient, @unchecked Sendable {
  var shownStatus = BuddyStatus.fixture
  var saveFailure: Error?
  var answerFailure: Error?
  /// Each cursor's page; the first page's key is "".
  var pages: [String: BuddyConversations] = [:]

  func status(timeZone: String, token: String) async throws -> BuddyStatus {
    shownStatus
  }

  func conversations(goalId: String, cursor: String?, token: String) async throws
    -> BuddyConversations
  {
    pages[cursor ?? ""] ?? BuddyConversations(conversations: [], currentId: nil, nextCursor: nil)
  }

  func deleteConversation(goalId: String, conversationId: String, token: String) async throws {}

  func collection(token: String) async throws -> BuddyCollection {
    BuddyCollection(
      ceremony: nil, glasses: [.init(glasses: .round, owned: true)], next: nil, trophy: nil,
      worn: .round)
  }

  func wins(cursor: String?, token: String) async throws -> ChallengeWinsPage {
    ChallengeWinsPage(nextCursor: nil, wins: [])
  }

  func save(_ buddy: BuddyChoice, token: String) async throws {
    if let saveFailure {
      throw saveFailure
    }
  }

  func wear(_ glasses: BuddyGlasses, token: String) async throws {
    if let saveFailure {
      throw saveFailure
    }
  }

  func answer(insightId: String, token: String) async throws -> MemoryInsight? {
    if let answerFailure {
      throw answerFailure
    }

    return nil
  }
}

extension BuddyStatus {
  fileprivate static let fixture = BuddyStatus(
    belt: .init(
      bpPerLevel: 100, bpToNextLevel: 50, color: "white", isMaxLevel: false, level: 1,
      progressInLevel: 50, totalBrainPower: 50),
    buddy: .init(glasses: .round, kind: .zu, name: nil, picked: false),
    collection: .init(pairs: 1, wins: 0),
    energy: .init(current: 72, state: .awake, studiedToday: true),
    nextStage: nil,
    stage: .baby,
    thisWeek: .init(fixes: 0, newIdeas: 0, reviews: 0),
    today: nil)
}

extension BuddyConversation {
  fileprivate static func fixture(_ id: String) -> BuddyConversation {
    BuddyConversation(id: id, lastAskedAt: .now, title: "Question \(id)")
  }
}

extension MemoryInsight {
  fileprivate static let fixture = MemoryInsight(
    createdAt: .now, goalId: nil, id: "insight", kind: .tip, message: "Review before bed.",
    status: .pending)
}

extension CurrentAccount {
  fileprivate static let buddyTestAccount = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false),
      subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test",
      id: "buddy-test-user",
      image: nil,
      name: "Learner",
      username: "learner"))
}
