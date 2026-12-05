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

  func testNothingSaidEndsWithoutCountingTheRound() async {
    let server = Server(grades: [])
    let round = PronunciationRound(
      sentences: [.fixture("a"), .fixture("b")], actions: server.actions)

    await round.next()
    await round.next()

    XCTAssertEqual(round.step, .result(nil))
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
      })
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
  fileprivate static func fixture(isCorrect: Bool) -> Self {
    .init(
      attemptId: "attempt", isCorrect: isCorrect,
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
