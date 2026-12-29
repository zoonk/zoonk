import Foundation
import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Main's paste rule: what a paste into the goal's words becomes.
final class PastedMaterialTests: XCTestCase {
  func testAPasteOfAThousandUnitsIsMaterialAndOneLessStaysInTheWords() {
    let long = String(repeating: "a", count: 1_000)

    XCTAssertEqual(paste(long, into: ""), .text(long))
    XCTAssertEqual(paste(String(long.dropLast()), into: ""), .inline)
  }

  /// Nothing is cut at the words' limit: a paste that would pass it, after what it replaces, is
  /// material whole.
  func testAPastePastTheWordsLimitIsMaterialCountingWhatItReplaces() {
    let words = String(repeating: "w", count: 1_900)
    let pasted = String(repeating: "p", count: 150)

    XCTAssertEqual(paste(pasted, into: words), .text(pasted))
    XCTAssertEqual(paste(pasted, into: words, replacing: 100), .inline)
  }

  /// Typing one character is never a paste, even at the limit, which the field then holds.
  func testTypingOneCharacterAtTheLimitStaysTyping() {
    XCTAssertEqual(paste("x", into: String(repeating: "w", count: 2_000)), .inline)
  }

  /// Counted in UTF-16 units, as the field's limit counts them.
  func testLengthsCountUTF16Units() {
    let emoji = String(repeating: "📚", count: 500)

    XCTAssertEqual(paste(emoji, into: ""), .text(emoji))
  }

  func testALoneWebLinkIsALinkKeptWholeAndAnyOtherStaysInTheWords() {
    let url = "https://openstax.org/books/biology-2e/pages/1-introduction?utm=1#top"

    XCTAssertEqual(paste("  \(url)\n", into: "learn "), .link(url))
    XCTAssertEqual(paste("read \(url) first", into: ""), .inline)
    XCTAssertEqual(paste("ftp://example.com/notes", into: ""), .inline)
    XCTAssertEqual(paste("https://", into: ""), .inline)
  }

  /// Classified by what was pasted and what it replaced, never by a diff: a syllabus pasted over
  /// words it starts with keeps its start.
  func testAPasteOverASelectionKeepsWhatItStartsWith() {
    let words = "Biology: "
    let syllabus = "Biology: course notes\n" + String(repeating: "Cell cycle. ", count: 100)
    let edit = TextEdit(words, replacing: words.startIndex..<words.endIndex, with: syllabus)

    XCTAssertEqual(String(edit.inserted), syllabus)
    XCTAssertEqual(
      PastedMaterial(edit, limit: SentGoal.promptLimit),
      .text(syllabus.trimmingCharacters(in: .whitespacesAndNewlines)))
  }

  func testAPastedTextIsNamedByItsFirstLineWithWords() {
    XCTAssertEqual(
      PastedMaterial.title(of: "\n  \n  BIO 110 — Syllabus  \nWeek 1"), "BIO 110 — Syllabus")
  }

  func testALongFirstLineIsCutAtAWord() {
    let line = String(repeating: "mitosis ", count: 20)
    let title = PastedMaterial.title(of: line + "\nWeek 1")

    XCTAssertLessThanOrEqual(title.count, PastedMaterial.titleLength)
    XCTAssertTrue(title.hasSuffix("mitosis…"), title)
  }

  private func paste(_ pasted: String, into words: String, replacing: Int = 0) -> PastedMaterial {
    let start = words.index(words.endIndex, offsetBy: -replacing)
    return PastedMaterial(
      TextEdit(words, replacing: start..<words.endIndex, with: pasted), limit: SentGoal.promptLimit)
  }
}

/// Pasted text stays on the device until the learner sends; then it's added first, and the goal
/// goes only once it is.
@MainActor
final class MaterialComposerTests: XCTestCase {
  func testHeldTextIsAddedBeforeTheGoalGoesWithIt() async throws {
    let server = UploadServer()
    let onboarding = makeStore(server)
    let composer = MaterialComposer()
    let syllabus = "BIO 110 syllabus\n" + String(repeating: "Cell cycle. ", count: 100)

    XCTAssertTrue(paste(syllabus, into: composer, onboarding: onboarding))
    let uploadsWhileHeld = await server.uploads
    XCTAssertTrue(uploadsWhileHeld.isEmpty, "nothing leaves the device before the send")

    var sent: [AttachedSource]?
    composer.send(onboarding: onboarding) { sent = $0 }
    try await waitForTestCondition { !composer.isSending }

    let uploads = await server.uploads
    XCTAssertNil(composer.failure)
    XCTAssertEqual(uploads.map(\.kind), ["text"])
    XCTAssertEqual(uploads.first?.text, syllabus.trimmingCharacters(in: .whitespacesAndNewlines))
    XCTAssertEqual(uploads.first?.title, "BIO 110 syllabus", "named as its chip is")
    XCTAssertEqual(sent?.map(\.id), [UploadServer.sourceID])
    XCTAssertEqual(composer.items.first?.source?.id, UploadServer.sourceID)
  }

  func testAFailedAddSendsNothingAndKeepsTheChip() async throws {
    let server = UploadServer(fails: true)
    let onboarding = makeStore(server)
    let composer = MaterialComposer()

    XCTAssertTrue(
      paste(String(repeating: "Notes. ", count: 200), into: composer, onboarding: onboarding))

    var sent = false
    composer.send(onboarding: onboarding) { _ in sent = true }
    try await waitForTestCondition { !composer.isSending }

    XCTAssertFalse(sent)
    XCTAssertEqual(composer.items.count, 1)
    XCTAssertTrue(composer.items.first?.isHeld == true, "the chip stays, to send again")
    XCTAssertNotNil(composer.failure)
  }

  /// Leaving the box while its held text is still being added drops the send: the goal never goes
  /// for a visit the learner left, and the text keeps what it was added as.
  func testLeavingWhileHeldTextIsAddedSendsNothing() async throws {
    let server = UploadServer(holdsReply: true)
    let onboarding = makeStore(server)
    let composer = MaterialComposer()

    XCTAssertTrue(
      paste(String(repeating: "Notes. ", count: 200), into: composer, onboarding: onboarding))

    var sent = false
    composer.send(onboarding: onboarding) { _ in sent = true }
    try await waitForTestCondition { await !server.uploads.isEmpty }

    composer.leave()
    await server.reply()
    try await waitForTestCondition { composer.items.first?.source != nil }

    XCTAssertFalse(sent)
    XCTAssertFalse(composer.isSending)
    XCTAssertNil(composer.failure)
  }

  /// A send dropped by leaving mid-upload ends without freeing the box the next visit's send holds.
  func testASendDroppedMidUploadLeavesTheNextOneBusy() async throws {
    let onboarding = makeStore(UploadServer())
    let composer = MaterialComposer()
    let upload = TestGate()
    let answer = TestGate()
    var asked: [Int] = []

    composer.add(BoxMaterial(kind: .text, value: "Notes")) {
      await upload.wait()
      return AttachedSource(id: "notes", title: "Notes", readStatus: .readable)
    }
    composer.send(onboarding: onboarding) { _ in asked.append(1) }
    composer.leave()
    composer.send(onboarding: onboarding) { _ in
      asked.append(2)
      await answer.wait()
    }

    upload.open()
    try await answer.waitUntilHeld()
    XCTAssertTrue(composer.isSending)

    answer.open()
    try await waitForTestCondition { !composer.isSending }
    XCTAssertEqual(asked, [2])
  }

  /// Pasted text removed while the send adds it says nothing when adding it fails: the goal still
  /// goes, without it.
  func testTextRemovedMidSendThatFailsNeitherBlocksTheSendNorSaysWhy() async throws {
    let (composer, sent, server) = try await sendThenRemoveThePastedText(fails: true)

    await server.reply()
    try await waitForTestCondition { !composer.isSending }

    XCTAssertNil(composer.failure)
    XCTAssertEqual(sent.ids, [])
    XCTAssertTrue(composer.items.isEmpty)
  }

  /// Pasted text removed while the send adds it doesn't go with the goal once it's added.
  func testTextRemovedMidSendThatLandsStaysOut() async throws {
    let (composer, sent, server) = try await sendThenRemoveThePastedText(fails: false)

    await server.reply()
    try await waitForTestCondition { !composer.isSending }

    XCTAssertNil(composer.failure)
    XCTAssertEqual(sent.ids, [])
    XCTAssertTrue(composer.items.isEmpty)
  }

  /// Notes pasted, the goal sent with its words, then the notes taken out while they're added.
  private func sendThenRemoveThePastedText(fails: Bool) async throws -> (
    MaterialComposer, SentSources, UploadServer
  ) {
    let server = UploadServer(fails: fails, holdsReply: true)
    let onboarding = makeStore(server)
    let composer = MaterialComposer()
    let sent = SentSources()

    XCTAssertTrue(
      paste(String(repeating: "Notes. ", count: 200), into: composer, onboarding: onboarding))
    composer.send(words: "Pass biology", onboarding: onboarding) { sent.ids = $0.map(\.id) }
    try await waitForTestCondition { await !server.uploads.isEmpty }

    composer.remove(try XCTUnwrap(composer.items.first).id)
    return (composer, sent, server)
  }

  /// At the most a goal holds, a long paste is refused whole: nothing goes into the words, and no
  /// sixth piece is held.
  func testALongPasteAtTheMostAGoalHoldsIsRefusedWhole() {
    let onboarding = makeStore(UploadServer())
    let composer = MaterialComposer(
      items: (0..<AttachedSource.maxPerGoal).map { BoxMaterial(kind: .text, value: "Notes \($0)") })

    XCTAssertTrue(
      paste(String(repeating: "a", count: 1_500), into: composer, onboarding: onboarding))
    XCTAssertEqual(composer.items.count, AttachedSource.maxPerGoal)
  }

  /// At the uploads limit a lone link that fits stays in the words; one that doesn't is held as
  /// text, whole, rather than cut.
  func testACappedLinkThatDoesNotFitIsHeldAsText() {
    let onboarding = makeStore(UploadServer())
    let composer = MaterialComposer()
    let url = "https://example.com/syllabus"

    XCTAssertFalse(paste(url, into: composer, atUploadsLimit: true, onboarding: onboarding))
    XCTAssertTrue(composer.items.isEmpty)

    let words = String(repeating: "w", count: SentGoal.promptLimit - 10)
    XCTAssertTrue(
      paste(url, into: composer, words: words, atUploadsLimit: true, onboarding: onboarding))
    XCTAssertEqual(composer.items.map(\.kind), [.text])
    XCTAssertEqual(composer.items.first?.value, url)
  }

  /// Where the words are the material, as in Today's ask, a long paste's chip takes the typed
  /// words with it, the paste where it landed, so nothing typed is left behind it.
  func testALongPasteWhereTheWordsAreMaterialTakesTheTypedWordsWithIt() {
    let composer = MaterialComposer(capacity: 1)
    composer.words = "Exam on Friday. Chapters 3 and 4."
    let words = composer.words
    let caret = words.range(of: " Chapters")!.lowerBound
    let syllabus = String(repeating: "Cell cycle. ", count: 100)

    XCTAssertTrue(
      composer.paste(
        TextEdit(words, replacing: caret..<caret, with: syllabus), limit: SentGoal.promptLimit,
        isGuest: false, atUploadsLimit: false, wordsAreMaterial: true,
        onboarding: makeStore(UploadServer())))

    XCTAssertEqual(
      composer.items.map(\.value), ["Exam on Friday.\(syllabus) Chapters 3 and 4."])
    XCTAssertEqual(composer.words, "", "the chip holds them now")
  }

  /// Where the words are the material, a short paste is judged on its own and goes in the words,
  /// however long the notes typed around it are.
  func testAShortPasteIntoLongTypedNotesStaysInTheWords() {
    let composer = MaterialComposer(capacity: 1)
    composer.words = String(repeating: "Cell cycle. ", count: 85)
    let words = composer.words

    XCTAssertFalse(
      composer.paste(
        TextEdit(words, replacing: words.endIndex..<words.endIndex, with: "Mitosis and meiosis."),
        limit: PastedMaterial.maxTextLength, isGuest: false, atUploadsLimit: false,
        wordsAreMaterial: true, onboarding: makeStore(UploadServer())))

    XCTAssertEqual(composer.items, [])
    XCTAssertEqual(composer.words, words)
  }

  /// A link the API can't read says its page couldn't be read, not that it's a file of the wrong
  /// kind, and the line goes once a chip is removed.
  func testAnUnreadableLinkSaysItsPageAndRemovingAChipClearsIt() async throws {
    let onboarding = makeStore(UploadServer(status: .unprocessableContent))
    let notes = BoxMaterial(kind: .text, value: "Notes")
    let composer = MaterialComposer(items: [notes])

    XCTAssertTrue(paste("https://example.com/empty", into: composer, onboarding: onboarding))
    try await waitForTestCondition { !composer.isAdding }

    XCTAssertEqual(composer.items.map(\.id), [notes.id], "the link's chip leaves")
    XCTAssertEqual(
      composer.failure,
      .line(
        MaterialComposer.message(for: OnboardingError.unsupported, adding: .link),
        isFailure: false))
    XCTAssertNotEqual(
      MaterialComposer.message(for: OnboardingError.unsupported, adding: .link).key,
      MaterialComposer.message(for: OnboardingError.unsupported, adding: .file).key)

    composer.remove(notes.id)

    XCTAssertNil(composer.failure)
  }

  /// An answer's material is added in its language with no goal: the answer links it, so removing
  /// it first leaves nothing linked.
  func testMaterialIsAddedWithNoGoal() async throws {
    let server = UploadServer()
    let onboarding = makeStore(server)
    let composer = MaterialComposer(capacity: 1)
    composer.words = "Chapters 1 to 4"

    composer.send(
      words: composer.words, wordsAreMaterial: true, language: "pt", onboarding: onboarding
    ) { _ in }
    try await waitForTestCondition { !composer.isSending }

    let uploads = await server.uploads
    XCTAssertEqual(uploads.map(\.language), ["pt"])
    XCTAssertEqual(uploads.map(\.goalId), [nil])
  }

  /// Main's spend: a link counts as it starts, so what's left moves once, and a new read of the
  /// allowance takes over from there. Pasted text takes none.
  func testALinkCountsAnUploadAsItStartsUntilTheAllowanceIsReadAgain() async throws {
    let onboarding = makeStore(UploadServer())
    let composer = MaterialComposer()

    XCTAssertTrue(
      paste(String(repeating: "Notes. ", count: 200), into: composer, onboarding: onboarding))
    XCTAssertEqual(composer.spentUploads, 0)

    XCTAssertTrue(paste("https://example.com/syllabus", into: composer, onboarding: onboarding))
    XCTAssertEqual(composer.spentUploads, 1, "counted as it starts")

    try await waitForTestCondition { !composer.isAdding }
    XCTAssertEqual(composer.spentUploads, 1, "still counted until the allowance is read again")

    composer.allowanceRead()
    XCTAssertEqual(composer.spentUploads, 0)
  }

  func testReadingTheAllowanceKeepsTheOtherUploadUntilItLands() async throws {
    for first in [0, 1] {
      let composer = MaterialComposer()
      let files = [UploadGate(), UploadGate()]

      for (index, file) in files.enumerated() {
        composer.add(BoxMaterial(kind: .file, value: "\(index).pdf", isAdding: true)) {
          try await file.wait()
        }
      }

      try await waitForTestCondition { files.allSatisfy(\.isWaiting) }
      for index in [first, 1 - first] {
        let source = AttachedSource(id: "\(index)", title: "\(index).pdf", readStatus: .readable)
        files[index].open(.success(source))
        try await waitForTestCondition { !composer.items[index].isAdding }
        XCTAssertEqual(composer.spentUploads, index == first ? 2 : 1)
        composer.allowanceRead()
        XCTAssertEqual(composer.spentUploads, index == first ? 1 : 0)
      }
    }
  }

  func testOnlyTheFirstCopyOfAnUploadCounts() async throws {
    let composer = MaterialComposer()
    let source = AttachedSource(id: "notes", title: "notes.pdf", readStatus: .readable)

    for kind in [BoxMaterial.Kind.file, .link] {
      composer.add(BoxMaterial(kind: kind, value: "notes", isAdding: true)) { source }
      try await waitForTestCondition { !composer.isAdding }
      XCTAssertEqual(composer.spentUploads, 1)
    }
  }

  func testAddingNoMaterialGivesTheUploadBack() async throws {
    let failures: [Error] = [
      OnboardingError.unsupported, OnboardingError.unreadable(title: "notes.pdf"),
      OnboardingError.failed(.network), OnboardingError.failed(.unavailable), CancellationError(),
      OnboardingError.limit(OnboardingLimit(period: "day", resource: "upload", tier: "free")),
      OnboardingError.signUpRequired, OnboardingError.slowDown,
      OnboardingError.failed(.unauthorized),
    ]

    for error in failures {
      let composer = MaterialComposer()

      for kind in [BoxMaterial.Kind.file, .link] {
        composer.add(BoxMaterial(kind: kind, value: "notes", isAdding: true)) { throw error }
        XCTAssertEqual(composer.spentUploads, 1)

        try await waitForTestCondition { !composer.isAdding }
        XCTAssertEqual(composer.spentUploads, 0, "\(kind) after \(error)")
      }
    }
  }

  /// A guest's file past their bounds stays as a chip that says which, with no line under the
  /// box, and the words go without it. One too big to send was never counted.
  func testAGuestsFilePastTheirBoundsStaysAsItsChipAndIsNeverSent() async throws {
    let onboarding = makeStore(UploadServer())
    let composer = MaterialComposer(guestsAttach: true)
    let sent = SentSources()

    composer.add(BoxMaterial(kind: .file, value: "", isAdding: true)) {
      throw OnboardingError.guestMaterialBound(.size, title: "Lecture.pdf")
    }
    try await waitForTestCondition { !composer.isAdding }

    XCTAssertEqual(composer.items.map(\.overBound), [.size])
    XCTAssertEqual(composer.items.map(\.title), ["Lecture.pdf"])
    XCTAssertNil(composer.failure)
    XCTAssertEqual(composer.spentUploads, 0)

    composer.send(words: "Cells", onboarding: onboarding) { sent.ids = $0.map(\.id) }
    try await waitForTestCondition { !composer.isSending }

    XCTAssertEqual(sent.ids, [])
  }

  func testOversizedAndUnsupportedFilesAreRefusedBeforeAskingForAnUpload() async throws {
    let store = makeStore(UploadServer(status: .forbidden, tier: "free", period: "day"))
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: directory) }

    let pdf = directory.appendingPathComponent("notes.pdf")
    try Data().write(to: pdf)
    let file = try FileHandle(forWritingTo: pdf)
    try file.truncate(atOffset: 21 * 1024 * 1024)
    try file.close()

    for url in [pdf, directory.appendingPathComponent("clip.mp4")] {
      do {
        _ = try await store.attachFile(url)
        XCTFail("Should refuse this file")
      } catch {
        XCTAssertEqual(error as? OnboardingError, .unsupported)
      }
    }
  }

  func testFileSigningShowsTheActualUploadLimitAndCostsNothingWhenRefused() async throws {
    let cases: [(status: Int, tier: String, period: String, notice: HelpLimit)] = [
      (403, "guest", "day", .limitReached(period: .day, tier: .guest)),
      (402, "free", "day", .limitReached(period: .day, tier: .free)),
      (429, "plus", "rolling30Days", .usedUp(tier: .plus, availableAt: nil)),
    ]

    for item in cases {
      let server = UploadServer(
        status: .init(code: item.status), tier: item.tier, period: item.period)
      let store = makeStore(server)
      let composer = MaterialComposer()
      let notes = String(repeating: "Cell cycle. ", count: 110) + "Mitosis."
      XCTAssertTrue(paste(notes, into: composer, onboarding: store))
      composer.add(BoxMaterial(kind: .file, value: "notes.pdf", isAdding: true)) {
        try await store.attachFile(URL(fileURLWithPath: "/notes.pdf"))
      }
      try await waitForTestCondition { !composer.isAdding }
      XCTAssertEqual(composer.failure, .notice(item.notice))
      XCTAssertEqual(composer.items.map(\.value), [notes])
      XCTAssertEqual(composer.spentUploads, 0)
    }
  }

  /// A guest's pasted text the server finds past their bounds becomes a chip that says so and
  /// sends nothing; the next send goes without it.
  func testAGuestsHeldTextPastTheirBoundsStopsTheSendOnce() async throws {
    let server = UploadServer(status: .forbidden)
    let onboarding = makeStore(server)
    let composer = MaterialComposer(guestsAttach: true)
    let sent = SentSources()

    XCTAssertTrue(
      paste(String(repeating: "Notes. ", count: 200), into: composer, onboarding: onboarding))

    composer.send(words: "Cells", onboarding: onboarding) { sent.ids = $0.map(\.id) }
    try await waitForTestCondition { !composer.isSending }

    XCTAssertNil(sent.ids, "the first send stops on the refused chip")
    XCTAssertEqual(composer.items.map(\.overBound), [.characters])
    XCTAssertNil(composer.failure)

    composer.send(words: "Cells", onboarding: onboarding) { sent.ids = $0.map(\.id) }
    try await waitForTestCondition { !composer.isSending }

    XCTAssertEqual(sent.ids, [])
    let uploads = await server.uploads
    XCTAssertEqual(uploads.count, 1, "the refused text isn't sent again")
  }

  /// A file removed while the send waits on it says nothing when it fails: the send goes with
  /// the file that replaced it, and the refused upload is given back.
  func testAFileRemovedMidSendThatFailsNeitherBlocksTheSendNorSaysWhy() async throws {
    let (composer, sent, removed, notes) = try await sendThenRemoveTheFirstFile()

    removed.open(.failure(OnboardingError.slowDown))
    try await waitForTestCondition { composer.spentUploads == 1 }
    notes.open(.success(AttachedSource(id: "notes", title: "notes.pdf", readStatus: .readable)))
    try await waitForTestCondition { !composer.isSending }

    XCTAssertNil(composer.failure)
    XCTAssertEqual(sent.ids, ["notes"])
    XCTAssertEqual(composer.items.map(\.value), ["notes.pdf"])
  }

  /// A file removed while the send waits on it doesn't go with the goal when it lands.
  func testAFileRemovedMidSendThatLandsStaysOut() async throws {
    let (composer, sent, removed, notes) = try await sendThenRemoveTheFirstFile()

    removed.open(.success(AttachedSource(id: "old", title: "old.pdf", readStatus: .readable)))
    notes.open(.success(AttachedSource(id: "notes", title: "notes.pdf", readStatus: .readable)))
    try await waitForTestCondition { !composer.isSending }

    XCTAssertNil(composer.failure)
    XCTAssertEqual(sent.ids, ["notes"])
    XCTAssertEqual(composer.items.map(\.value), ["notes.pdf"])
  }

  /// The only file taken out while a send with no words waits on it: nothing is left, so nothing
  /// goes, not even a goal made up from no material.
  func testRemovingTheOnlyFileWhileAWordlessSendWaitsSendsNothing() async throws {
    let onboarding = makeStore(UploadServer())
    let composer = MaterialComposer()
    let upload = UploadGate()
    let file = BoxMaterial(kind: .file, value: "notes.pdf", isAdding: true)
    let sent = SentSources()

    composer.add(file) { try await upload.wait() }
    composer.send(onboarding: onboarding) { sent.ids = $0.map(\.id) }
    try await waitForTestCondition { upload.isWaiting }

    composer.remove(file.id)
    upload.open(.success(AttachedSource(id: "notes", title: "notes.pdf", readStatus: .readable)))
    try await waitForTestCondition { !composer.isSending }

    XCTAssertNil(sent.ids, "no goal goes")
    XCTAssertNil(composer.failure)
    XCTAssertTrue(composer.items.isEmpty)
  }

  /// A file attached while the send waits on another goes with the goal too.
  func testAFileAddedWhileTheSendWaitsGoesWithIt() async throws {
    let onboarding = makeStore(UploadServer())
    let composer = MaterialComposer()
    let first = UploadGate()
    let second = UploadGate()
    let sent = SentSources()

    composer.add(BoxMaterial(kind: .file, value: "syllabus.pdf", isAdding: true)) {
      try await first.wait()
    }
    composer.send(onboarding: onboarding) { sent.ids = $0.map(\.id) }
    try await waitForTestCondition { first.isWaiting }

    composer.add(BoxMaterial(kind: .file, value: "notes.pdf", isAdding: true)) {
      try await second.wait()
    }
    try await waitForTestCondition { second.isWaiting }
    first.open(
      .success(AttachedSource(id: "syllabus", title: "syllabus.pdf", readStatus: .readable)))
    try await waitForTestCondition { !composer.items[0].isAdding }
    XCTAssertTrue(composer.isSending, "still waits for the file added meanwhile")

    second.open(.success(AttachedSource(id: "notes", title: "notes.pdf", readStatus: .readable)))
    try await waitForTestCondition { !composer.isSending }

    XCTAssertNil(composer.failure)
    XCTAssertEqual(sent.ids, ["syllabus", "notes"])
  }

  /// While the goal waits on its material, its words stay focused and read but take neither typing
  /// nor a paste, so nothing is typed that the goal didn't go with.
  func testTheWordsAreReadOnlyWhileTheGoalWaits() async throws {
    let state = WordsState()
    let window = try show(WordsHost(state: state))
    try await waitForTestCondition { !self.requestViews(PastingTextView.self, in: window).isEmpty }
    let field = try XCTUnwrap(requestViews(PastingTextView.self, in: window).first)
    XCTAssertTrue(field.becomeFirstResponder())
    XCTAssertTrue(state.isFocused)

    state.isReadOnly = true
    try await waitForTestCondition { field.isReadOnly }
    let all = try XCTUnwrap(
      field.textRange(from: field.beginningOfDocument, to: field.endOfDocument))
    field.insertText("!")
    field.deleteBackward()
    field.setMarkedText("abc", selectedRange: NSRange(location: 3, length: 0))
    field.setAttributedMarkedText(
      NSAttributedString(string: "abc"), selectedRange: NSRange(location: 3, length: 0))
    field.replace(all, withText: "Draw")
    field.replace(all, withAttributedText: NSAttributedString(string: "Draw"))

    XCTAssertTrue(field.isSelectable, "still read")
    XCTAssertTrue(field.isFirstResponder, "still focused")
    XCTAssertFalse(state.focusLost, "never lost its focus on the way")
    XCTAssertFalse(
      field.canPerformAction(#selector(UIResponderStandardEditActions.paste(_:)), withSender: nil))
    XCTAssertNil(field.undoManager, "keeps the undo history for after the wait")
    XCTAssertEqual(state.words, "Pass biology")
    XCTAssertEqual(field.text, "Pass biology")
  }

  func testTodaysUploadKeepsTheDraftAndRetryWhenTheSheetResizes() async throws {
    let operation = "dismissGoalUploadRequest"
    var fixtures = try XCTUnwrap(
      JSONSerialization.jsonObject(with: StudyFixtures.data("learn")) as? [String: Any])
    var view = try XCTUnwrap(fixtures.removeValue(forKey: "mid-stage") as? [String: Any])
    view["quiet"] = ["kind": "uploadRequest"]
    view["goal"] = [
      "displayName": "Biology",
      "examDocument": "notice", "id": PageServer.goalID, "kind": "exam", "title": "ENEM",
    ]
    view["uploadRequest"] = [
      "examDocument": "notice", "goalId": PageServer.goalID, "goalKind": "exam",
      "language": "en", "reason": "unverified",
    ]
    let day = try JSONDecoder().decode(
      LearnView.self, from: JSONSerialization.data(withJSONObject: view))
    let visit = try await PageVisit(in: self, goal: .exam, holding: operation) {
      LearnGoalView(view: day).pageGoalSwitch()
    }
    visit.window.frame.size = CGSize(width: 420, height: 920)

    try await visit.activate(String(localized: "Upload", table: "Home"))
    try await waitForTestCondition {
      !self.requestViews(PastingTextView.self, in: visit.window).isEmpty
    }
    let field = try XCTUnwrap(requestViews(PastingTextView.self, in: visit.window).first)
    field.becomeFirstResponder()
    field.insertText("Statistics")
    let dismiss = String(localized: "Not now", table: "Home")
    try await visit.activate(dismiss)
    try await visit.server.held.waitUntilHeld()
    visit.window.frame.size.width = 1200
    try await waitForLayout(in: visit.window)
    try await visit.server.release()
    let failure = String(localized: .didntSave)
    try await waitForTestCondition { self.spoken(in: visit.window).contains(failure) }

    visit.window.frame.size.width = 420
    try await waitForLayout(in: visit.window)
    XCTAssertEqual(requestViews(PastingTextView.self, in: visit.window).first?.text, "Statistics")
    try await visit.activate(dismiss)
    try await waitForTestCondition {
      await visit.server.writes.filter { $0 == operation }.count == 2
    }
  }

  /// Today's ask takes the material itself in its words, so typing goes on past the goal's limit
  /// and the send adds all of it as text.
  func testTodaysAskTakesTypedNotesPastTheGoalsLimit() async throws {
    let server = UploadServer()
    let dependencies = AppDependencies.hosted(transport: server)
    let composer = MaterialComposer(capacity: 1)
    composer.words = String(repeating: "Cell cycle. ", count: 200)
    let request = LearnView.UploadRequest(
      examDocument: .guide, goalId: "goal", goalKind: .learn, language: "en",
      reason: .classMaterial, unreadableUpload: nil)
    let window = try show(
      LearnUploadRequestSection(
        request: request, answer: nil, composer: composer,
        dismissal: VisitRequest<Bool>(), open: {}, onAnswered: { _ in }, onRead: { _ in }
      )
      .paneSplit(true)
      .environment(
        LearnStore(
          api: StudyAPIStub(), cache: AppCache(session: dependencies.sessionStore))
      )
      .appDependencies(dependencies)
      .environment(AppRouter())
      .zoonkStyles())
    try await waitForTestCondition { !self.requestViews(PastingTextView.self, in: window).isEmpty }
    let field = try XCTUnwrap(requestViews(PastingTextView.self, in: window).first)
    field.becomeFirstResponder()
    field.selectedRange = NSRange(location: (field.text as NSString).length, length: 0)

    for character in " Mitosis" {
      field.insertText(String(character))
      try await waitForTestCondition { field.text == composer.words }
    }

    let notes = String(repeating: "Cell cycle. ", count: 200) + " Mitosis"
    XCTAssertEqual(composer.words, notes)

    // Return, as the keyboard's send key asks the field.
    _ = field.delegate?.textView?(
      field, shouldChangeTextIn: field.selectedRange, replacementText: "\n")
    try await waitForTestCondition { await !server.uploads.isEmpty }

    let uploads = await server.uploads
    XCTAssertEqual(uploads.map(\.kind), ["text"])
    XCTAssertEqual(uploads.map(\.text), [notes.trimmingCharacters(in: .whitespaces)])
  }

  /// Two files uploading, the goal sent, then the first taken out before its upload answers.
  private func sendThenRemoveTheFirstFile() async throws -> (
    MaterialComposer, SentSources, UploadGate, UploadGate
  ) {
    let onboarding = makeStore(UploadServer())
    let composer = MaterialComposer()
    let removed = UploadGate()
    let notes = UploadGate()
    let first = BoxMaterial(kind: .file, value: "old.pdf", isAdding: true)
    let sent = SentSources()

    composer.add(first) { try await removed.wait() }
    composer.add(BoxMaterial(kind: .file, value: "notes.pdf", isAdding: true)) {
      try await notes.wait()
    }
    composer.send(onboarding: onboarding) { sent.ids = $0.map(\.id) }
    try await waitForTestCondition { removed.isWaiting && notes.isWaiting }
    XCTAssertTrue(composer.isSending)

    composer.remove(first.id)
    return (composer, sent, removed, notes)
  }

  /// Uploads started since the read show as used: from three left the count shows, and at none
  /// the limit takes its place.
  func testUploadsStartedSinceTheReadShowAsUsed() {
    let allowance = PlanAllowance(
      tier: .free,
      items: LearnerAllowance(
        tier: "free",
        items: [
          .init(
            kind: .upload, remaining: 4, dailyLimit: nil, rollingLimit: nil, totalLimit: 10,
            usedToday: 6, usedLast30Days: 6, usedTotal: 6, availableAt: nil)
        ]))

    XCTAssertNil(allowance.shownUploads(), "four left doesn't show yet")
    XCTAssertEqual(allowance.shownUploads(spent: 1)?.allowance, Allowance(left: 3, total: 10))
    XCTAssertNil(allowance.shownUploads(spent: 1)?.limit)
    XCTAssertEqual(allowance.shownUploads(spent: 4)?.allowance, Allowance(left: 0, total: 10))
    XCTAssertNotNil(allowance.shownUploads(spent: 4)?.limit)
  }

  func testAnExpiredUploadAllowanceLetsTheServerDecideAgain() {
    let allowance = PlanAllowance(
      tier: .free,
      items: LearnerAllowance(
        tier: "free",
        items: [
          .init(
            kind: .upload, remaining: 0, dailyLimit: nil, rollingLimit: 10, totalLimit: nil,
            usedToday: 0, usedLast30Days: 10, usedTotal: 10, availableAt: .distantPast)
        ]))
    XCTAssertNil(MaterialComposer().shownUploads(allowance))
  }

  private func paste(
    _ pasted: String, into composer: MaterialComposer, words: String = "",
    atUploadsLimit: Bool = false, onboarding: OnboardingStore
  ) -> Bool {
    composer.paste(
      TextEdit(words, replacing: words.endIndex..<words.endIndex, with: pasted),
      limit: SentGoal.promptLimit, isGuest: false, atUploadsLimit: atUploadsLimit,
      onboarding: onboarding)
  }

  private func makeStore(_ server: UploadServer) -> OnboardingStore {
    AppDependencies.hosted(transport: server).onboardingStore
  }
}

@MainActor @Observable
private final class WordsState {
  var words = "Pass biology"
  var isReadOnly = false
  var isFocused = false {
    didSet { focusLost = focusLost || (oldValue && !isFocused) }
  }
  private(set) var focusLost = false
}

private struct WordsHost: View {
  @Bindable var state: WordsState

  var body: some View {
    MultilineTextField(
      text: $state.words, limit: SentGoal.promptLimit, label: Text(verbatim: "I want to"),
      isFocused: $state.isFocused, isReadOnly: state.isReadOnly, paste: { _ in true },
      onSubmit: {})
  }
}

/// What a send went with.
@MainActor
private final class SentSources {
  var ids: [String]?
}

/// One upload that answers only when the test opens it.
@MainActor
private final class UploadGate {
  private var continuation: CheckedContinuation<AttachedSource, Error>?

  var isWaiting: Bool { continuation != nil }

  func wait() async throws -> AttachedSource {
    try await withCheckedThrowingContinuation { continuation = $0 }
  }

  func open(_ result: Result<AttachedSource, Error>) {
    continuation?.resume(with: result)
    continuation = nil
  }
}

/// Answers `POST /v1/uploads` with one source, or fails it, and keeps what it was sent.
private actor UploadServer: ClientTransport {
  struct Upload: Decodable {
    let kind: String
    let text: String?
    let title: String?
    let language: String?
    let goalId: String?
  }

  static let sourceID = "00000000-0000-4000-8000-0000000000e1"

  private let status: HTTPResponse.Status
  private(set) var uploads: [Upload] = []
  /// Replies only once `reply()` is called.
  private var holdsReply = false
  private var held: CheckedContinuation<Void, Never>?

  init(fails: Bool = false, holdsReply: Bool = false) {
    status = fails ? .internalServerError : .created
    self.holdsReply = holdsReply
  }

  func reply() {
    holdsReply = false
    held?.resume()
    held = nil
  }

  private var refusal: String?

  init(status: HTTPResponse.Status, tier: String? = nil, period: String? = nil) {
    self.status = status
    if let tier, let period {
      refusal =
        #"{"error":{"code":"USAGE_LIMIT_REACHED","message":"Limit","details":{"limit":{"period":"\#(period)","resource":"upload","tier":"\#(tier)"}}}}"#
    }
  }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    if operationID == "createUploadToken", let refusal {
      return jsonResponse(refusal, status: status)
    }

    guard operationID == "createUpload", let body else {
      return (HTTPResponse(status: .notFound), nil)
    }

    uploads.append(
      try JSONDecoder().decode(Upload.self, from: try await Data(collecting: body, upTo: .max)))

    if holdsReply {
      await withCheckedContinuation { held = $0 }
    }

    if status == .forbidden {
      return jsonResponse(
        #"{"error":{"code":"SIGN_UP_REQUIRED","message":"Too much text","details":{"bound":"characters"}}}"#,
        status: status)
    }

    if status == .unprocessableContent {
      return jsonResponse(
        #"{"error":{"code":"UNSUPPORTED","message":"Nothing to read"}}"#, status: status)
    }

    if status != .created {
      return (HTTPResponse(status: status), nil)
    }

    return jsonResponse(
      #"{"checkingVisibility":false,"source":{"fetchedAt":"2026-12-09T12:00:00.000Z","id":"\#(Self.sourceID)","kind":"upload","language":"en","mimeType":"text/plain","publisher":null,"readStatus":"readable","reusePolicy":null,"title":"BIO 110 syllabus","url":null,"validUntil":null,"visibility":"private"}}"#,
      status: .created)
  }
}
