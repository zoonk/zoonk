import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

/// What a child wrote or photographed is lost, or handed in without its last page.
@MainActor
struct HandInFlowTests {
  private let api = FakeHandIn()
  private let draft = FakeDraft()

  @Test func whatTheyWroteWithNoSignalIsThereWhenTheyComeBack() async throws {
    api.failure = APIError.network
    let first = await opened()
    first.text = "The bridge leaned."
    first.leave()
    try await eventually { !api.asked.isEmpty }
    #expect(draft.left != nil)

    api.failure = nil
    let again = await opened()
    #expect(again.text == "The bridge leaned.")
    again.handIn()
    try await eventually { again.task?.state == .handedIn }
    #expect(api.asked.last == "hand in The bridge leaned.")
    #expect(draft.left == nil)
  }

  @Test func aPageThatDidNotGetThroughHoldsTheHandInUntilItGoesAgain() async throws {
    let flow = await opened()
    flow.text = "Look at my page"
    api.failure = APIError.network
    flow.add([{ .ready(Self.page) }])
    #expect(!flow.mayHandIn)
    try await eventually { flow.unsent.count == 1 }
    #expect(flow.trouble == .notSent)
    #expect(!flow.mayHandIn)

    api.failure = nil
    flow.retry(flow.unsent[0])
    try await eventually { flow.mayHandIn }
    #expect(flow.task?.files.map(\.name) == ["page.jpg"])
  }

  @Test func aPageOfWritingBecomesWordsUnderTheirsAndTheyAreAskedToReadThem() async throws {
    api.page = "and then it fell."
    let flow = await opened(isText: true)
    flow.text = "The bridge leaned, "
    flow.add([{ .ready(Self.page) }])
    try await eventually { flow.pageNote == .checkIt }
    #expect(flow.text == "The bridge leaned,\n\nand then it fell.")
  }

  @Test func aReadOfThePageNeverTakesWhatTheyAreWriting() async throws {
    let flow = await opened()
    flow.text = "Mine"
    await flow.take(Self.task(isText: false))
    #expect(flow.text == "Mine")
    // They wrote on another device too, so both stay.
    await flow.take(Self.task(text: "Theirs", isText: false))
    #expect(flow.text == "Theirs\n\nMine")
    await flow.take(Self.task(text: "Theirs again", isText: false))
    #expect(flow.text.contains("Theirs again"))
    #expect(flow.text.contains("Mine"))
  }

  @Test func aWordInAPageReadBeforeTheEssayWasWrittenNeverReplacesTheEssay() async throws {
    api.text = Self.essay
    let flow = await opened(from: "")
    flow.text = "Rain"
    flow.leave()
    try await eventually { api.text.hasSuffix("Rain") }
    #expect(api.text == "\(Self.essay)\n\nRain")
    #expect(flow.text == api.text)
  }

  @Test func handingInAPageReadBeforeTheEssayWasWrittenShowsThemTheEssayFirst() async throws {
    api.text = Self.essay
    let flow = await opened(from: "Rain falls.")
    flow.handIn()
    try await eventually { flow.text == Self.essay && !flow.isSending }
    #expect(flow.isOpen)
    flow.handIn()
    try await eventually { flow.task?.state == .handedIn }
    #expect(api.text == Self.essay)
  }

  /// `kept` is what the page still had on this device when it opened again.
  @Test(arguments: ["", essay])
  func whatTheyWroteOnAnotherDeviceSinceIsNeverReplacedByThisOne(kept: String) async throws {
    api.failure = APIError.network
    let first = await opened()
    first.text = "Rain falls."
    first.leave()
    try await eventually { draft.left != nil && !api.asked.isEmpty }

    api.failure = nil
    api.text = Self.essay
    let again = await opened(from: kept)
    again.leave()
    try await eventually { again.text == Self.essay }
    try await Task.sleep(for: .milliseconds(50))
    #expect(api.text == Self.essay)
  }

  @Test func wordsWrittenAfterASaveWhoseReplyWasLostAreStillThere() async throws {
    let first = await opened()
    api.losesReplies = true
    first.text = "Rain falls."
    first.leave()
    try await eventually { api.text == "Rain falls." }
    api.failure = APIError.network
    first.text = "Rain falls. It runs."
    first.leave()
    try await eventually { draft.left?.text == "Rain falls. It runs." }

    api.losesReplies = false
    api.failure = nil
    let again = await opened()
    #expect(again.text == "Rain falls. It runs.")
    again.leave()
    try await eventually { api.text == "Rain falls. It runs." }
  }

  private nonisolated static let essay =
    "Rain falls. Then it runs to the sea, and the sun lifts it again."

  private nonisolated static let page = FileToSend(
    name: "page.jpg", type: "image/jpeg", data: Data([1]))

  private static func task(text: String = "", isText: Bool) -> HandInTask {
    HandInTask(
      state: .open, files: [], text: text, workID: nil, asksText: true, isText: isText,
      isYearOpen: true)
  }

  /// `text` is what the page was read with, or what the school has now.
  private func opened(from text: String? = nil, isText: Bool = false) async -> HandInFlow {
    let flow = HandInFlow(
      api: api, draft: draft, pause: { _ in try await Task.sleep(for: .seconds(9)) })
    await flow.take(Self.task(text: text ?? api.text, isText: isText))
    return flow
  }
}

@MainActor
private final class FakeHandIn: HandInAPI {
  var failure: (any Error)?
  /// What they send gets there, and nobody hears so.
  var losesReplies = false
  var page: String?
  var text = ""
  var asked: [String] = []

  private func note(_ what: String) throws {
    asked.append(what)
    if let failure { throw failure }
  }

  private func save(_ text: String) throws {
    self.text = text
    if losesReplies { throw APIError.network }
  }

  func read() async throws -> HandInTask {
    try note("read")
    return HandInTask(
      state: .open, files: [], text: text, workID: nil, asksText: true, isText: false,
      isYearOpen: true)
  }

  func keepDraft(_ text: String, pasted: Bool) async throws {
    try note("draft \(text)")
    try save(text)
  }

  func send(_ file: FileToSend) async throws -> (files: [HandedInFile], workID: String) {
    try note("send \(file.name)")
    return ([HandedInFile(kind: .photo, name: file.name)], "work")
  }

  func remove(_ name: String) async throws -> [HandedInFile] { [] }
  func handIn(_ text: String?, pasted: Bool) async throws {
    try note("hand in \(text ?? "")")
    try save(text ?? "")
  }
  func takeBack(_ workID: String) async throws { try note("take back") }
  func readPage(_ name: String, in workID: String) async throws -> String? { page }
}

@MainActor
private final class FakeDraft: DraftKeeping {
  var left: UnsavedText?
  func read() async -> UnsavedText? { left }
  func keep(_ left: UnsavedText) async { self.left = left }
  func forget() async { left = nil }
}
