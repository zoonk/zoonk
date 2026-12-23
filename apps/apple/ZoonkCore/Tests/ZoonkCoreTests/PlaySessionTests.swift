import XCTest

@testable import ZoonkCore

/// One of core's sets, changed for the test.
func score(
  _ name: String, changing change: (inout [String: Any]) -> Void = { _ in }
) throws -> PlayScore {
  let url = URL(filePath: #filePath)
    .appending(path: "../../../../../../packages/core/fixtures/play-sets.json")
    .standardizedFileURL
  let file = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any]
  let steps = try XCTUnwrap(file?["steps"] as? [String: [String: Any]])
  var score = try XCTUnwrap(steps[name]?["score"] as? [String: Any])
  change(&score)
  return try JSONDecoder().decode(
    PlayScore.self, from: JSONSerialization.data(withJSONObject: score))
}

/// The web's `play-session.test.ts`, on core's `play-sets.json`: a set with a clock moved by hand
/// and an ear that hears what the test says was played.
@MainActor
final class PlaySessionTests: XCTestCase {
  private final class Ear: PlayEar {
    var isPaused = false
    var target: ListenTarget?
    func pause() { isPaused = true }
    func resume() { isPaused = false }
    func setTarget(_ target: ListenTarget?) { self.target = target }
  }

  private final class Speaker: PlaySpeaker {
    var clicks: [Double] = []
    var shown: [[PlayNote]] = []
    func click(at times: [Double]) { clicks += times }
    func play(_ notes: [PlayNote]) { shown.append(notes) }
    func stop() {}
  }

  private enum Heard {
    case miss, octave, right, start
    case missing([Int])
  }

  @MainActor
  private final class OpenSet {
    var at = 0.0
    let ear = Ear()
    let speaker = Speaker()
    private(set) var session: PlaySession!

    init(_ score: PlayScore, tunes: Bool = false) {
      session = PlaySession(
        score: score, work: PlayWork(score), speaker: speaker, now: { [unowned self] in at })
      session.start(ear: ear, tunes: tunes)
    }

    func wait(_ seconds: Double, midi: Double? = nil) {
      let until = at + seconds
      while at < until - 0.001 {
        at += 0.05
        session.tick()
        session.hear([], midi: midi)
      }
    }

    func hear(_ heard: Heard) {
      wait(1)
      session.hear([event(heard, at: at)], midi: nil)
    }

    func event(_ heard: Heard, at: Double) -> ListenerEvent {
      if case .start = heard { return .start(at: at) }

      if case .chord(let asked, let inTime) = ear.target {
        let missing =
          switch heard {
          case .right: [Int]()
          case .missing(let notes): notes
          default: [asked[0]]
          }
        let chances = (0..<12).map { asked.contains($0) && !missing.contains($0) ? 1.0 : 0 }
        return .chord(
          ChordCheck(asked: asked, inTime: inTime, chances: chances), at: at, heardAt: at)
      }

      let asked = if case .note(let midi) = ear.target { midi } else { 0 }
      let played =
        switch heard {
        case .right: asked
        case .octave: asked + 12
        default: asked + 1
        }
      return .note(HeardNote(Double(played), asked: asked), at: at, heardAt: at)
    }

    func hear(_ heard: Heard, times: Int) {
      for _ in 0..<times { hear(heard) }
    }

    var played: PlayedSet { session.work.played(session.score) }
  }

  private static let guitarNotes = 6
  private static let guitarSteps = 16

  func testMovesOnByItselfToTheEnd() throws {
    let set = OpenSet(try score("guitar"))
    set.hear(.right, times: Self.guitarSteps)

    XCTAssertEqual(set.session.stage, .done)
    XCTAssertEqual(set.speaker.shown, [])
    XCTAssertTrue(set.played.listened)
    XCTAssertEqual(
      set.played.parts.flatMap(\.marks), Array(repeating: .heard, count: Self.guitarSteps))
  }

  func testAHeldNoteIsNotTheSameNoteAgain() throws {
    let set = OpenSet(
      try score("violin") { score in
        var part = (score["parts"] as! [[String: Any]])[0]
        part["steps"] = Array(repeating: (part["steps"] as! [Any])[0], count: 3)
        part["pickup"] = nil
        score["parts"] = [part]
      })
    set.hear(.right)
    set.wait(1)
    set.session.hear([set.event(.right, at: set.at - 2)], midi: nil)
    XCTAssertEqual(set.session.step, 1)

    set.hear(.right)
    XCTAssertEqual(set.session.step, 2)
  }

  func testANoteInAnotherOctaveCounts() throws {
    let set = OpenSet(try score("guitar"))
    set.hear(.octave)
    XCTAssertEqual(set.session.step, 1)
  }

  func testSilenceBringsTheSoundOnceThenAPause() throws {
    let set = OpenSet(try score("guitar"))
    set.wait(8.1)
    XCTAssertEqual(set.speaker.shown.count, 1)
    XCTAssertTrue(set.ear.isPaused)

    set.wait(2)
    XCTAssertFalse(set.ear.isPaused)

    set.wait(100)
    XCTAssertEqual(set.speaker.shown.count, 1)
    XCTAssertEqual(set.session.stage, .playing)

    set.wait(20)
    XCTAssertEqual(set.session.stage, .paused)
  }

  func testGoesOnAfterAPauseWhereItStopped() throws {
    let set = OpenSet(try score("guitar"))
    set.hear(.right)
    set.session.pause()
    set.session.start(ear: set.ear)
    set.hear(.right)
    XCTAssertEqual(set.session.stage, .playing)
    XCTAssertEqual(set.session.step, 2)
  }

  func testAStepPassesAfterEnoughMisses() throws {
    let set = OpenSet(try score("guitar"))
    set.hear(.miss, times: 5)
    XCTAssertEqual(set.session.hint, PlayHint(midi: nil))
    XCTAssertEqual(set.session.step, 0)

    set.hear(.miss)
    set.hear(.right, times: Self.guitarSteps - 1)
    XCTAssertEqual(set.session.stage, .done)
    XCTAssertEqual(
      set.played.parts[0].marks,
      [.helped] + Array(repeating: .heard, count: Self.guitarNotes - 1))
  }

  func testTwoPassedInARowArePlayedOnlyToTheEndOfThePart() throws {
    let set = OpenSet(try score("guitar"))
    set.hear(.miss, times: 12)
    XCTAssertTrue(set.session.isAlong)
    XCTAssertTrue(set.ear.isPaused)

    for _ in 0..<600 where set.session.work.part == 0 { set.wait(0.1) }
    XCTAssertFalse(set.session.isAlong)
    XCTAssertFalse(set.ear.isPaused)

    set.hear(.right, times: Self.guitarSteps - Self.guitarNotes)
    XCTAssertEqual(set.session.stage, .done)
    XCTAssertEqual(
      set.played.parts[0].marks,
      [.helped, .helped] + Array(repeating: .along, count: Self.guitarNotes - 2))
    XCTAssertEqual(Set(set.played.parts.dropFirst().flatMap(\.marks)), [.heard])
  }

  func testPlaysAlongWithoutAMicrophone() throws {
    let set = OpenSet(try score("guitar"))
    set.session.pause()
    set.session.start(ear: nil)
    set.wait(120)
    XCTAssertEqual(set.session.stage, .done)
    XCTAssertEqual(set.speaker.shown.count, 3)
  }

  func testRingsTheOneStringThatCarriesAMissingNote() throws {
    let set = OpenSet(try score("guitar"))
    set.hear(.right, times: Self.guitarNotes)
    set.hear(.missing([7]), times: 3)
    XCTAssertEqual(set.session.hint, PlayHint(midi: 55))

    set.hear(.right)
    set.hear(.missing([4]), times: 3)
    XCTAssertEqual(set.session.hint, PlayHint(midi: nil))
  }

  func testATimedPartCountsInDeafThenGoesOnUnheard() throws {
    let set = OpenSet(try score("onTheBeat"))
    XCTAssertEqual(set.speaker.clicks.count, 4)
    XCTAssertTrue(set.ear.isPaused)

    set.wait(4.5)
    XCTAssertFalse(set.ear.isPaused)

    set.wait(20)
    XCTAssertEqual(set.session.stage, .done)
    XCTAssertEqual(Set(set.played.parts[0].marks), [.missed])
  }

  func testATimedPartHearsANoteStruckAgainAndNotTalking() throws {
    let set = OpenSet(try score("onTheBeat"))
    set.wait(3.5)
    set.hear(.start)
    let first = Double(try XCTUnwrap(set.session.part.steps.first?.midis().first))
    set.wait(0.375, midi: first)
    set.wait(0.375)
    set.wait(1.5, midi: first + 1)
    XCTAssertEqual(set.session.marks.prefix(2), [.heard, .missed])
  }

  func testTheStripMarksTheNoteTheScreenNames() throws {
    let set = OpenSet(try score("onTheBeat"))
    let steps = set.session.part.sequence

    for _ in 0..<200 where set.session.stage == .playing {
      set.wait(0.05)
      let marked = set.session.moment.states.firstIndex(of: .now)
      if let marked { XCTAssertEqual(marked, steps.shown(at: set.session.step)) }
    }
  }

  func testATimedPartStartsOverAfterAPause() throws {
    let set = OpenSet(try score("onTheBeat"))
    set.wait(6)
    set.session.pause()
    XCTAssertEqual(set.session.marks, [])
    XCTAssertEqual(set.session.step, 0)
  }

  /// A closed app never said it paused, so what it kept is cut midway.
  func testATimedPartStartsOverWhenOpenedAgain() throws {
    let score = try score("onTheBeat")
    let set = OpenSet(score)
    set.wait(6)
    XCTAssertFalse(set.session.marks.isEmpty)

    let opened = PlaySession(
      score: score, work: set.session.work, speaker: Speaker(), now: { 0 })
    XCTAssertEqual(opened.marks, [])
    XCTAssertEqual(opened.step, 0)
  }

  func testTunesStringByString() throws {
    let set = OpenSet(try score("guitar"), tunes: true)
    set.wait(1, midi: 40)
    XCTAssertEqual(set.session.tuning?.current, 1)
    XCTAssertNil(set.session.tuning?.cents)

    set.wait(1, midi: 42)
    XCTAssertEqual(set.session.tuning?.current, 1)
    XCTAssertEqual(set.session.tuning?.cents, -300)
    XCTAssertEqual(set.session.tuning?.direction, .higher)

    set.wait(1, midi: 45.2)
    XCTAssertEqual(set.session.tuning?.direction, .lower)

    for midi in [45, 50, 55, 59, 64] { set.wait(1, midi: Double(midi)) }
    XCTAssertEqual(set.session.stage, .playing)
    XCTAssertNil(set.session.tuning)
  }

  func testASingerSingsInTheirOwnKey() throws {
    let set = OpenSet(try score("voice"))
    set.wait(1, midi: 53)
    XCTAssertEqual(set.session.stage, .playing)
    XCTAssertEqual(set.session.work.transpose, -7)
    XCTAssertEqual(set.ear.target, .note(midi: 57))
    XCTAssertEqual(set.speaker.shown.last?.first?.midis, [57])
  }

  func testNothingIsJudgedWhileTheScreenIsReadAloud() throws {
    let set = OpenSet(try score("guitar"))
    set.session.beginSpeaking(atMost: 6)
    XCTAssertTrue(set.ear.isPaused)
    set.hear(.right)
    XCTAssertEqual(set.session.step, 0)

    set.session.finishSpeaking()
    set.wait(0.5)
    XCTAssertFalse(set.ear.isPaused)
    set.hear(.right)
    XCTAssertEqual(set.session.step, 1)
  }

  /// A lesson left on one platform opens on the other, and the web refuses a draft with a field
  /// missing.
  func testAFinishedSetOpensOnItsResult() throws {
    let score = try score("onTheBeat")
    var work = PlayWork(score)
    work.listened = true
    work.marks = score.parts.map { $0.sequence.map { _ in .heard } }
    let session = PlaySession(score: score, work: work, speaker: Speaker(), now: { 0 })

    XCTAssertEqual(session.stage, .done)
    XCTAssertEqual(session.work, work)
  }

  func testTheWebReadsAnUnfinishedSet() throws {
    let work = PlayWork(try score("guitar"))
    let json =
      try JSONSerialization.jsonObject(with: JSONEncoder().encode(work)) as? [String: Any]
    XCTAssertEqual(
      json.map { Set($0.keys) }, ["isAlong", "listened", "marks", "part", "transpose"])
    XCTAssertTrue(json?["transpose"] is NSNull)
  }
}
