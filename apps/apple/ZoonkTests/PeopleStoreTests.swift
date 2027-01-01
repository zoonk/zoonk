import Foundation
import HTTPTypes
import OpenAPIRuntime
import Testing

@testable import Zoonk

@MainActor
struct PeopleStoreTests {
  @Test func eachSwitchShowsAsPressedAndOnlyTheOneNotTakenGoesBack() async throws {
    let (server, store) = try await openPage()
    let switches = PageSwitches()

    switches.move("a", hiding("a"), in: store)
    switches.move("refused", hiding("refused"), in: store)
    switches.move("b", hiding("b"), in: store)
    #expect(shown(store) == [], "Each shows where it was moved to before any is saved")

    try await server.held.waitUntilHeld()
    await store.own.refresh()
    #expect(shown(store) == [], "A read landing meanwhile moves none back")

    server.held.release()
    try await waitForTestCondition {
      switches.issue("refused") != nil && store.own.value == store.page
    }
    #expect(shown(store) == ["refused"])
    #expect(switches.issue("a") == nil)
    #expect(switches.issue("b") == nil)
  }

  @Test func aPageGoesPublicOnlyOnceEverySwitchBeforeItIsSaved() async throws {
    for (hidden, isPublic) in [(["a", "b"], true), (["a", "refused"], false)] {
      let (server, store) = try await openPage()
      for id in hidden { _ = store.move(hiding(id)) }
      let publishing = Task { await store.publish(.init(language: .en)) }
      try await server.held.waitUntilHeld()
      server.held.release()
      #expect(await publishing.value == (isPublic ? nil : .switchNotSaved))
      #expect(await server.isPublished == isPublic)
    }
  }

  @Test func aFailedPublicationSaysWhereThePageStands() async throws {
    for (isLost, issue) in [(false, PageIssue.stillPrivate), (true, nil)] {
      let (server, store) = try await openPage()
      await server.failPublishing(afterSaving: isLost)
      #expect(await store.publish(.init(language: .en)) == issue)
    }
  }

  @Test func aSwitchThatSavedThoughItsAnswerWasLostStaysMoved() async throws {
    let (server, store) = try await openPage()
    await server.loseSwitchAnswers()
    let saving = store.move(hiding("a"))
    try await server.held.waitUntilHeld()
    server.held.release()
    #expect(await saving.value == nil)
    #expect(shown(store) == ["refused", "b"])
  }

  @Test func theCodeOfAUsernameSomebodyLeftIsNeverHeldUp() async throws {
    for (username, isShown) in [("ana", true), ("nora", false)] {
      let (server, store) = try await openPage()
      await store.share.load()
      #expect(store.openShare != nil)

      await server.rename(username)
      store.share.invalidate()
      await store.share.refresh()
      store.own.invalidate()
      await store.own.refresh()
      #expect(store.share.lastReadFailed)
      #expect((store.openShare != nil) == isShown)
    }
  }

  @Test func leavingWhileASwitchSavesPublishesNothing() async throws {
    let (server, store) = try await openPage()
    let saving = store.move(hiding("a"))
    let publishing = Task { await store.publish(.init(language: .en)) }
    try await server.held.waitUntilHeld()
    publishing.cancel()
    server.held.release()
    _ = await publishing.value
    #expect(await saving.value == nil)
    #expect(await server.isPublished == false)
  }

  @Test func aHiddenJobStaysOffWhatIsShownToSomebodyElse() async throws {
    let server = PageSwitchServer()
    let page = try await PeopleAPI(clients: .test(server)).page(token: "t")
    #expect(page.now?.value1.title == "Baker")
    #expect(page.shownNow?.title == "Pottery")
  }

  @Test func aPhotoTakenOffThePageLeavesTheAccountToo() async throws {
    var account = CurrentAccount.planTestAccount
    account.user.image = "https://zoonk.test/old.webp"
    let session = SessionStore.preview(account: account)
    let store = PeopleStore(
      api: PeopleAPI(clients: .test(PageSwitchServer())), cache: AppCache(session: session))

    #expect(await store.save(.removePhoto) == nil)
    #expect(session.account?.user.image == nil)
  }

  private func openPage() async throws -> (PageSwitchServer, PeopleStore) {
    let server = PageSwitchServer()
    let store = PeopleStore(
      api: PeopleAPI(clients: .test(server)),
      cache: AppCache(session: .preview(account: .planTestAccount)))
    await store.own.load()
    return (server, store)
  }

  private func hiding(_ id: String) -> PageEdit {
    .visibility(.init(id: id, isShown: false, section: .links))
  }

  private func shown(_ store: PeopleStore) -> [String]? {
    store.page?.links.filter(\.isShown).map(\.id)
  }
}

/// One's own page with three links. The first switch waits until it's released, and one link's
/// words are refused.
private actor PageSwitchServer: ClientTransport {
  nonisolated let held = HeldReply()
  private var hidden: Set<String> = []
  private var isFirst = true
  private(set) var isPublished = false
  private var losesAnswer: Bool?
  private var losesSwitchAnswers = false
  private var username = "ana"
  private var readsShare = true

  func failPublishing(afterSaving: Bool) { losesAnswer = afterSaving }
  func loseSwitchAnswers() { losesSwitchAnswers = true }
  func rename(_ name: String) {
    username = name
    readsShare = false
  }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    if operationID == "publishOwnPage" {
      if let losesAnswer {
        isPublished = losesAnswer
        return failed
      }
      isPublished = true
      return jsonResponse(#"{"changed":true,"id":null,"page":\#(page)}"#)
    }

    if operationID == "removePagePhoto" {
      return jsonResponse(#"{"changed":true,"id":null,"page":\#(page)}"#)
    }

    if operationID == "getOwnShare" {
      return readsShare
        ? jsonResponse(#"{"address":\#(address),"code":["1"]}"#) : failed
    }

    guard operationID == "setPageVisibility", let body else { return jsonResponse(page) }

    struct Input: Decodable { let id: String }
    let id = try await JSONDecoder().decode(
      Input.self, from: Data(collecting: body, upTo: .max)
    ).id

    if isFirst {
      isFirst = false
      try await held.wait()
    }

    guard id != "refused" else {
      return jsonResponse(
        #"{"error":{"code":"WORDS_REFUSED","message":"No"}}"#, status: .unprocessableContent)
    }

    hidden.insert(id)
    guard !losesSwitchAnswers else { return failed }
    return jsonResponse(#"{"changed":true,"id":"\#(id)","page":\#(page)}"#)
  }

  private var failed: (HTTPResponse, HTTPBody?) {
    jsonResponse(#"{"error":{"code":"INTERNAL","message":"No"}}"#, status: .internalServerError)
  }

  private var address: String {
    #"{"label":"zoonk.com/@\#(username)","url":"https://zoonk.com/@\#(username)"}"#
  }

  private var page: String {
    let links = ["a", "refused", "b"].map {
      #"{"id":"\#($0)","isShown":\#(!hidden.contains($0)),"network":null,"url":"https://\#($0).test"}"#
    }.joined(separator: ",")
    let now = #"{"brand":null,"placeName":"Bread","title":"Baker"}"#

    return #"""
      {"addresses":{"page":\#(address),"site":null,"siteState":"needsPlus"},"adultOn":null,"ageNeeded":null,"belt":null,"contact":null,
      "cvGenerationId":null,"interests":[],"isReviewAsked":false,"isSearchable":true,"isVerified":false,"line":null,
      "links":[\#(links)],"name":"Ana Souza","now":\#(now),"photoState":"hidden","photoUrl":null,
      "place":null,"projects":[],"removedReason":null,"showsBelt":true,"showsPlace":true,
      "skills":[],"state":"\#(losesAnswer != nil && !isPublished ? "private" : "public")","username":"\#(username)",
      "experience":[\#(place("work", "Bread", "Baker", isShown: false)),
      \#(place("school", "Clay", "Pottery", isShown: true))]}
      """#
  }

  private func place(
    _ kind: String, _ name: String, _ title: String, isShown: Bool
  ) -> String {
    #"""
    {"brand":null,"kind":"\#(kind)","name":"\#(name)","roles":[{"companyDomain":null,"ended":null,
    "id":"\#(name)","isConfirmed":false,"isCurrent":true,"isEmailProved":false,
    "isFindingBrand":false,"isShown":\#(isShown),"line":null,"organizationId":null,
    "placeName":"\#(name)","projects":[],"started":null,"title":"\#(title)"}]}
    """#
  }
}
