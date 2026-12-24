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
    try await eventually { api.asked == ["draft The bridge leaned."] }
    #expect(draft.text == "The bridge leaned.")

    api.failure = nil
    let again = await opened()
    #expect(again.text == "The bridge leaned.")
    again.handIn()
    try await eventually { again.task?.state == .handedIn }
    #expect(api.asked.last == "hand in The bridge leaned.")
    #expect(draft.text == nil)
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
    await flow.take(Self.task(text: "Older", isText: false))
    #expect(flow.text == "Mine")
  }

  private nonisolated static let page = FileToSend(
    name: "page.jpg", type: "image/jpeg", data: Data([1]))

  private static func task(text: String = "", isText: Bool) -> HandInTask {
    HandInTask(
      state: .open, files: [], text: text, workID: nil, asksText: true, isText: isText,
      isYearOpen: true)
  }

  private func opened(isText: Bool = false) async -> HandInFlow {
    let flow = HandInFlow(
      api: api, draft: draft, pause: { _ in try await Task.sleep(for: .seconds(9)) })
    await flow.take(Self.task(isText: isText))
    return flow
  }
}

@MainActor
private final class FakeHandIn: HandInAPI {
  var failure: (any Error)?
  var page: String?
  var asked: [String] = []

  private func note(_ what: String) throws {
    asked.append(what)
    if let failure { throw failure }
  }

  func keepDraft(_ text: String, pasted: Bool) async throws { try note("draft \(text)") }

  func send(_ file: FileToSend) async throws -> (files: [HandedInFile], workID: String) {
    try note("send \(file.name)")
    return ([HandedInFile(kind: .photo, name: file.name)], "work")
  }

  func remove(_ name: String) async throws -> [HandedInFile] { [] }
  func handIn(_ text: String?, pasted: Bool) async throws { try note("hand in \(text ?? "")") }
  func takeBack(_ workID: String) async throws { try note("take back") }
  func readPage(_ name: String, in workID: String) async throws -> String? { page }
}

@MainActor
private final class FakeDraft: DraftKeeping {
  var text: String?
  func read() async -> String? { text }
  func keep(_ text: String) async { self.text = text }
  func forget() async { text = nil }
}
