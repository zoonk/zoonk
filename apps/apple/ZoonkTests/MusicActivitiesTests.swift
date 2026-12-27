import AVFoundation
import Accelerate
import SwiftUI
import XCTest

@testable import Zoonk

/// Mirrors main's music tests and the fixtures its browser tests play: each grade must agree with
/// core's `checkActivityAnswer`.
final class MusicActivitiesTests: XCTestCase {
  func testOnlyOneNoteMovesByAHalfStepIncludingAcrossTheOctave() {
    let major = NoteTarget.chord(root: "C", quality: .major).pitches
    let minor = NoteTarget.chord(root: "C", quality: .minor).pitches
    XCTAssertTrue(KeyboardFretboard.changesOneHalfStep(start: major, target: minor))
    XCTAssertTrue(KeyboardFretboard.changesOneHalfStep(start: [4, 7, 11], target: major))
    XCTAssertFalse(KeyboardFretboard.changesOneHalfStep(start: major, target: [0, 2, 7]))
    XCTAssertFalse(KeyboardFretboard.changesOneHalfStep(start: major, target: [0, 3, 6]))
    XCTAssertFalse(KeyboardFretboard.changesOneHalfStep(start: major, target: [0, 4, 7, 11]))
    XCTAssertFalse(KeyboardFretboard.changesOneHalfStep(start: [], target: minor))
  }

  func testMarksKeptNewAndRemovedThenRightWrongAndMissing() {
    XCTAssertEqual(
      KeyboardFretboard.answeringMarks(pressed: [0, 3, 7], start: [0, 4, 7]),
      [64: .removed, 60: .kept, 63: .new, 67: .kept])
    XCTAssertEqual(
      KeyboardFretboard.checkedMarks(expected: [0, 3, 7], pressed: [0, 2, 7]),
      [63: .missed, 60: .correct, 62: .wrong, 67: .correct])
  }

  private let changeOneNote = #"""
    {"template":"keyboardFretboard","prompt":"Change one note to turn C major into C minor.",
     "check":{"kind":"interaction","explanation":"Moving the middle note down a half step makes it minor."},
     "fields":{"instruments":["piano","guitar"],"start":{"kind":"chord","quality":"major","root":"C"},
               "target":{"kind":"chord","quality":"minor","root":"C"}}}
    """#

  func testRequiredKeyboardInteractionNeedsAPlayableChordAndInstrument() throws {
    func isUnplayable(_ activity: String) throws -> Bool {
      let json = """
        {"id":"exercise","position":1,"kind":"activity","content":\(activity)}
        """
      let step = try JSONDecoder().decode(LessonStep.self, from: Data(json.utf8))
      return ActivityRendererRegistry.app.isUnplayable(step)
    }

    XCTAssertFalse(try isUnplayable(changeOneNote))
    XCTAssertTrue(
      try isUnplayable(
        changeOneNote.replacingOccurrences(of: #""minor""#, with: #""futureQuality""#)))
    XCTAssertTrue(
      try isUnplayable(
        changeOneNote.replacingOccurrences(of: #""piano","guitar""#, with: #""futureInstrument""#)))
  }

  /// Core's `play-sets.json`, with a guitar this version can't draw, and with no score at all.
  func testASetThisVersionCannotDrawAsksForTheUpdateAndItsExplanationGoesOnWithoutIt() throws {
    let file = testSourceURL().deletingLastPathComponent()
      .appending(path: "../../../packages/core/fixtures/play-sets.json")
    let sets = try JSONDecoder().decode(JSONValue.self, from: Data(contentsOf: file))
    let registry = ActivityRendererRegistry.app

    func step(_ sent: JSONValue?, _ change: (inout [String: JSONValue]) -> Void = { _ in }) throws
      -> LessonStep
    {
      guard case .object(var fields) = sent else { throw UnsupportedAPIEnum() }
      change(&fields)
      let json = try JSONEncoder().encode(JSONValue.object(fields))
      return registry.playable(try JSONDecoder().decode(LessonStep.self, from: json))
    }

    func explores(_ step: LessonStep) -> Bool? {
      guard case .explanation(let content) = step.content else { return nil }
      return content.explore != nil
    }

    let (guitar, explanation) = (sets["steps"]?["guitar"], sets["explanation"])
    XCTAssertEqual(try step(guitar).kind, .activity)
    XCTAssertEqual(explores(try step(explanation)), true)

    let newDrawing: (inout [String: JSONValue]) -> Void = { fields in
      guard case .object(var score) = fields["score"],
        case .object(var instrument) = score["instrument"]
      else { return }
      instrument["drawing"] = .object(["kind": .string("aNewDrawing")])
      score["instrument"] = .object(instrument)
      fields["score"] = .object(score)
    }

    for change in [newDrawing, { $0["score"] = nil }] {
      XCTAssertEqual(try step(guitar, change).kind, .unsupported)
      XCTAssertEqual(explores(try step(explanation, change)), false)
    }
  }

  /// A finished set only looked at again isn't an answer to the screen the learner went back to.
  @MainActor
  func testAFinishedSetOpenedAgainReportsNothingAsItsLeft() throws {
    let file = testSourceURL().deletingLastPathComponent()
      .appending(path: "../../../packages/core/fixtures/play-sets.json")
    let sets = try JSONDecoder().decode(JSONValue.self, from: Data(contentsOf: file))
    let score = try XCTUnwrap(sets["steps"]?["guitar"]?["score"]).decode(as: PlayScore.self)
    let marks = score.parts.map { part in part.sequence.map { _ in JSONValue.string("heard") } }
    let finished = JSONValue.object([
      "isAlong": .bool(false), "listened": .bool(true), "marks": .array(marks.map(JSONValue.array)),
      "part": .number(Double(marks.count - 1)), "transpose": .null,
    ])

    let set = PlaySet(score: score, work: try finished.decode(as: PlayWork.self))
    var reports = 0
    set.onDone = { _ in reports += 1 }
    set.leave()

    XCTAssertEqual(set.session.stage, .done)
    XCTAssertEqual(reports, 0)
  }

  func testChangingOneNoteTurnsCMajorIntoCMinor() throws {
    let content = try content(changeOneNote)
    let fields = try content.fields(as: KeyboardFretboardFields.self)
    let start = KeyboardFretboard.initialPitches(
      answer: nil, fields: fields, isInteraction: true, phase: .answering)
    XCTAssertEqual(start, [0, 4, 7])

    let minor = KeyboardFretboard.toggle(KeyboardFretboard.toggle(start, 4), 3)
    XCTAssertTrue(KeyboardFretboard.grade(content, .notes(KeyboardFretboard.notes(of: minor))))

    let both = KeyboardFretboard.toggle(start, 3)
    XCTAssertEqual(
      both.map { KeyboardFretboard.spelling([fields.target, fields.start])($0) },
      ["C", "Eb", "E", "G"])
    XCTAssertFalse(KeyboardFretboard.grade(content, .notes(KeyboardFretboard.notes(of: both))))
  }

  private let byEar = #"""
    {"template":"keyboardFretboard","prompt":"Play the sound, then find its two notes on the keys.",
     "check":{"kind":"interaction","explanation":"A perfect fifth."},
     "fields":{"byEar":true,"instruments":["piano"],"target":{"kind":"notes","notes":["C","G"]}}}
    """#

  func testASoundFoundByEarIsHiddenThenGradedByItsNotesAnywhere() throws {
    let content = try content(byEar)
    let fields = try content.fields(as: KeyboardFretboardFields.self)

    XCTAssertEqual(
      KeyboardFretboard.initialPitches(
        answer: nil, fields: fields, isInteraction: true, phase: .answering), [])
    XCTAssertEqual(
      KeyboardFretboard.initialPitches(
        answer: nil, fields: fields, isInteraction: false, phase: .explore),
      [0, 7])
    XCTAssertTrue(KeyboardFretboard.grade(content, .notes(["C3", "G4"])))
    XCTAssertFalse(KeyboardFretboard.grade(content, .notes(["G3", "C4"])))
    XCTAssertFalse(KeyboardFretboard.grade(content, .notes(["C4", "F4"])))

    XCTAssertEqual(
      KeyboardFretboard.targetSound(.notes(["G", "C", "C"])).map(\.midi), [67, 60, 60])
    XCTAssertEqual(
      KeyboardFretboard.targetSound(.notes(["G", "C", "C", "D3"]), byEar: true).map(\.midi),
      [67, 72, 72, 50])
    XCTAssertEqual(
      KeyboardFretboard.targetSound(.chord(root: "A", quality: .minor)).map(\.midi), [69, 72, 76])
  }

  func testMovingLowEToTheFirstFretReplacesTheOpenNote() throws {
    let content = try content(
      #"""
      {"template":"keyboardFretboard","prompt":"Move the low E to the first fret.",
       "check":{"kind":"interaction","explanation":"F."},
       "fields":{"instruments":["guitar"],"start":{"kind":"notes","notes":["E2"]},"target":{"kind":"notes","notes":["F2"]}}}
      """#)
    let fields = try content.fields(as: KeyboardFretboardFields.self)
    XCTAssertFalse(fields.isMelody)
    let pitches = KeyboardFretboard.initialPitches(
      answer: nil, fields: fields, isInteraction: true, phase: .answering)
    var shape = try XCTUnwrap(KeyboardFretboard.voicing(for: pitches, single: "E2"))
    XCTAssertEqual(shape, [0, nil, nil, nil, nil, nil])
    shape[0] = 1
    XCTAssertTrue(
      KeyboardFretboard.grade(
        content, .notes(KeyboardFretboard.midis(of: shape).map(MusicNotes.midiToNote))))
  }

  func testPlayingGMajorOnTheGuitarIsRight() throws {
    let content = try content(
      #"""
      {"template":"keyboardFretboard","prompt":"Play a G major chord.",
       "check":{"kind":"interaction","explanation":"G major is G, B and D."},
       "fields":{"instruments":["guitar"],"target":{"kind":"chord","quality":"major","root":"G"}}}
      """#)
    let shape: GuitarVoicing = [3, 2, 0, 0, 0, 3]
    let notes = KeyboardFretboard.midis(of: shape).map(MusicNotes.midiToNote)

    XCTAssertEqual(notes, ["G2", "B2", "D3", "G3", "B3", "G4"])
    XCTAssertTrue(KeyboardFretboard.grade(content, .notes(notes)))
    XCTAssertFalse(KeyboardFretboard.grade(content, .notes(["G2", "C3", "D3"])))
  }

  private let ode =
    "X:1\nT:Ode to Joy\nC:Beethoven, 1824\nM:4/4\nL:1/4\nK:C\nE E F G | G F E D | C C D E | E3/2 D/2 D2 |]"

  func testReadsOdeToJoyBarByBar() {
    let tune = ABCTune(notation: ode)

    XCTAssertEqual(tune.bars.count, 4)
    XCTAssertEqual(tune.outline[0].map(\.midi), [64, 64, 65, 67])
    XCTAssertEqual(tune.outline[3].map(\.midi), [64, 62, 62])
    XCTAssertEqual(tune.bars[3].elements.map(\.written), [0.375, 0.125, 0.5])
    XCTAssertEqual(tune.bars[3].end, .final)
    XCTAssertEqual(tune.meter.beatLength, 0.25)

    // 80 beats a minute: a quarter lasts 0.75 s, and the 16 beats 12 s.
    let schedule = NotationPlayback.schedule(tune, bpm: 80)
    XCTAssertEqual(schedule.length, 12, accuracy: 1e-9)
    XCTAssertEqual(schedule.sounds.count, 15)
    XCTAssertEqual(schedule.sounds[1].at, 0.75, accuracy: 1e-9)
    XCTAssertEqual(schedule.sounds.last?.duration ?? 0, 1.5, accuracy: 1e-9)
  }

  func testReadsLengthsChordsTupletsBrokenRhythmsAndTies() {
    let tune = ABCTune(
      notation: "M:4/4\nL:1/8\nK:C\n\"C\"[CEG]2 (3cde A>B c/d/ | e4- e2 z2 |")
    let first = tune.bars[0].elements

    XCTAssertEqual(first[0].pitches.map(\.midi), [60, 64, 67])
    XCTAssertEqual(first[0].chordSymbol, "C")
    XCTAssertEqual(first[1].sounding, 1.0 / 12, accuracy: 1e-9)
    XCTAssertEqual(first[1].written, 0.125)
    XCTAssertEqual(first[1].tuplet?.number, 3)
    XCTAssertEqual(first[4].written, 0.1875)
    XCTAssertEqual(first[5].written, 0.0625)
    XCTAssertEqual(first[6].written, 0.0625)
    XCTAssertTrue(first[4].breaksBeam)
    XCTAssertFalse(first[2].breaksBeam)

    let second = tune.bars[1].elements
    XCTAssertTrue(second[0].isTied)
    XCTAssertTrue(second[1].continuesTie)
    XCTAssertTrue(second[2].isRest)

    // The tie rings on: e sounds once for six eighths.
    let schedule = NotationPlayback.schedule(tune, bpm: 60)
    let e = schedule.sounds.last { $0.midi == 76 }
    XCTAssertEqual(e?.duration ?? 0, 3, accuracy: 1e-9)
    XCTAssertEqual(tune.outline[1].map(\.midi), [76])
  }

  func testReadsPastBrokenLengthsAndTupletsWithoutCrashing() {
    let zeroTuplet = ABCTune(notation: "K:C\n(3:2:0C D E")
    XCTAssertEqual(zeroTuplet.outline[0].map(\.midi), [60, 62, 64])
    XCTAssertNil(zeroTuplet.bars[0].elements[0].tuplet)
    XCTAssertGreaterThan(
      NotationDrawing(tune: zeroTuplet, width: 330, space: 8, tabSpace: nil, textHeight: 16).height,
      0)

    let zeroDivisor = ABCTune(notation: "K:C\nC/0 D")
    XCTAssertTrue(zeroDivisor.bars[0].elements.allSatisfy { $0.sounding.isFinite })
    XCTAssertTrue(NotationPlayback.schedule(zeroDivisor, bpm: 80).length.isFinite)
  }

  func testTiesEachNoteOfAChordOnItsOwn() {
    let tune = ABCTune(notation: "M:4/4\nL:1/4\nK:C\n[C-EG] [CFA] |")
    let sounds = NotationPlayback.schedule(tune, bpm: 60).sounds

    // At 60 bpm a quarter lasts a second: C rings two, F and A are struck on the second beat.
    XCTAssertEqual(sounds.filter { $0.midi == 60 }.map(\.duration), [2])
    XCTAssertEqual(sounds.filter { $0.at == 1 }.map(\.midi).sorted(), [65, 69])
    XCTAssertEqual(tune.outline[0].map(\.midi), [60, 64, 67, 65, 69])
  }

  func testGivesAChordsNotesTheirOwnTabStrings() {
    let tune = ABCTune(notation: "K:C\n[DE]")
    let frets = NotationDrawing(tune: tune, width: 330, space: 8, tabSpace: 13, textHeight: 16)
      .items
      .compactMap { item -> String? in
        if case .text(let text, _, .tabFret) = item.mark { text } else { nil }
      }

    // E4 on the D string's second fret, D4 on the A string's fifth.
    XCTAssertEqual(frets, ["2", "5"])
  }

  func testRestsForEveryBarOfAMultibarRestAndChangesKeyWhereItSays() {
    let rests = ABCTune(notation: "M:4/4\nK:C\nC | Z2 | D |")
    XCTAssertEqual(rests.bars[1].elements[0].sounding, 2)

    let change = ABCTune(notation: "K:C\nF | [K:G] F | F |")
    XCTAssertEqual(change.fifths, 0)
    XCTAssertEqual(change.bars[1].elements[0].fifths, 1)
    XCTAssertEqual(change.outline.map { $0.map(\.midi) }, [[65], [66], [66]])
    XCTAssertGreaterThan(
      NotationDrawing(tune: change, width: 700, space: 8, tabSpace: nil, textHeight: 16).height, 0)
  }

  private func drawing(_ notation: String, width: CGFloat = 326) -> NotationDrawing {
    NotationDrawing(
      tune: ABCTune(notation: notation), width: width, space: 8, tabSpace: nil, textHeight: 16)
  }

  /// Where each staff line ends, top line of every staff first.
  private func staffEnds(_ drawing: NotationDrawing) -> [CGFloat] {
    let ends = drawing.items.compactMap { item -> CGFloat? in
      guard case .fill(let path) = item.mark, path.boundingRect.minX == 0,
        path.boundingRect.width > 100
      else { return nil }
      return path.boundingRect.maxX
    }
    return stride(from: 0, to: ends.count, by: 5).map { ends[$0] }
  }

  func testEveryFullLineEndsAtTheSameEdgeWithRepeatsAndNewKeys() {
    let notes = "C D E F | G A B c |"
    let staves = staffEnds(
      drawing("M:4/4\nL:1/4\nK:G\n\(notes) [K:D] \(notes) |: \(notes) C D [K:Eb] E F | G A B c |"))

    // The last staff is short.
    XCTAssertEqual(staves.count, 5)
    for end in staves.dropLast() { XCTAssertEqual(end, 326, accuracy: 0.01) }
  }

  func testAKeyChangeCancelsTheSignsItDrops() {
    func signs(_ notation: String) -> Int {
      drawing(notation, width: 700).items.filter { $0.element == nil }.count
    }

    // G to C draws one natural where it happens; the same music with no change draws none.
    XCTAssertEqual(signs("K:G\nC2 [K:C] D2 |"), signs("K:G\nC2 D2 |") + 1)
    XCTAssertEqual(signs("K:D\nC2 [K:F] D2 |"), signs("K:D\nC2 D2 |") + 3)
  }

  func testATripletsNumberSitsClearOfTheBeamBelowIt() throws {
    let items = drawing("L:1/8\nK:C\n(3cBA z2 |").items
    let number = try XCTUnwrap(
      items.compactMap { item -> CGFloat? in
        if case .text(_, let point, .tupletNumber) = item.mark { point.y } else { nil }
      }.first)
    let stems = items.compactMap { item -> CGFloat? in
      guard item.element != nil, case .fill(let path) = item.mark,
        path.boundingRect.height > 16
      else { return nil }
      return path.boundingRect.maxY
    }

    XCTAssertGreaterThan(number - 8, try XCTUnwrap(stems.max()))
  }

  func testAHeldNoteKeepsItsSharpOverTheBarLine() {
    let tune = ABCTune(notation: "M:4/4\nL:1/4\nK:C\n^F4-|F4|")
    let sounds = NotationPlayback.schedule(tune, bpm: 60).sounds

    XCTAssertEqual(sounds.map(\.midi), [66])
    XCTAssertEqual(sounds.map(\.duration), [8])
  }

  func testReadsTheFirstVoiceHoweverItsNamed() {
    func midis(_ notation: String) -> [Int] {
      ABCTune(notation: notation).outline.flatMap { $0.map(\.midi) }
    }

    XCTAssertEqual(midis("V:1\nK:C\nV:1\nCDEF|"), [60, 62, 64, 65])
    XCTAssertEqual(midis("V:1\nV:2\nK:C\nV:1\nCD|\nV:2\nEF|\nV:1\nGA|"), [60, 62, 67, 69])
    XCTAssertEqual(midis("V:1\nV:2\nK:C\nCD|[V:2]EF|[V:1]GA|"), [60, 62, 67, 69])
  }

  @MainActor
  func testLetsGoOfTheSoundOnceClosed() {
    weak var released: MusicAudio?

    do {
      let audio = MusicAudio()
      audio.onInterruption = { audio.stop() }
      released = audio
      audio.close()
    }

    XCTAssertNil(released)
  }

  func testSynthesizesEachVoiceAtItsPitch() throws {
    XCTAssertEqual(try loudestPeriodFrequency(.piano, midi: 69), 440, accuracy: 4)
    XCTAssertEqual(try loudestPeriodFrequency(.guitar, midi: 57), 220, accuracy: 3)
    XCTAssertEqual(try loudestPeriodFrequency(.held, midi: 57), 220, accuracy: 3)
  }

  func testEveryKindOfClickIsHeard() throws {
    for click in [MusicClick.accent, .beat, .hit] {
      let renderer = MusicRenderer(sampleRate: 48_000)
      renderer.schedule([.init(heardAt: 0, voice: .click, midi: 0, duration: 0, click: click)])
      let loudest = try render(renderer, seconds: 0.1).map(abs).max() ?? 0
      XCTAssertGreaterThan(loudest, 0.2, "\(click)")
    }
  }

  func testAHeldNoteLastsAsLongAsItsWritten() throws {
    let renderer = MusicRenderer(sampleRate: 48_000)
    renderer.schedule([.init(heardAt: 0, voice: .held, midi: 60, duration: 1, click: .beat)])
    let samples = try render(renderer, seconds: 1.4).map(abs)
    let loudest = { (from: Double) in
      samples[Int(from * 48_000)..<Int((from + 0.1) * 48_000)].max() ?? 0
    }
    XCTAssertEqual(loudest(0.85), loudest(0.2), accuracy: 0.03)
    XCTAssertEqual(loudest(1.25), 0)
  }

  /// A viola's middle C is on the staff's middle line, where a treble staff has a B.
  func testAStripWritesAnAltoStaffOnOneLine() throws {
    let tune = ABCTune(notation: "X:1\nM:4/4\nL:1/8\nK:C clef=alto\nC2 C2 z4 | C8 |]")
    let drawing = NotationDrawing(line: tune, barWidth: 200, space: 10)

    XCTAssertEqual(drawing.centers.count, 4)
    XCTAssertEqual(drawing.centers, drawing.centers.sorted())
    XCTAssertGreaterThan(drawing.end, try XCTUnwrap(drawing.centers.last))

    let whole = try XCTUnwrap(
      drawing.items.first { $0.element == NotationElementID(bar: 1, index: 0) })
    guard case .fill(let head) = whole.mark else { return XCTFail("The note has no head") }
    XCTAssertEqual(head.boundingRect.midY, 20, accuracy: 1)
  }

  func testStopsEverySoundAndRestsSilent() throws {
    let renderer = MusicRenderer(sampleRate: 48_000)
    renderer.schedule([.init(heardAt: 0, voice: .piano, midi: 60, duration: 1.2, click: .beat)])
    XCTAssertGreaterThan(try render(renderer, seconds: 0.1).map(abs).max() ?? 0, 0.05)

    renderer.stopAll()
    _ = try render(renderer, seconds: 0.05)
    XCTAssertEqual(try render(renderer, seconds: 0.05).map(abs).max() ?? 1, 0)
    XCTAssertTrue(renderer.isSilent)
  }

  private func content(_ json: String) throws -> ActivityStepContent {
    try JSONDecoder().decode(ActivityStepContent.self, from: Data(json.utf8))
  }

  private func render(_ renderer: MusicRenderer, seconds: Double) throws -> [Float] {
    let format = try XCTUnwrap(AVAudioFormat(standardFormatWithSampleRate: 48_000, channels: 1))
    let frames = 512
    var samples: [Float] = []

    for _ in 0..<Int(seconds * 48_000) / frames {
      let buffer = try XCTUnwrap(
        AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(frames)))
      buffer.frameLength = AVAudioFrameCount(frames)
      var timestamp = AudioTimeStamp()
      timestamp.mHostTime = mach_absolute_time()
      timestamp.mFlags = .hostTimeValid
      _ = renderer.render(
        timestamp: &timestamp, frameCount: frames, buffers: buffer.mutableAudioBufferList)
      samples += UnsafeBufferPointer(start: buffer.floatChannelData?[0], count: frames)
    }

    return samples
  }

  private func loudestPeriodFrequency(_ voice: MusicRenderer.VoiceKind, midi: Int) throws -> Double
  {
    let renderer = MusicRenderer(sampleRate: 48_000)
    renderer.schedule([.init(heardAt: 0, voice: voice, midi: midi, duration: 1, click: .beat)])
    let window = Array(try render(renderer, seconds: 0.4).dropFirst(4_800).prefix(8_192))

    XCTAssertLessThanOrEqual(window.map(abs).max() ?? 2, 1)

    let lags = (48_000 / 1_000)...(48_000 / 60)
    let best = lags.max { first, second in
      correlation(window, lag: first) < correlation(window, lag: second)
    }

    return 48_000 / Double(best ?? 1)
  }

  private func correlation(_ samples: [Float], lag: Int) -> Float {
    vDSP.dot(samples.dropLast(lag), samples.dropFirst(lag))
  }
}
