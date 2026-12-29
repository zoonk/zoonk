import Foundation
import HTTPTypes
import OpenAPIRuntime
import Testing

@testable import Zoonk

@MainActor
struct PeopleStoreTests {
  @Test func eachSwitchShowsAsPressedAndOnlyTheOneNotTakenGoesBack() async throws {
    let server = PageSwitchServer()
    let store = PeopleStore(
      api: PeopleAPI(clients: .test(server)),
      cache: AppCache(session: .preview(account: .planTestAccount)))
    let switches = PageSwitches()
    await store.own.load()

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

  @Test func aHiddenJobStaysOffWhatIsShownToSomebodyElse() async throws {
    let server = PageSwitchServer()
    let page = try await PeopleAPI(clients: .test(server)).page(token: "t")
    #expect(page.now?.value1.title == "Baker")
    #expect(page.shownNow?.title == "Pottery")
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

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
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
    return jsonResponse(#"{"changed":true,"id":"\#(id)","page":\#(page)}"#)
  }

  private var page: String {
    let links = ["a", "refused", "b"].map {
      #"{"id":"\#($0)","isShown":\#(!hidden.contains($0)),"network":null,"url":"https://\#($0).test"}"#
    }.joined(separator: ",")
    let now = #"{"brand":null,"placeName":"Bread","title":"Baker"}"#

    return #"""
      {"addresses":null,"adultOn":null,"ageNeeded":null,"belt":null,"contact":null,
      "cvGenerationId":null,"interests":[],"isReviewAsked":false,"isSearchable":true,"line":null,
      "links":[\#(links)],"name":"Ana Souza","now":\#(now),"photoState":"hidden","photoUrl":null,
      "place":null,"projects":[],"removedReason":null,"showsBelt":true,"showsPlace":true,
      "skills":[],"state":"public","username":"ana",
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
