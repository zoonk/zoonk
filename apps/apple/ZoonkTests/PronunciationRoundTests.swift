import XCTest

@testable import Zoonk

@MainActor
final class PronunciationRoundTests: XCTestCase {
  private let recording = VoiceRecording(audio: Data([1]), durationMs: 800)

  func testASentenceSaidRightThenTheRoundCountsOnce() async {
    let server = Server(grades: [.graded(.fixture(isCorrect: true))])
    let round = PronunciationRound(sentences: [.fixture("a")], actions: server.actions)

    await round.record(recording)
    XCTAssertEqual(round.outcomes, [0: .right])

    await round.next()
    XCTAssertEqual(round.step, .result(.fixture))
    XCTAssertEqual(server.answered, ["a"])
    XCTAssertEqual(server.finished, [round.roundId])
  }

  func testTryingAgainStartsTheSentenceOver() async {
    let server = Server(grades: [
      .graded(.fixture(isCorrect: false)), .graded(.fixture(isCorrect: true)),
    ])
    let round = PronunciationRound(sentences: [.fixture("a")], actions: server.actions)

    await round.record(recording)
    XCTAssertEqual(round.outcomes, [0: .wrong])

    round.tryAgain()
    XCTAssertEqual(round.step, .sentence(index: 0, state: .ready(nil)))
    XCTAssertEqual(round.outcomes, [:])

    await round.record(recording)
    XCTAssertEqual(round.outcomes, [0: .right])
  }

  func testNothingSaidClosesTheRoundWithoutAResult() async {
    let server = Server(grades: [])
    let round = PronunciationRound(
      sentences: [.fixture("a"), .fixture("b")], actions: server.actions)

    await round.next()
    await round.next()

    XCTAssertTrue(round.isClosed)
    XCTAssertEqual(round.step, .sentence(index: 1, state: .ready(nil)))
    XCTAssertEqual(round.outcomes, [0: .skipped, 1: .skipped])
    XCTAssertTrue(server.finished.isEmpty)
  }

  func testARecordingWithoutWordsOrALimitKeepsTheSentence() async {
    let server = Server(grades: [
      .noSpeech, .missedStart, .limit(.signUpRequired), .failed, .obsolete,
    ])
    let round = PronunciationRound(sentences: [.fixture("a")], actions: server.actions)

    await round.record(recording)
    XCTAssertEqual(round.step, .sentence(index: 0, state: .ready(.noSpeech)))

    await round.record(recording)
    XCTAssertEqual(round.step, .sentence(index: 0, state: .ready(.missedStart)))

    await round.record(recording)
    XCTAssertEqual(round.step, .sentence(index: 0, state: .ready(.limit(.signUpRequired))))

    await round.record(recording)
    XCTAssertEqual(round.step, .sentence(index: 0, state: .ready(.failed)))

    await round.record(recording)
    XCTAssertEqual(round.step, .sentence(index: 0, state: .ready(.failed)))
    XCTAssertEqual(round.outcomes, [:])
  }

  func testAfterAMissedStartLaterTakesAreGradedAsHeardEachUnderItsOwnAttemptID() async {
    let server = Server(grades: [
      .missedStart, .graded(.fixture(isCorrect: false)), .graded(.fixture(isCorrect: true)),
    ])
    let round = PronunciationRound(
      sentences: [.fixture("a"), .fixture("b")], actions: server.actions)
    let takes = (0..<3).map { _ in
      VoiceRecording(audio: Data([1]), durationMs: 800, micStartupMs: 640)
    }

    await round.record(takes[0])
    await round.record(takes[1])
    await round.next()
    await round.record(takes[2])

    XCTAssertEqual(server.micStartups, [640, nil, 640])
    XCTAssertEqual(server.attemptIds, takes.map(\.attemptId))
  }

  func testTheVerdictNamesTheFirstTimeTheWordWasNotHeardRight() {
    let right = PronunciationRound.Grade.fixture(pieces: [
      .init(heard: nil, status: .correct, text: "mia"), .init(heard: nil, status: nil, text: " e "),
      .init(heard: nil, status: .correct, text: "mia"),
    ])
    let heard = PronunciationRound.Grade.fixture(pieces: [
      .init(heard: nil, status: .correct, text: "mia"),
      .init(heard: "Livia", status: .different, text: "mia"),
      .init(heard: nil, status: .missed, text: "mia"),
    ])
    let notHeard = PronunciationRound.Grade.fixture(pieces: [
      .init(heard: nil, status: .missed, text: "mia"),
      .init(heard: "Livia", status: .different, text: "mia"),
    ])

    XCTAssertEqual(right.verdict, .right)
    XCTAssertEqual(heard.verdict, .heard("Livia"))
    XCTAssertEqual(notHeard.verdict, .notHeard)
  }

  func testAFailedFinishCanBeRetried() async {
    let server = Server(grades: [.graded(.fixture(isCorrect: true))], finishFails: 1)
    let round = PronunciationRound(sentences: [.fixture("a")], actions: server.actions)

    await round.record(recording)
    await round.next()
    XCTAssertEqual(round.finishFailures, 1)

    await round.finish()
    XCTAssertEqual(round.finishFailures, 0)
    XCTAssertEqual(round.step, .result(.fixture))
  }

  func testATakeTheServerTookBackLeavesTheRoundsCount() async {
    let disputes = DisputeServer(disputes: [.done(.disputed(wantsRecording: true))])
    let server = Server(grades: [.graded(.fixture(isCorrect: false, disputeId: "take"))])
    let round = PronunciationRound(
      sentences: [.fixture("a")], actions: server.actions(disputes: disputes))

    await round.record(recording)
    let dispute = round.dispute
    XCTAssertEqual(dispute?.audio, recording.audio, "kept while its bar shows")

    XCTAssertFalse(round.countsNothing, "its last button shows the result")
    dispute?.dispute()
    await dispute?.settled()
    XCTAssertEqual(round.outcomes, [0: .notCounted])
    XCTAssertTrue(round.countsNothing, "its last button reads Done")

    await round.next()
    XCTAssertTrue(round.isClosed, "nothing counted, so the round closes without a result")
    XCTAssertTrue(server.finished.isEmpty)
    XCTAssertNil(dispute?.audio, "Continue took the bar and its audio away")
  }

  func testATakeThatAlreadyCountedKeepsItsMiss() async {
    let disputes = DisputeServer(disputes: [.done(.counted)])
    let server = Server(grades: [.graded(.fixture(isCorrect: false, disputeId: "take"))])
    let round = PronunciationRound(
      sentences: [.fixture("a")], actions: server.actions(disputes: disputes))

    await round.record(recording)
    round.dispute?.dispute()
    await round.dispute?.settled()
    XCTAssertEqual(round.outcomes, [0: .wrong])
    XCTAssertEqual(round.dispute?.showsAction, false)

    await round.next()
    XCTAssertEqual(server.finished, [round.roundId])
  }

  func testTheRoundsEndWaitsForADisputeStillOut() async {
    let held = HeldDispute()
    let server = Server(grades: [
      .graded(.fixture(isCorrect: true)), .graded(.fixture(isCorrect: false, disputeId: "take")),
    ])
    let round = PronunciationRound(
      sentences: [.fixture("a"), .fixture("b")], actions: server.actions(disputes: held.requests))

    await round.record(recording)
    await round.next()
    await round.record(recording)
    round.dispute?.dispute()
    let ending = Task { await round.next() }
    for _ in 0..<1_000 { await Task.yield() }
    XCTAssertTrue(server.finished.isEmpty)

    held.answer(.done(.disputed(wantsRecording: false)))
    await ending.value
    XCTAssertEqual(server.finished, [round.roundId])
    XCTAssertEqual(round.outcomes, [0: .right, 1: .notCounted])
  }

  func testALateDisputeLeavesANewerTakeOfItsSentence() async {
    let held = HeldDispute()
    let server = Server(grades: [
      .graded(.fixture(isCorrect: false, disputeId: "take")), .graded(.fixture(isCorrect: true)),
    ])
    let round = PronunciationRound(
      sentences: [.fixture("a")], actions: server.actions(disputes: held.requests))

    await round.record(recording)
    let dispute = round.dispute
    dispute?.dispute()
    round.tryAgain()
    await round.record(recording)
    XCTAssertEqual(round.outcomes, [0: .right])

    for _ in 0..<1_000 { await Task.yield() }
    held.answer(.done(.disputed(wantsRecording: false)))
    await dispute?.settled()
    XCTAssertEqual(round.outcomes, [0: .right])

    await round.next()
    XCTAssertEqual(server.finished, [round.roundId], "the newer take still counts")
  }

  func testALateDisputeStillTakesBackItsSentenceOnceTheRoundMovedOn() async {
    let held = HeldDispute()
    let server = Server(grades: [
      .graded(.fixture(isCorrect: false, disputeId: "take")), .graded(.fixture(isCorrect: true)),
    ])
    let round = PronunciationRound(
      sentences: [.fixture("a"), .fixture("b")], actions: server.actions(disputes: held.requests))

    await round.record(recording)
    let dispute = round.dispute
    dispute?.dispute()
    await round.next()
    await round.record(recording)

    for _ in 0..<1_000 { await Task.yield() }
    held.answer(.done(.disputed(wantsRecording: false)))
    await dispute?.settled()
    XCTAssertEqual(round.outcomes, [0: .notCounted, 1: .right])
  }

  func testTryingAgainTakesTheLastTakesAudioAway() async {
    let server = Server(grades: [.graded(.fixture(isCorrect: false, disputeId: "take"))])
    let round = PronunciationRound(sentences: [.fixture("a")], actions: server.actions)

    await round.record(recording)
    let dispute = round.dispute
    round.tryAgain()

    XCTAssertNil(dispute?.audio)
    XCTAssertEqual(dispute?.showsAction, false)
  }

  func testNoSentencesDueShowsTheEndAtOnce() {
    let round = PronunciationRound(sentences: [], actions: Server(grades: []).actions)
    XCTAssertEqual(round.step, .result(nil))
  }
}

@MainActor
private final class Server {
  private var grades: [GradeOutcome<PronunciationRound.Grade>]
  private var finishFails: Int
  private(set) var answered: [String] = []
  private(set) var micStartups: [Int?] = []
  private(set) var attemptIds: [String] = []
  private(set) var finished: [String] = []

  init(grades: [GradeOutcome<PronunciationRound.Grade>], finishFails: Int = 0) {
    self.grades = grades
    self.finishFails = finishFails
  }

  var actions: PronunciationRound.Actions {
    actions(disputes: DisputeServer(disputes: []))
  }

  func actions(disputes: DisputeServer) -> PronunciationRound.Actions {
    actions(disputes: disputes.requests)
  }

  func actions(disputes: SpokenTakeDispute.Requests) -> PronunciationRound.Actions {
    PronunciationRound.Actions(
      answer: { reviewId, _, recording in
        self.answered.append(reviewId)
        self.micStartups.append(recording.micStartupMs)
        self.attemptIds.append(recording.attemptId)
        return self.grades.removeFirst()
      },
      finish: { roundId in
        self.finished.append(roundId)

        if self.finishFails > 0 {
          self.finishFails -= 1
          return .failed(.network)
        }

        return .done(.fixture)
      },
      disputes: disputes)
  }
}

/// A dispute the server answers only when the test says.
@MainActor
final class HeldDispute {
  private var held: CheckedContinuation<MutationResult<SpokenTakeDispute.Answer>, Never>?

  var requests: SpokenTakeDispute.Requests {
    SpokenTakeDispute.Requests(
      dispute: { _ in await withCheckedContinuation { self.held = $0 } },
      send: { _, _ in .done(true) })
  }

  func answer(_ result: MutationResult<SpokenTakeDispute.Answer>) {
    held?.resume(returning: result)
    held = nil
  }
}

extension PronunciationRound.Sentence {
  fileprivate static func fixture(_ id: String) -> Self {
    .init(
      audioUrl: nil, id: id,
      pieces: [.init(focus: false, text: "La "), .init(focus: true, text: id)],
      respelling: "AH", romanization: nil, tip: nil, word: id)
  }
}

extension PronunciationRound.Grade {
  fileprivate static func fixture(isCorrect: Bool, disputeId: String? = nil) -> Self {
    .init(
      attemptId: "attempt", disputeId: disputeId, isCorrect: isCorrect,
      pieces: [
        .init(heard: isCorrect ? nil : "o", status: isCorrect ? .correct : .different, text: "a")
      ])
  }

  fileprivate static func fixture(pieces: [Components.Schemas.PronunciationGradedPiece]) -> Self {
    .init(attemptId: "attempt", isCorrect: false, pieces: pieces)
  }
}

extension PronunciationRound.Result {
  fileprivate static let fixture = Self(
    ceremony: nil, certificates: [], reached: .init(energy: nil, level: nil), brainPower: 5,
    correct: 1,
    missionMoment: nil, total: 1)
}
