import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Core's `countWritingLines` gives these counts and offsets; the writer, the result and the
/// server must agree on where the board stops reading.
final class WritingLinesTests: XCTestCase {
  private struct SharedCase: Decodable {
    let charactersPerLine: Int
    let maxCharactersPerLine: Int
    let limit: Int?
    let text: String
    let estimatedLines: Int
    let ignoredFrom: Int?
  }

  func testMatchesCoresSharedCases() throws {
    let file = testSourceURL()
      .deletingLastPathComponent()
      .appending(path: "../../../packages/core/src/exams/essays/_test-utils/writing-lines.json")
    let cases = try JSONDecoder().decode([SharedCase].self, from: Data(contentsOf: file))

    XCTAssertFalse(cases.isEmpty)

    for item in cases {
      XCTAssertEqual(
        WritingLines.count(
          item.text, charactersPerLine: item.charactersPerLine,
          maxCharactersPerLine: item.maxCharactersPerLine, limit: item.limit),
        .init(estimatedLines: item.estimatedLines, ignoredFrom: item.ignoredFrom),
        item.text.debugDescription)
    }
  }

  /// Core places marks by JavaScript's UTF-16 offsets, which can fall inside a character.
  func testAMarkInsideACharacterTakesInTheWholeCharacter() throws {
    let cases: [(text: String, errors: String, marked: [String])] = [
      // "cafe" ends between the "e" and its accent.
      (
        "cafe\u{301} teh",
        #"[{"correction":"café","kind":"accent","quote":"cafe","start":0},{"correction":"the","kind":"spelling","quote":"teh","start":6}]"#,
        ["cafe\u{301}", "teh"]
      ),
      // A mark starting on the second half of a thumbs-up and ending inside its skin tone.
      (
        "👍🏽 ok",
        #"[{"correction":"x","kind":"style","quote":"x","start":1}]"#,
        ["👍🏽"]
      ),
      // A mark ending between a family's members.
      (
        "👨‍👩‍👧 go",
        #"[{"correction":"x","kind":"style","quote":"xxx","start":0}]"#,
        ["👨‍👩‍👧"]
      ),
    ]

    for item in cases {
      let grade = try decode(WritingResult.self, Self.levels(ignoredFrom: nil, errors: item.errors))
      let pieces = WritingMarks.pieces(grade: grade, text: item.text)
      let utf16 = Array(item.text.utf16)
      let marked = pieces.filter { $0.error != nil }.map {
        String(decoding: utf16[$0.start..<$0.end], as: UTF16.self)
      }

      XCTAssertEqual(marked, item.marked, item.text.debugDescription)
      XCTAssertEqual(
        pieces.map { String(decoding: utf16[$0.start..<$0.end], as: UTF16.self) }.joined(),
        item.text, "the whole text is still shown")
    }
  }

  func testAMarkThatDoesntFitTheTextIsLeftOutAndTheTextStaysReadable() throws {
    let grade = try decode(
      WritingResult.self,
      Self.levels(
        ignoredFrom: 99,
        errors:
          #"[{"correction":"x","kind":"style","quote":"far beyond","start":40},{"correction":"x","kind":"style","quote":"a","start":-3}]"#
      ))

    let pieces = WritingMarks.pieces(grade: grade, text: "e\u{301}🙂 short")

    XCTAssertEqual(pieces.map(\.error), [nil])
    XCTAssertEqual(pieces.map(\.ignored), [false])
    XCTAssertFalse(
      WritingMarks.attributed(
        grade: grade, lines: 30, text: "e\u{301}🙂 short", noteFont: .body
      ).characters.isEmpty)
  }

  static func levels(ignoredFrom: Int?, errors: String) -> String {
    """
    {"kind":"levels","criteria":[{"comment":"Clear.","id":"c1","level":"strong","name":"Content",\
    "quote":null}],"errors":\(errors),"ignoredFrom":\(ignoredFrom.map(String.init) ?? "null"),\
    "nextStep":null,"progress":null,"guide":{"steps":[]}}
    """
  }
}

/// Every result is one shape: levels carry no numbers; points carry ranges.
final class WritingResultDecodingTests: XCTestCase {
  func testWrittenSubjectCanHaveADifferentNameFromItsScoringPart() throws {
    let practice = try decode(
      GoalPlan.WrittenPractice.self,
      """
      {
        "cadence":"weekly","lessonsBetween":{"weekly":15,"biweekly":30},"parts":["Written test"],"subjects":[{
          "answers":[],"trend":[],"points":{"name":"Written test","max":100,"tasks":[]}
        }]
      }
      """)
    let subject = try decode(
      SyllabusSubject.self,
      """
      {
        "areas":["Writing"],"chapters":[],"covers":[],"group":"Written test (P2)","key":"writing",
        "lessonsDone":0,
        "lessonsKnown":0,"lessonsTotal":1,"matrix":[],"name":"Writing","sharedWith":[],"shortName":"Writing",
        "source":"notice","topics":[],"writtenPart":"Written test"
      }
      """)

    XCTAssertEqual(practice.subject(for: subject)?.points.name, "Written test")
  }

  func testOptionalStudyInAWrittenPartsAreaIsNotThatPart() throws {
    let practice = try decode(
      GoalPlan.WrittenPractice.self,
      """
      {
        "cadence":"weekly","lessonsBetween":{"weekly":15,"biweekly":30},"parts":["Essay"],"subjects":[{
          "answers":[],"trend":[],"points":{"name":"Essay","max":100,"tasks":[]}
        }]
      }
      """)
    let optional = try decode(
      SyllabusSubject.self,
      """
      {
        "areas":["Essay"],"chapters":[],"covers":[],"extra":true,"key":"essay-2",
        "lessonsDone":0,"lessonsKnown":0,"lessonsTotal":1,"matrix":[],"name":"Essay","sharedWith":[],
        "shortName":"Essay","source":"plan","topics":[]
      }
      """)

    XCTAssertNil(practice.subject(for: optional))
  }

  func testAPointsResultKeepsItsRangesAndRows() throws {
    let grade = try decode(WritingResult.self, Self.points(zeroReason: "null"))

    XCTAssertEqual(grade.points?.total, WritingRange(high: 19.4, low: 16.2))
    XCTAssertEqual(grade.points?.deduction, WritingRange(high: 0.35, low: 0.35))
    XCTAssertEqual(grade.points?.rows.first?.max, 9.5)
    XCTAssertNil(grade.zeroReason)
  }

  /// Core decides which screens a result walks through; each case is a real grader's output, so a
  /// learner's walk shows what main's shows for the same grade.
  func testEveryWalkInCoresSharedFixtureDecodesToMainsScreens() throws {
    struct Case: Decodable {
      let grade: WritingResult
    }

    let file = testSourceURL().deletingLastPathComponent()
      .appending(path: "../../../packages/core/fixtures/writing-guides.json")
    let cases = try JSONDecoder().decode([String: Case].self, from: Data(contentsOf: file))
    let expected: [String: [WritingWalkScreen]] = [
      "ordinary": [.score, .fix, .corrections, .everything],
      "fullMarks": [.score, .everything],
      "errorsOnly": [.score, .corrections, .everything],
      "zero": [.score, .zero],
      "tooShort": [.short],
      "lineLimit": [.score, .limit, .everything],
      "levelsOnly": [.fix, .everything],
      "levelsComplete": [.score, .fix, .everything],
      "oneCriterion": [.score, .fix, .corrections, .everything],
      "fallbackStep": [.score, .fix, .corrections, .everything],
      "rewriteProgress": [.score, .fix, .everything],
      "olderStep": [.score, .fix, .everything],
      "topBand": [.score, .everything],
      "repeatedEarned": [.score, .fix, .everything],
    ]

    for (name, screens) in expected {
      XCTAssertEqual(WritingWalkScreen.screens(try XCTUnwrap(cases[name]).grade), screens, name)
    }

    let grade = { (name: String) in try XCTUnwrap(cases[name]).grade }

    // Nothing to change at the top award, unless this device kept edits for a rewrite.
    XCTAssertFalse(try grade("fullMarks").canRewrite(unsent: false))
    XCTAssertTrue(try grade("fullMarks").canRewrite(unsent: true))
    XCTAssertTrue(try grade("errorsOnly").canRewrite(unsent: false))
    XCTAssertTrue(try grade("zero").isUngraded)
    XCTAssertTrue(try grade("tooShort").isUngraded)
    XCTAssertFalse(try grade("lineLimit").isUngraded)
    // An answer opened again opens on the row its fix is in: the criterion, or for one that sums
    // up the items, that criterion's own row.
    XCTAssertEqual(WritingWalk.reopenedRows(try grade("ordinary")), ["criterion-c5"])
    XCTAssertEqual(WritingWalk.reopenedRows(try grade("oneCriterion")), ["criterion-content"])
    XCTAssertEqual(WritingWalk.reopenedRows(try grade("tooShort")), [])
    // Older answers have no title: the criterion names the fix, and a quote not in the text is gone.
    XCTAssertNil(try grade("olderStep").nextStep?.title)
    XCTAssertNil(try grade("olderStep").stepQuote)
    XCTAssertEqual(try grade("olderStep").focusCriterion?.id, "c2")
    XCTAssertNotNil(try grade("fallbackStep").stepQuote)
  }

  func testAHeadlineRangeRoundsOutwardSoItNeverClaimsMoreThanItsParts() {
    XCTAssertEqual(
      WritingLabels.roundedOutward(.init(high: 17.41, low: 12.06), decimals: 1),
      .init(high: 17.5, low: 12.0))
    XCTAssertEqual(
      WritingLabels.roundedOutward(.init(high: 0.3, low: 0.3), decimals: 1),
      .init(high: 0.3, low: 0.3))
    XCTAssertEqual(
      WritingLabels.range(.init(high: 26.2, low: 22.8), decimals: 0, headline: true), "22–27")
    XCTAssertEqual(
      WritingLabels.range(.init(high: 27, low: 24), decimals: 1, headline: true), "24.0–27.0")
  }

  func testEveryOtherRangeRoundsEachEndToTheNearestAtItsScalesDecimals() {
    XCTAssertEqual(WritingLabels.range(.init(high: 26.2, low: 22.8), decimals: 0), "23–26")
    XCTAssertEqual(WritingLabels.range(.init(high: 1.34, low: 1.26), decimals: 1), "1.3")
    XCTAssertEqual(
      WritingLabels.range(.init(high: 1.25, low: 1.25), of: 1.25, decimals: 2), "1.25 of 1.25")
    XCTAssertEqual(
      WritingLabels.range(.init(high: 18.6, low: 18.1)), "18–19",
      "A scale the server sends no decimals for is whole points")
  }

  func testAMinimumInPercentIsSaidInThePartsPoints() throws {
    let part = try decode(
      WrittenPartPoints.self,
      #"{"max":40,"minimum":{"unit":"percent","value":50},"name":"Written test","range":{"low":10,"high":15},"standing":"below","tasks":[]}"#
    )

    XCTAssertEqual(part.minimumPoints, 20)
  }

  func testATaskWaitingForAnExamChoiceSaysWhichAndTheOthersStayOpen() throws {
    let practice = try decode(
      GoalPlan.WrittenPractice.self,
      """
      {
        "cadence":"weekly","lessonsBetween":{"weekly":15,"biweekly":30},"parts":["Written test"],"subjects":[{
          "answers":[],"trend":[],"points":{"name":"Written test","max":100,"tasks":[
            {"key":"short","max":30,"name":"Short question","range":null},
            {"key":"long","max":70,"name":"Long question","range":null}
          ]},
          "writeActions":[
            {"availability":{"status":"available"},"taskKey":"short"},
            {"availability":{"status":"needsChoice","choiceGroups":["Specialty"]},"taskKey":"long"}
          ]
        }]
      }
      """)

    let choice = try XCTUnwrap(practice.subjects?.first?.pendingChoice)
    XCTAssertEqual(choice.groups, ["Specialty"])
    XCTAssertFalse(choice.all)
    XCTAssertEqual(choice.task, "Long question")
    XCTAssertEqual(practice.subjects?.first?.shownScale, .levels)
  }

  func testAnUnknownKindIsAFailedReadNotAMadeUpGrade() {
    XCTAssertThrowsError(
      try decode(
        WritingResult.self,
        WritingLinesTests.levels(ignoredFrom: nil, errors: "[]")
          .replacingOccurrences(of: #""levels""#, with: #""stars""#)))
  }

  func testAStartReadsEachOfItsAnswers() throws {
    XCTAssertEqual(
      try WritingStartWire.recode(Wire(status: "ready", admissionId: "a1")),
      .ready(admissionId: "a1"))
    XCTAssertEqual(
      try WritingStartWire.recode(Wire(status: "writing", runId: "wrun_1")),
      .writing(generationId: "wrun_1"))
    XCTAssertEqual(
      try WritingStartWire.recode(Wire(status: "limitReached", returnsOn: "2026-11-21")),
      .limitReached(returnsOn: "2026-11-21", task: nil))
  }

  static func points(zeroReason: String) -> String {
    """
    {"kind":"points","criteria":[{"comment":"Names two powers.","id":"a2","level":"partial",\
    "name":"Powers of the Court","quote":"The Court matters."}],"errors":[],"ignoredFrom":null,\
    "nextStep":{"criterionId":"a2","example":null,"kind":"criterion","quote":"The Court matters.",\
    "text":"Name at least two powers.","title":null},"progress":{"fixed":[],"persists":["a2"]},\
    "guide":{"steps":[{"kind":"score","comment":null},{"kind":"fix"}]},\
    "content":{"high":19.75,"low":16.55},"deduction":{"high":0.35,"low":0.35},"max":30,\
    "rows":[{"earned":4.75,"id":"a2","max":9.5}],"total":{"high":19.4,"low":16.2},\
    "zeroReason":\(zeroReason)}
    """
  }

  private struct Wire: Encodable {
    var status: String
    var admissionId: String?
    var runId: String?
    var returnsOn: String?
  }
}

/// What a learner writes is never lost: a draft saved elsewhere, a late save's answer, a lost
/// grade, the network going away or a paste too long for the server each keep what was typed.
@MainActor
final class WritingDraftTests: XCTestCase {
  private let blockId = "01a1fac7-1f8c-7827-b3b7-6f5f50afc190"
  private static let admission = "00000000-0000-4000-8000-0000000000a1"
  private lazy var defaults = ownDefaults()

  func testAnEditBelongsToItsAdmissionAndWinsOnlyOverTheRevisionItWasTypedOn() {
    let saved = WritingDraft(admissionId: "a1", revision: 2, text: "Saved elsewhere.")
    let recover = { (kept: KeptWriting.Kept?) in
      KeptWriting.recover(kept, saved: saved, admissionId: "a1", latest: nil)
    }

    XCTAssertEqual(
      recover(.init(admissionId: "a1", base: 2, text: "Typed here.")), .kept("Typed here."))
    XCTAssertEqual(
      recover(.init(admissionId: "a1", base: 1, text: "Typed here.")), .conflict("Typed here."),
      "A newer draft saved elsewhere is the learner's call, never dropped")
    XCTAssertEqual(recover(.init(admissionId: "a1", base: 1, text: "Saved elsewhere.")), .saved)
    XCTAssertEqual(recover(nil), .saved)
    XCTAssertEqual(
      recover(.init(admissionId: "old", base: 9, text: "First answer.")), .saved,
      "A first draft is never offered for a rewrite started since, whatever its revision")
  }

  func testAClearedAnswerStaysCleared() {
    XCTAssertEqual(
      KeptWriting.recover(
        .init(admissionId: "a1", base: 3, text: ""),
        saved: .init(admissionId: "a1", revision: 3, text: "old"), admissionId: "a1", latest: nil),
      .kept(""))
  }

  func testAnEditTypedWhileItsOwnSaveLandedBuildsOnThatSave() {
    let kept = KeptWriting.Kept(
      admissionId: "a1", base: 0, text: "second", sending: "first")

    XCTAssertEqual(
      KeptWriting.recover(
        kept, saved: .init(admissionId: "a1", revision: 1, text: "first"), admissionId: "a1",
        latest: nil),
      .kept("second"))
  }

  func testEditsAfterAGradedAnswerWaitForTheRewrite() {
    let kept = KeptWriting.Kept(admissionId: "a1", base: 2, text: "Edited after.")

    XCTAssertEqual(
      KeptWriting.recover(kept, saved: nil, admissionId: nil, latest: ("g", "Graded.")),
      .afterGrading(.init(text: "Edited after.", over: "g")))
    XCTAssertEqual(
      KeptWriting.recover(
        .init(admissionId: "a1", base: 2, text: "Graded."), saved: nil, admissionId: nil,
        latest: ("g", "Graded.")),
      .saved)
  }

  func testEditsKeptAfterGradingWaitForTheBlocksNextRewriteWhateverItsAdmission() {
    let kept = KeptWriting.Kept(
      admissionId: "a1", base: 2, text: "Edited after A.", graded: "attempt-a")

    XCTAssertEqual(
      KeptWriting.recover(kept, saved: nil, admissionId: "a2", latest: ("attempt-b", "B.")),
      .afterGrading(.init(text: "Edited after A.", over: "attempt-a")),
      "Another device's graded rewrite since doesn't make them unreachable")
    XCTAssertEqual(
      KeptWriting.recover(
        kept, saved: .init(admissionId: "a3", revision: 2, text: "Begun elsewhere."),
        admissionId: "a3", latest: ("attempt-b", "B.")),
      .conflict("Edited after A."), "Over a rewrite begun elsewhere, the learner picks")
  }

  func testAFirstDraftKeptHereNeverGoesOverARewriteStartedElsewhere() async {
    KeptWriting.keep(
      .init(admissionId: Self.admission, base: 9, text: "The first answer."), blockId: blockId,
      in: defaults)
    let server = WritingServer(draft: .init(revision: 0, text: ""))
    let api = ExamAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: server))
    let store = ExamStore(api: api, cache: AppCache(session: .preview(account: .writingTest)))
    let view = try! decode(
      EssayView.self,
      Self.essay(blockId: blockId, draft: "null", drafts: "[]")
        .replacingOccurrences(
          of: #"{"blockId""#,
          with: #"{"admissionId":"00000000-0000-4000-8000-0000000000a2","blockId""#))
    let writer = EssayWriter(store: store, view: view, admissionId: nil, defaults: defaults)

    await writer.flush()

    XCTAssertEqual(writer.text, "")
    let saves = await server.saves
    XCTAssertEqual(saves.count, 0, "Closing saves nothing of the first answer")
  }

  func testADraftSavedElsewhereStopsSavingUntilTheLearnerPicks() async {
    let server = WritingServer(draft: .init(revision: 3, text: "Saved on the phone."))
    let writer = makeWriter(server, draftRevision: 1, draftText: "Started.")

    writer.write("My edit, typed offline.")
    await writer.flush()
    await writer.flush()

    var saves = await server.saves
    XCTAssertEqual(saves.map(\.revision), [1], "Nothing goes over the other draft unasked")
    XCTAssertEqual(writer.conflict?.text, "Saved on the phone.")
    XCTAssertEqual(writer.text, "My edit, typed offline.")
    XCTAssertEqual(KeptWriting.read(blockId, in: defaults)?.text, "My edit, typed offline.")
    XCTAssertFalse(writer.canSend)

    await writer.keepThisOne()

    saves = await server.saves
    XCTAssertEqual(saves.last?.revision, 3, "Kept from the server's current revision")
    let stored = await server.draft
    XCTAssertEqual(stored.text, "My edit, typed offline.")
    XCTAssertNil(writer.conflict)
    XCTAssertNil(KeptWriting.read(blockId, in: defaults), "Saved, so nothing is left to recover")
  }

  func testUsingTheOtherDraftReplacesTheTextHere() async {
    let server = WritingServer(draft: .init(revision: 3, text: "Saved on the phone."))
    let writer = makeWriter(server, draftRevision: 1, draftText: "Started.")

    writer.write("My edit.")
    await writer.flush()
    writer.useTheOther()
    await writer.flush()

    XCTAssertEqual(writer.text, "Saved on the phone.")
    XCTAssertNil(writer.conflict)
    let saves = await server.saves
    XCTAssertEqual(saves.count, 1, "The other draft is already saved")
    XCTAssertNil(KeptWriting.read(blockId, in: defaults))
  }

  func testASavesAnswerNeverErasesNewerTyping() async {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."), holdsSaves: true)
    let writer = makeWriter(server, draftRevision: 1, draftText: "Started.")

    writer.write("first")
    let saving = Task { await writer.flush() }
    await server.waitForSaves(1)
    writer.write("first plus a new paragraph")
    await server.releaseSaves()
    _ = await saving.value

    XCTAssertEqual(writer.text, "first plus a new paragraph")
    let kept = KeptWriting.read(blockId, in: defaults)
    XCTAssertEqual(kept?.admissionId, Self.admission)
    XCTAssertEqual(kept?.base, 2)
    XCTAssertEqual(kept?.text, "first plus a new paragraph")

    await writer.flush()
    let stored = await server.draft
    XCTAssertEqual(stored, .init(revision: 3, text: "first plus a new paragraph"))
  }

  func testASavesAnswerKeepsAnotherWindowsDraft() async {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."), holdsSaves: true)
    let first = makeWriter(server, draftRevision: 1, draftText: "Started.")
    let second = makeWriter(server, draftRevision: 1, draftText: "Started.")

    first.write("First window")
    let saving = Task { await first.flush() }
    await server.waitForSaves(1)
    second.write("Unsaved in the second window")
    await server.releaseSaves()
    _ = await saving.value

    XCTAssertEqual(KeptWriting.read(blockId, in: defaults)?.text, "Unsaved in the second window")
  }

  func testItsOwnSaveThatLandedWithItsAnswerLostIsBuiltOn() async {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."), losesFirstAnswer: true)
    let writer = makeWriter(server, draftRevision: 1, draftText: "Started.")

    writer.write("first")
    await writer.flush()
    writer.write("first and second")
    await writer.flush()

    XCTAssertNil(writer.conflict)
    let stored = await server.draft
    XCTAssertEqual(stored, .init(revision: 3, text: "first and second"))
  }

  func testTextTypedOfflineIsSavedWhenTheConnectionReturnsWithoutAnotherKeystroke() async throws {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."), failsSaves: 1)
    let writer = makeWriter(server, draftRevision: 1, draftText: "Started.")

    writer.write("Typed on the train.")
    await writer.flush()
    XCTAssertTrue(writer.saveFailed)

    try await waitForTestCondition("The retry never cleared the failed save") {
      !writer.saveFailed
    }

    let stored = await server.draft
    XCTAssertEqual(stored.text, "Typed on the train.")
  }

  func testNothingTypedWhileGradingIsLost() async {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."), holdsGrading: true)
    let writer = makeWriter(server, draftRevision: 1, draftText: "Started.")

    writer.write("first")
    let sending = Task { await writer.send() }
    await server.waitForGrading()
    writer.write("first plus correction")
    XCTAssertEqual(writer.text, "first", "The field is read-only while its text is graded")
    await server.releaseGrading()
    await sending.value

    XCTAssertEqual(writer.latest?.text, "first")
    XCTAssertEqual(writer.mode, .result)
  }

  func testARetryAfterALostGradeKeepsTheEditsMadeSince() async {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."), losesFirstGrade: true)
    let writer = makeWriter(server, draftRevision: 1, draftText: "Started.")

    writer.write("A")
    await writer.send()
    XCTAssertEqual(writer.status, .failed)

    writer.write("A, improved")
    await writer.send()

    XCTAssertEqual(writer.latest?.text, "A", "The grade is the first text's")
    XCTAssertEqual(writer.editsAfterGrading?.text, "A, improved")
    XCTAssertEqual(KeptWriting.read(blockId, in: defaults)?.text, "A, improved")

    await writer.rewrite()
    XCTAssertEqual(writer.text, "A, improved", "The rewrite starts from the edits")
    XCTAssertNil(writer.editsAfterGrading)
  }

  func testAReplayedGradeAfterReopeningKeepsTheEditsForARewrite() async {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."), losesFirstGrade: true)
    let first = makeWriter(server, draftRevision: 1, draftText: "Started.")

    first.write("A")
    await first.send()
    XCTAssertEqual(first.status, .failed)
    first.write("A, improved")
    await first.flush()
    XCTAssertEqual(KeptWriting.read(blockId, in: defaults)?.text, "A, improved")

    // The reopened screen starts from the cached draft and the edits kept on this device. The
    // replay names its own answer, so a block that can't be read again doesn't fail it.
    let reopened = makeWriter(server, draftRevision: 2, draftText: "A")
    XCTAssertEqual(reopened.text, "A, improved")
    await server.readAfterNextGrade(.fail)
    await reopened.send()

    let submitted = await server.submitted
    XCTAssertEqual(submitted.map(\.admissionId), [Self.admission, Self.admission])
    XCTAssertEqual(submitted.map(\.text), ["A", "A, improved"])
    XCTAssertEqual(reopened.status, .idle)
    XCTAssertEqual(reopened.mode, .result)
    XCTAssertEqual(reopened.latest?.text, "A")
    XCTAssertEqual(reopened.editsAfterGrading?.text, "A, improved")
    XCTAssertEqual(KeptWriting.read(blockId, in: defaults)?.text, "A, improved")

    await reopened.rewrite()
    XCTAssertEqual(reopened.text, "A, improved")
  }

  func testARewriteRefusedForAnAnswerGradedElsewhereShowsTheNewerOneAndKeepsTheEditsForItsRewrite()
    async throws
  {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."), losesFirstGrade: true)
    let original = Self.store(server)
    let loaded = original.essay(blockId: blockId)
    await loaded.refresh()
    let writer = EssayWriter(
      store: original, view: try XCTUnwrap(loaded.value), admissionId: nil, defaults: defaults)

    writer.write("A")
    await writer.send()
    await server.rewriteElsewhere(.graded("B, written elsewhere"))
    writer.write("A, improved")
    var duringRefresh: EssayWriter?
    await server.readAfterNextGrade(
      .inspect { [defaults] in
        await writer.flush()
        duringRefresh = loaded.value.map {
          EssayWriter(store: original, view: $0, admissionId: nil, defaults: defaults)
        }
      })
    await writer.send()

    XCTAssertEqual(duringRefresh?.latest?.text, "B, written elsewhere")
    XCTAssertEqual(
      duringRefresh?.editsAfterGrading, .init(text: "A, improved", over: WritingServer.firstAttempt)
    )

    // Both answers have the same grade: the one shown is still the one sent here.
    XCTAssertEqual(writer.status, .idle)
    XCTAssertEqual(writer.mode, .result)
    XCTAssertEqual(writer.latest?.attemptId, WritingServer.firstAttempt)
    XCTAssertEqual(writer.latest?.text, "A")
    XCTAssertEqual(writer.editsAfterGrading?.text, "A, improved")

    await writer.rewrite()

    var starts = await server.starts
    XCTAssertEqual(starts, [WritingServer.firstAttempt], "Nothing starts without a press")
    XCTAssertEqual(writer.mode, .result)
    XCTAssertEqual(writer.answers.map(\.text), ["B, written elsewhere", "A"])
    XCTAssertEqual(writer.editsAfterGrading?.text, "A, improved")

    // Leaving and coming back, the newer answer's rewrite offers the edits beside its own text.
    let store = Self.store(server)
    let essay = store.essay(blockId: blockId)
    await essay.refresh()
    let reopened = EssayWriter(
      store: store, view: essay.value!, admissionId: nil, defaults: defaults)

    XCTAssertEqual(reopened.latest?.text, "B, written elsewhere")
    XCTAssertEqual(
      reopened.editsAfterGrading, .init(text: "A, improved", over: WritingServer.firstAttempt))

    await reopened.rewrite()

    starts = await server.starts
    XCTAssertEqual(starts, [WritingServer.firstAttempt, WritingServer.otherAttempt])
    XCTAssertEqual(reopened.mode, .write)
    XCTAssertEqual(reopened.text, "A, improved")
    XCTAssertEqual(reopened.conflict?.text, "B, written elsewhere")

    // The app is killed before the learner picks: the next rewrite asks again, and nothing saved.
    await essay.refresh()
    let again = EssayWriter(
      store: store, view: essay.value!, admissionId: nil, defaults: defaults)

    XCTAssertEqual(again.mode, .result)
    XCTAssertEqual(
      again.editsAfterGrading, .init(text: "A, improved", over: WritingServer.firstAttempt))

    await again.rewrite()

    XCTAssertEqual(again.text, "A, improved")
    XCTAssertEqual(again.conflict?.text, "B, written elsewhere")
    let saves = await server.saves.filter { $0.admissionId == WritingServer.thirdAdmission }
    XCTAssertEqual(saves.count, 0, "Nothing saves before the learner picks")

    await again.keepThisOne()

    let stored = await server.draft
    XCTAssertEqual(stored.text, "A, improved")
  }

  func testANewerAnswerThatAlreadyHoldsTheEditsKeptHereLeavesNothingToRewriteFrom() async {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."), losesFirstGrade: true)
    let writer = makeWriter(server, draftRevision: 1, draftText: "Started.")

    writer.write("A")
    await writer.send()
    await server.rewriteElsewhere(.graded("A, improved"))
    writer.write("A, improved")
    await writer.send()
    XCTAssertEqual(writer.editsAfterGrading?.text, "A, improved")

    await writer.rewrite()

    XCTAssertEqual(writer.latest?.text, "A, improved")
    XCTAssertNil(writer.editsAfterGrading, "No choice between two copies of one text")
    XCTAssertNil(KeptWriting.read(blockId, in: defaults))
  }

  func testTakingTheOtherDeviceDraftOverEditsKeptAfterAGradeLeavesNothingToAskAgain() {
    KeptWriting.keep(
      .init(
        admissionId: "00000000-0000-4000-8000-0000000000a0", base: 2, text: "Edited after A.",
        graded: "attempt-a"), blockId: blockId, in: defaults)
    let server = WritingServer(draft: .init(revision: 1, text: "Begun elsewhere."))
    let writer = makeWriter(server, draftRevision: 1, draftText: "Begun elsewhere.")

    XCTAssertEqual(writer.conflict?.text, "Begun elsewhere.")

    writer.useTheOther()

    XCTAssertNil(KeptWriting.read(blockId, in: defaults))
    let reopened = makeWriter(server, draftRevision: 1, draftText: "Begun elsewhere.")
    XCTAssertNil(reopened.conflict)
    XCTAssertEqual(reopened.text, "Begun elsewhere.")
  }

  func testARetryWhileAnotherDeviceWritesItsRewriteJoinsItAndAsksBeforeReplacingItsDraft() async {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."), losesFirstGrade: true)
    let writer = makeWriter(server, draftRevision: 1, draftText: "Started.")

    writer.write("A")
    await writer.send()
    await server.rewriteElsewhere(.writing("B, being written elsewhere"))
    writer.write("A, improved")
    await writer.send()

    XCTAssertEqual(writer.mode, .result)
    XCTAssertEqual(writer.latest?.text, "A")

    await writer.rewrite()
    await writer.flush()

    let starts = await server.starts
    XCTAssertEqual(starts, [WritingServer.firstAttempt])
    XCTAssertEqual(writer.text, "A, improved")
    XCTAssertEqual(writer.conflict?.text, "B, being written elsewhere")
    let stored = await server.draft
    XCTAssertEqual(stored.text, "B, being written elsewhere", "Nothing replaces it unasked")
  }

  func testAnAnswerChangedSinceTheGradedVersionOutlivesTheAppBeingKilled() async {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."), losesFirstGrade: true)
    let first = makeWriter(server, draftRevision: 1, draftText: "Started.")

    first.write("A")
    await first.send()
    first.write("A, improved")
    await first.send()
    XCTAssertEqual(first.editsAfterGrading?.text, "A, improved")

    // The editor disappears on results and can flush again as the app goes inactive.
    let savesBeforeLeaving = await server.saves.count
    await first.flush()
    let savesAfterLeaving = await server.saves.count
    XCTAssertEqual(savesAfterLeaving, savesBeforeLeaving)
    XCTAssertEqual(KeptWriting.read(blockId, in: defaults)?.graded, WritingServer.firstAttempt)

    // The app is killed: the next launch reads the block again and has only this device's copy.
    let store = Self.store(server)
    let essay = store.essay(blockId: blockId)
    await essay.refresh()
    let reopened = EssayWriter(
      store: store, view: essay.value!, admissionId: nil, defaults: defaults)

    XCTAssertEqual(reopened.mode, .result)
    XCTAssertEqual(reopened.latest?.text, "A")
    XCTAssertEqual(reopened.editsAfterGrading?.text, "A, improved")

    await reopened.rewrite()
    XCTAssertEqual(reopened.text, "A, improved", "Rewrite starts from the changed answer")
  }

  func testARewriteFromThePlanOpensToWriteWhatTheLearnerHadLast() async throws {
    for edited in [nil, "A, improved"] {
      let defaults = ownDefaults()
      let server = WritingServer(draft: .init(revision: 1, text: "Started."), losesFirstGrade: true)
      let store = Self.store(server)
      let essay = store.essay(blockId: blockId)
      await essay.refresh()
      let graded = EssayWriter(
        store: store, view: try XCTUnwrap(essay.value), admissionId: nil, defaults: defaults)

      graded.write("A")
      await graded.send()
      if let edited { graded.write(edited) }
      await graded.send()
      XCTAssertEqual(graded.mode, .result)

      let latest = try XCTUnwrap(graded.latest)
      let view = try XCTUnwrap(essay.value)
      let start = await store.rewrite(
        WritingAttempt(
          admissionId: Self.admission, attemptId: latest.attemptId, blockId: blockId,
          grade: latest.grade, itemId: view.itemId,
          submittedAt: latest.submittedAt, text: latest.text, writing: view.writing),
        blockId: blockId, defaults: defaults)
      XCTAssertNotEqual(start, .failed)

      let rewrite = EssayWriter(
        store: store, view: try XCTUnwrap(essay.value), admissionId: nil, defaults: defaults)
      XCTAssertEqual(rewrite.mode, .question, "Never the grade the learner just left")
      XCTAssertEqual(rewrite.text, edited ?? "A")
      XCTAssertNil(rewrite.conflict)
    }
  }

  func testAClearedRewriteStillOpensToWrite() throws {
    let view = try decode(
      EssayView.self,
      Self.essay(
        blockId: blockId,
        draft: #"{"admissionId":"\#(Self.admission)","revision":2,"text":""}"#,
        drafts:
          #"[{"attemptId":"a","submittedAt":"2026-11-20T12:00:00Z","text":"A","grade":\#(WritingLinesTests.levels(ignoredFrom: nil, errors: "[]"))}]"#
      ))
    let writer = EssayWriter(
      store: Self.store(WritingServer(draft: .init(revision: 2, text: ""))), view: view,
      admissionId: nil)

    XCTAssertEqual(writer.mode, .question)
    XCTAssertFalse(writer.canSend)
  }

  func testOpeningTheBlockAgainStartsFromItsLastSave() async {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."))
    let store = Self.store(server)
    let essay = store.essay(blockId: blockId)
    await essay.refresh()
    let writer = EssayWriter(store: store, view: essay.value!, admissionId: nil, defaults: defaults)

    writer.write("Saved later.")
    await writer.flush()

    let reopened = EssayWriter(
      store: store, view: essay.value!, admissionId: nil, defaults: defaults)
    XCTAssertEqual(reopened.text, "Saved later.")
    XCTAssertEqual(essay.value?.draft?.revision, 2)
  }

  func testAnAnswerSentIsGradedUnderItsAdmissionAndOpensTheResult() async {
    let server = WritingServer(draft: .init(revision: 1, text: "Started."))
    let writer = makeWriter(server, draftRevision: 1, draftText: "Started.")

    writer.write("My answer.")
    await writer.send()

    let submitted = await server.submitted
    XCTAssertEqual(submitted.map(\.admissionId), [Self.admission])
    XCTAssertEqual(writer.mode, .result)
    XCTAssertNil(writer.latest?.grade.points)
    XCTAssertEqual(
      writer.latest?.attemptId, "3674d948-e89d-8489-851c-fd3687fcb325",
      "The saved answer a rewrite starts from is read back")
    XCTAssertNil(KeptWriting.read(blockId, in: defaults), "What was sent leaves this device")
  }

  private func makeWriter(_ server: WritingServer, draftRevision: Int, draftText: String)
    -> EssayWriter
  {
    let view = try! decode(
      EssayView.self,
      Self.essay(
        blockId: blockId,
        draft:
          #"{"admissionId":"\#(Self.admission)","revision":\#(draftRevision),"text":"\#(draftText)"}"#,
        drafts: "[]"))
    return EssayWriter(
      store: Self.store(server), view: view, admissionId: nil, defaults: defaults)
  }

  private static func store(_ server: WritingServer) -> ExamStore {
    let api = ExamAPI(clients: APIClientFactory(baseURL: baseURL, transport: server))
    return ExamStore(api: api, cache: AppCache(session: .preview(account: .writingTest)))
  }

  private static let baseURL = URL(string: "https://api.zoonk.test")!

  nonisolated static func essay(blockId: String, draft: String, drafts: String) -> String {
    """
    {"blockId":"\(blockId)","context":null,"drafts":\(drafts),"draft":\(draft),\
    "goalId":null,"gradesLeft":6,"itemId":"00000000-0000-4000-8000-0000000000e1","pacing":{"minutes":70,"source":"estimated"},"question":"Write it.",\
    "sessionId":"01a1fac7-1f46-7548-a88d-e54152b01cad","status":"active",\
    "writing":{"charactersPerLine":55,"criteria":[{"id":"c1","name":"Content","points":null}],\
    "keySource":"practiceKey","lines":30,"maxCharactersPerLine":160,"minimumWords":30,\
    "points":30,"taskKey":"short","title":"Internal and external control"}}
    """
  }
}

/// The API's draft and grading rules on one block: a save over a stale revision is refused with
/// the current draft, and an admission graded once replays that grade. Each switch makes one
/// thing go wrong the way a real network does.
private actor WritingServer: ClientTransport {
  struct Draft: Codable, Equatable {
    var revision: Int
    var text: String
  }

  struct Save: Decodable {
    let admissionId: String
    let revision: Int
    let text: String
  }

  struct Start: Decodable {
    let previousAttemptId: String?
  }

  /// Another device's rewrite of the graded answer: still being written, or graded too.
  enum Elsewhere {
    case writing(String)
    case graded(String)
  }

  enum Read {
    case fail
    case inspect(@MainActor @Sendable () async -> Void)
  }

  static let firstAttempt = "3674d948-e89d-8489-851c-fd3687fcb325"
  static let otherAttempt = "5b2f4a61-0c3e-4d7a-9e18-2f6b8c1d4e70"
  static let thirdAdmission = "00000000-0000-4000-8000-0000000000a3"

  struct Submit: Decodable {
    let admissionId: String
    let text: String
  }

  private(set) var draft: Draft
  private(set) var saves: [Save] = []
  private(set) var submitted: [Submit] = []
  private(set) var starts: [String?] = []
  private var graded: String?
  /// A rewrite has no draft until its first save.
  private var hasDraft = true
  private var elsewhere: Elsewhere?
  private var admission = "00000000-0000-4000-8000-0000000000a1"
  private var holdsSaves: Bool
  private var holdsGrading: Bool
  private var losesFirstAnswer: Bool
  private var losesFirstGrade: Bool
  private var afterGrade: Read?
  private var nextRead: Read?
  private var failsSaves: Int
  private var released: [CheckedContinuation<Void, Never>] = []

  init(
    draft: Draft, holdsSaves: Bool = false, holdsGrading: Bool = false,
    losesFirstAnswer: Bool = false, losesFirstGrade: Bool = false, failsSaves: Int = 0
  ) {
    self.draft = draft
    self.holdsSaves = holdsSaves
    self.holdsGrading = holdsGrading
    self.losesFirstAnswer = losesFirstAnswer
    self.losesFirstGrade = losesFirstGrade
    self.failsSaves = failsSaves
  }

  func waitForSaves(_ count: Int) async {
    while saves.count < count { await Task.yield() }
  }

  func readAfterNextGrade(_ read: Read) {
    afterGrade = read
  }

  /// Another device rewrites the graded answer under the block's next admission.
  func rewriteElsewhere(_ rewrite: Elsewhere) {
    elsewhere = rewrite
    admission = "00000000-0000-4000-8000-0000000000a2"

    if case .writing(let text) = rewrite {
      draft = Draft(revision: 1, text: text)
    }
  }

  func waitForGrading() async {
    while submitted.isEmpty { await Task.yield() }
  }

  func releaseSaves() {
    holdsSaves = false
    resumeHeld()
  }

  func releaseGrading() {
    holdsGrading = false
    resumeHeld()
  }

  private func resumeHeld() {
    for continuation in released { continuation.resume() }
    released = []
  }

  private func hold() async {
    await withCheckedContinuation { released.append($0) }
  }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var data = Data()
    if let body {
      data = try await Data(collecting: body, upTo: 1 << 20)
    }

    switch operationID {
    case "saveWritingDraft":
      let save = try JSONDecoder().decode(Save.self, from: data)
      saves.append(save)

      if holdsSaves { await hold() }

      if graded != nil, save.admissionId == "00000000-0000-4000-8000-0000000000a1" {
        return (
          HTTPResponse(status: .conflict, headerFields: [.contentType: "application/json"]),
          HTTPBody(
            #"{"error":{"code":"CONFLICT","message":"This answer has already been submitted"}}"#)
        )
      }

      if failsSaves > 0 {
        failsSaves -= 1
        return (HTTPResponse(status: .serviceUnavailable), nil)
      }

      guard save.revision == draft.revision else {
        return try json(.conflict, draft)
      }

      draft = Draft(revision: draft.revision + 1, text: save.text)
      hasDraft = true

      if losesFirstAnswer {
        losesFirstAnswer = false
        return (HTTPResponse(status: .serviceUnavailable), nil)
      }

      return try json(.ok, draft)
    case "submitEssay":
      let submit = try JSONDecoder().decode(Submit.self, from: data)
      submitted.append(submit)

      if holdsGrading { await hold() }

      graded = graded ?? submit.text

      if losesFirstGrade {
        losesFirstGrade = false
        return (HTTPResponse(status: .gatewayTimeout), nil)
      }

      nextRead = afterGrade
      afterGrade = nil

      // The answer this admission saved: the text sent first, whatever a retry carried.
      return (
        HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
        HTTPBody(Self.answer(id: Self.firstAttempt, text: graded ?? submit.text))
      )
    case "getEssay":
      let read = nextRead
      nextRead = nil
      switch read {
      case .fail:
        return (HTTPResponse(status: .serviceUnavailable), nil)
      case .inspect(let inspect): await inspect()
      case nil: break
      }

      var answers = graded.map { [Self.answer(id: Self.firstAttempt, text: $0)] } ?? []
      var writing = graded == nil

      switch elsewhere {
      case .graded(let text): answers.insert(Self.answer(id: Self.otherAttempt, text: text), at: 0)
      case .writing: writing = true
      case nil: break
      }

      let drafts = "[\(answers.joined(separator: ","))]"
      let current =
        writing && hasDraft
        ? #"{"admissionId":"\#(admission)","revision":\#(draft.revision),"text":\#(String(data: try JSONEncoder().encode(draft.text), encoding: .utf8)!)}"#
        : "null"
      return (
        HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
        HTTPBody(
          WritingDraftTests.essay(
            blockId: "01a1fac7-1f8c-7827-b3b7-6f5f50afc190", draft: current, drafts: drafts
          )
          .replacingOccurrences(
            of: #"{"blockId""#, with: #"{"admissionId":"\#(admission)","blockId""#))
      )
    case "startWriting":
      let previous = try JSONDecoder().decode(Start.self, from: data).previousAttemptId
      starts.append(previous)

      switch (elsewhere, previous) {
      // Its rewrite was graded elsewhere: only that newer answer can be rewritten.
      case (.graded, Self.firstAttempt):
        return (
          HTTPResponse(status: .conflict, headerFields: [.contentType: "application/json"]),
          HTTPBody(
            #"{"error":{"code":"CONFLICT","message":"Choose the latest answer to rewrite"}}"#)
        )
      // Its rewrite is being written elsewhere: this one joins it, draft and all.
      case (.writing, Self.firstAttempt):
        break
      default:
        admission =
          elsewhere == nil ? "00000000-0000-4000-8000-0000000000a2" : Self.thirdAdmission
        graded = nil
        hasDraft = false
        draft = Draft(revision: 0, text: "")
      }

      return (
        HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
        HTTPBody(#"{"status":"ready","admissionId":"\#(admission)"}"#)
      )
    default:
      return (HTTPResponse(status: .notFound), nil)
    }
  }

  private func json(_ status: HTTPResponse.Status, _ draft: Draft) throws -> (
    HTTPResponse, HTTPBody?
  ) {
    struct Wire: Encodable {
      let admissionId: String
      let revision: Int
      let text: String
    }

    return (
      HTTPResponse(status: status, headerFields: [.contentType: "application/json"]),
      HTTPBody(
        try JSONEncoder().encode(
          Wire(admissionId: admission, revision: draft.revision, text: draft.text)))
    )
  }

  /// A saved answer as the API returns it. Every answer here has the same grade, so only its
  /// attempt tells them apart.
  private static func answer(id: String, text: String) -> String {
    #"{"attemptId":"\#(id)","submittedAt":"2026-11-20T12:00:00.000Z","text":\#(String(data: try! JSONEncoder().encode(text), encoding: .utf8)!),"grade":\#(WritingLinesTests.levels(ignoredFrom: nil, errors: "[]"))}"#
  }
}

private func decode<Value: Decodable>(_ type: Value.Type, _ json: String) throws -> Value {
  let decoder = JSONDecoder()
  decoder.dateDecodingStrategy = .iso8601
  return try decoder.decode(type, from: Data(json.utf8))
}

extension CurrentAccount {
  fileprivate static let writingTest = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test", id: "writing-test-user",
      image: nil, name: "Learner", username: "learner"))
}
