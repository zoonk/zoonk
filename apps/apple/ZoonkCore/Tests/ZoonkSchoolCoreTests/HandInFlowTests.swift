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
    await flow.take(Self.task(text: "Theirs", isText: false))
    #expect(flow.text == "Mine")
    // They wrote on another device too, so the school keeps both.
    api.text = "Theirs"
    flow.leave()
    try await eventually { flow.text == "Theirs\n\nMine" }
    #expect(api.text == flow.text)
    #expect(draft.left == nil)
  }

  @Test func whatTheyWriteWhileASaveIsOnItsWayGoesInOnce() async throws {
    let flow = await opened(from: "")
    api.text = Self.essay
    flow.text = "Snow"
    api.whenAsked = { flow.text = "Snow falls." }
    flow.leave()
    try await eventually { api.text == "\(Self.essay)\n\nSnow" }
    #expect(flow.text == "Snow falls.")
    api.whenAsked = nil
    flow.leave()
    try await eventually { flow.text == "\(Self.essay)\n\nSnow falls." }
    #expect(api.text == flow.text)
  }

  @Test func handingInAnOldPageShowsThemTheNewerEssayFirst() async throws {
    api.text = Self.essay
    let flow = await opened(from: "Rain falls.")
    flow.handIn()
    try await eventually { flow.text == Self.essay && !flow.isSending }
    #expect(flow.isOpen)
    #expect(flow.trouble == nil)
    flow.handIn()
    try await eventually { flow.task?.state == .handedIn }
    #expect(api.text == Self.essay)
  }

  @Test func whatAnotherDeviceHandedInIsShownAndTheWordsHereWaitForThemToChangeIt() async throws {
    let flow = await opened(from: "Rain falls.")
    (api.text, api.isHandedIn) = (Self.essay, true)
    flow.text = "Rain falls. Oh."
    flow.leave()
    try await eventually { flow.task?.state == .handedIn }
    #expect(flow.task?.text == Self.essay)
    #expect(api.text == Self.essay)

    flow.takeBack()
    try await eventually { flow.text == "\(Self.essay)\n\nOh." }
    #expect(flow.isOpen)
  }

  @Test func wordsKeptOnThisDeviceJoinWhatTheyWroteOnAnotherSince() async throws {
    api.failure = APIError.network
    let first = await opened(from: "Rain falls.")
    first.text = "Rain falls. Oh."
    first.leave()
    try await eventually { draft.left != nil && !api.asked.isEmpty }

    api.failure = nil
    api.text = Self.essay
    let again = await opened()
    again.leave()
    try await eventually { api.text == "\(Self.essay)\n\nOh." }
    try await eventually { again.text == api.text && draft.left == nil }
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
  var isHandedIn = false
  /// Runs while a save is on its way back.
  var whenAsked: (@MainActor () -> Void)?
  var asked: [String] = []

  private func note(_ what: String) throws {
    asked.append(what)
    if let failure { throw failure }
  }

  /// The school's own rule, short: what it doesn't know of stays, and what's new here goes after it.
  func keepDraft(_ draft: UnsavedText, pasted: Bool) async throws -> String {
    try note("draft \(draft.text)")
    if isHandedIn { throw HandedInElsewhere(task(.handedIn)) }

    if !knows(draft) {
      let had = draft.over[0]
      let added = draft.over.dropFirst().map { "\n\n" + $0.dropFirst(had.count) }
      let theirs =
        added.first { text.hasSuffix($0) }.map { String(text.dropLast($0.count)) } ?? text
      let mine = draft.text.dropFirst(had.count).trimmingCharacters(in: .whitespaces)
      text = mine.isEmpty ? theirs : "\(theirs)\n\n\(mine)"
    } else {
      text = draft.text
    }

    let kept = text
    whenAsked?()
    if losesReplies { throw APIError.network }
    return kept
  }

  private func knows(_ draft: UnsavedText) -> Bool {
    draft.over.contains(text) || draft.text.hasPrefix(text)
  }

  private func task(_ state: HandInTask.State) -> HandInTask {
    HandInTask(
      state: state, files: [], text: text, workID: "work", asksText: true, isText: false,
      isYearOpen: true)
  }

  func send(_ file: FileToSend) async throws -> (files: [HandedInFile], workID: String) {
    try note("send \(file.name)")
    return ([HandedInFile(kind: .photo, name: file.name)], "work")
  }

  func remove(_ name: String) async throws -> [HandedInFile] { [] }

  func handIn(_ draft: UnsavedText, asksText: Bool, pasted: Bool) async throws {
    try note("hand in \(draft.text)")
    guard knows(draft) else { throw SchoolRefusal(code: "REFUSED", reason: "changed") }
    (text, isHandedIn) = (draft.text, true)
  }

  func takeBack(_ workID: String) async throws {
    try note("take back")
    isHandedIn = false
  }

  func readPage(_ name: String, in workID: String) async throws -> String? { page }
}

@MainActor
private final class FakeDraft: DraftKeeping {
  var left: UnsavedText?
  func read() async -> UnsavedText? { left }
  func keep(_ left: UnsavedText) async { self.left = left }
  func forget() async { left = nil }
}
