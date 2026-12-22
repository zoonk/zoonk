import Foundation
import XCTest

@testable import ZoonkCore

final class MusicTheoryTests: XCTestCase {
  func testConvertsBetweenNamesAndMidiAroundMiddleC() {
    XCTAssertEqual(MusicNotes.noteToMidi("C4"), 60)
    XCTAssertEqual(MusicNotes.noteToMidi("Eb"), 63)
    XCTAssertEqual(MusicNotes.noteToMidi("F#3"), 54)
    XCTAssertEqual(MusicNotes.noteToMidi("Cb4"), 59)
    XCTAssertNil(MusicNotes.noteToMidi("H"))
    XCTAssertEqual(MusicNotes.midiToNote(61), "C#4")
    XCTAssertEqual(MusicNotes.midiToNote(48), "C3")
  }

  func testReadsPitchClassesAsCoreDoes() {
    XCTAssertEqual(MusicNotes.pitchClass("Cb"), 11)
    XCTAssertEqual(MusicNotes.pitchClass("B#"), 0)
    XCTAssertNil(MusicNotes.pitchClass("E#9"))
    XCTAssertNil(MusicNotes.pitchClass("c"))
    XCTAssertEqual(MusicNotes.pitchClasses(of: ["G3", "C4", "G"]), [0, 7])
    XCTAssertNil(MusicNotes.pitchClasses(of: ["C", "X"]))
  }

  func testSpellsChordTonesFromTheRootsLetter() {
    XCTAssertEqual(MusicNotes.spellChord(root: "C", quality: .minor), ["C", "Eb", "G"])
    XCTAssertEqual(MusicNotes.spellChord(root: "F#", quality: .major), ["F#", "A#", "C#"])
    XCTAssertEqual(MusicNotes.spellChord(root: "Bb", quality: .dominant7), ["Bb", "D", "F", "Ab"])
    XCTAssertEqual(MusicNotes.spellChord(root: "C", quality: .augmented), ["C", "E", "G#"])
    XCTAssertEqual(MusicNotes.spellChord(root: "B", quality: .diminished), ["B", "D", "F"])
    XCTAssertEqual(MusicNotes.spellChord(root: "F#", quality: .augmented), ["F#", "A#", "D"])
  }

  func testNamesTheChordASetOfPitchClassesForms() {
    XCTAssertEqual(MusicNotes.nameChord([0, 3, 7])?.root, "C")
    XCTAssertEqual(MusicNotes.nameChord([0, 3, 7])?.quality, .minor)
    XCTAssertEqual(MusicNotes.nameChord([7, 11, 2, 5])?.root, "G")
    XCTAssertEqual(MusicNotes.nameChord([7, 11, 2, 5])?.quality, .dominant7)
    XCTAssertNil(MusicNotes.nameChord([0, 2, 4]))
  }

  func testNamesNotesChordsAndStringsAsEachLanguageDoes() {
    func note(_ name: String, _ language: String) -> String {
      MusicNotes.displayName(name, languageCode: language)
    }

    func root(_ name: String, _ quality: ChordQuality, _ language: String) -> String {
      MusicNotes.displayChordRoot(name, quality: quality, languageCode: language)
    }

    XCTAssertEqual(["Eb", "Bb", "F#4"].map { note($0, "en") }, ["E♭", "B♭", "F♯"])
    XCTAssertEqual(["C", "Eb", "F#4"].map { note($0, "pt-BR") }, ["Dó", "Mi♭", "Fá♯"])
    XCTAssertEqual(
      ["B", "Bb", "C#", "Eb", "Ab", "Db"].map { note($0, "de") },
      ["H", "B", "Cis", "Es", "As", "Des"])
    XCTAssertEqual(["B", "Bb", "Eb"].map { note($0, "pl") }, ["H", "B", "Es"])
    XCTAssertEqual(note("C", "ja"), "ド")

    XCTAssertEqual(root("C", .minor, "pt"), "Dó")
    XCTAssertEqual(root("F#", .minor, "de"), "fis")
    XCTAssertEqual(root("F#", .major, "de"), "Fis")
    XCTAssertEqual(root("Bb", .minor7, "pl"), "b")
    XCTAssertEqual(root("Eb", .minor, "ja"), "E♭")

    XCTAssertEqual(MusicNotes.displayStringName("A", languageCode: "ko"), "A")
    XCTAssertEqual(MusicNotes.displayStringName("A", languageCode: "pt"), "Lá")
    XCTAssertEqual(MusicNotes.displayStringName("B", languageCode: "de"), "H")
  }

  private func voicing(_ pitches: [Int], bass: Int? = nil) -> GuitarVoicing? {
    Guitar.voicing(bass: bass ?? pitches.first ?? 0, pitchClasses: pitches)
  }

  func testFindsTheOpenShapesGuitaristsLearnFirst() {
    XCTAssertEqual(voicing([0, 4, 7]), [nil, 3, 2, 0, 1, 0])
    XCTAssertEqual(voicing([7, 11, 2]), [3, 2, 0, 0, 0, 3])
    XCTAssertEqual(voicing([2, 6, 9]), [nil, nil, 0, 2, 3, 2])
    XCTAssertEqual(voicing([9, 0, 4]), [nil, 0, 2, 2, 1, 0])
    XCTAssertEqual(voicing([4, 7, 11]), [0, 2, 2, 0, 0, 0])
  }

  func testUsesABarreAndKeepsTheBassAndGivesUp() {
    XCTAssertEqual(voicing([5, 9, 0]), [1, 3, 3, 2, 1, 1])
    XCTAssertEqual(voicing([0, 3, 7]), [nil, 3, 1, 0, 1, 3])
    XCTAssertEqual(voicing([0, 4, 7], bass: 7), [3, 3, 2, 0, 1, 0])
    XCTAssertNil(voicing([0, 1, 2, 3, 4, 5, 6]))
    XCTAssertNil(voicing([]))
  }

  private let clave = #"""
    {"template":"rhythmTapper","prompt":"Tap the son clave over the beat.",
     "check":{"kind":"interaction","explanation":"Three hits, then two."},
     "fields":{"pattern":"x..x..x...x.x...","rounds":2,"stepsPerBeat":4,"tempo":90,"toleranceMs":100}}
    """#

  func testPlacesEveryTapOfEveryRoundOnTheGrid() throws {
    let fields = try content(clave).fields(as: RhythmTapperFields.self)
    let times = fields.tapTimesMs

    XCTAssertEqual(times.count, 10)
    XCTAssertEqual(times[0], 0)
    XCTAssertEqual(times[5], 16 * 60_000 / 90 / 4, accuracy: 1e-9)
    XCTAssertEqual(fields.hitSteps, [0, 3, 6, 10, 12])
  }

  func testTakesOutASteadyDelayButNotARhythmOnOtherBeats() {
    XCTAssertEqual(
      Rhythm.tapOffsets(deviceDelayMs: nil, expectedMs: [0, 500, 1000], tapsMs: [210, 700, 1220]),
      [0, -10, 10])
    XCTAssertTrue(
      Rhythm.tapOffsets(deviceDelayMs: nil, expectedMs: [0, 500], tapsMs: [700, 1200])!
        .allSatisfy { $0 > 100 })
    XCTAssertNil(Rhythm.tapOffsets(deviceDelayMs: nil, expectedMs: [0, 500], tapsMs: [0]))
  }

  func testTakesOutAMeasuredDelayThenExcusesOnlyASmallDrift() {
    XCTAssertEqual(
      Rhythm.tapOffsets(deviceDelayMs: 350, expectedMs: [0, 500, 1000], tapsMs: [360, 840, 1370]),
      [0, -20, 10])
    XCTAssertEqual(
      Rhythm.tapOffsets(deviceDelayMs: 0, expectedMs: [0, 500, 1000], tapsMs: [150, 650, 1150]),
      [90, 90, 90])
  }

  func testGradesARhythmForgivingOneSteadyDelay() throws {
    let tapper = try content(clave)
    let expected = try tapper.fields(as: RhythmTapperFields.self).tapTimesMs

    func grade(_ taps: [Double], delay: Double? = nil) -> Bool {
      Rhythm.grade(tapper, .rhythm(tapTimesMs: taps, deviceDelayMs: delay))
    }

    XCTAssertTrue(grade(expected.map { $0 + 180 }))
    XCTAssertFalse(grade(expected.map { $0 + 670 }))
    XCTAssertFalse(
      grade(expected.enumerated().map { $0.offset == 2 ? $0.element - 150 : $0.element }))
    XCTAssertFalse(grade(expected.map { $0 + 450 }))
    XCTAssertTrue(grade(expected.map { $0 + 450 }, delay: 440))
  }

  func testReadsTheDeviceDelayFromTapsAlongWithClicks() {
    let clicks: [Double] = [0, 1000, 2000, 3000, 4000, 5000]

    func after(_ offsets: [Double]) -> [Double] {
      zip(clicks, offsets).map { $0 + $1 }
    }

    XCTAssertEqual(
      Rhythm.estimateDeviceDelay(
        clicksMs: clicks, intervalMs: 1000, tapsMs: after([240, 260, 250, 230, 270, 250])),
      250)
    XCTAssertEqual(
      Rhythm.estimateDeviceDelay(
        clicksMs: clicks, intervalMs: 1000, tapsMs: after([-20, 10, 0, -10, 20, 0]) + [2400]), 0)
    XCTAssertEqual(
      Rhythm.estimateDeviceDelay(
        clicksMs: clicks, intervalMs: 1000, tapsMs: after([470, 480, 460, 490, 475, 480])),
      478)
    XCTAssertNil(
      Rhythm.estimateDeviceDelay(
        clicksMs: clicks, intervalMs: 1000, tapsMs: after([100, 120, 110])))
  }

  func testJudgesEachTapAfterTakingTheDelayOut() {
    let expected: [Double] = [0, 500, 1000, 1500]
    let steady = Rhythm.results(
      beatMs: 500, deviceDelayMs: nil, expectedMs: expected, tapsMs: [150, 640, 1170, 1650],
      toleranceMs: 60)

    XCTAssertEqual(steady.extraTaps, 0)
    XCTAssertEqual(steady.hits.map(\.status), [.onTime, .onTime, .onTime, .onTime])

    let mixed = Rhythm.results(
      beatMs: 500, deviceDelayMs: nil, expectedMs: expected, tapsMs: [0, 420, 1100, 1500, 1520],
      toleranceMs: 50)

    XCTAssertEqual(mixed.hits.map(\.status), [.onTime, .early, .late, .onTime])
    XCTAssertEqual(mixed.hits[1].offsetMs, -80)
    XCTAssertEqual(mixed.extraTaps, 1)

    let missing = Rhythm.results(
      beatMs: 500, deviceDelayMs: nil, expectedMs: expected, tapsMs: [0, 500], toleranceMs: 50)
    XCTAssertEqual(missing.hits.map(\.status), [.onTime, .onTime, .missed, .missed])
  }

  func testAppliesTheKeyBarAccidentalsAndOctaves() {
    let tune = ABCTune(notation: "M:3/4\nL:1/8\nK:G\nF f ^c c =F F | c' C, B,, |")

    XCTAssertEqual(tune.fifths, 1)
    XCTAssertEqual(tune.outline[0].map(\.midi), [66, 78, 73, 73, 65, 65])
    XCTAssertEqual(tune.outline[1].map(\.midi), [84, 48, 47])
    XCTAssertEqual(tune.bars[0].elements[2].pitches[0].accidental, .sharp)
    XCTAssertNil(tune.bars[0].elements[3].pitches[0].accidental)
    XCTAssertEqual(ABCTune(notation: "K:Bb\nB e").outline[0].map(\.midi), [70, 75])
    XCTAssertEqual(ABCTune(notation: "K:Am\nG").fifths, 0)
    XCTAssertEqual(
      ABCTune(notation: "K:Eb\nE ^C _G E").outline[0].map(\.name), ["Eb", "C#", "Gb", "Eb"])
    XCTAssertEqual(ABCTune(notation: "K:D dorian\nF").outline[0].map(\.midi), [65])
    XCTAssertEqual(ABCTune(notation: "K:F#m\nc").fifths, 3)
    XCTAssertEqual(ABCTune(notation: "K:C clef=bass\nC,").clef, .bass)
  }

  func testFollowsRepeatsAndEndings() {
    XCTAssertEqual(ABCTune(notation: "K:C\n|: C | D :| E |").playOrder, [0, 1, 0, 1, 2])
    XCTAssertEqual(
      ABCTune(notation: "K:C\nC |: D |1 E :|2 F | G |]").playOrder, [0, 1, 2, 1, 3, 4])
    XCTAssertEqual(ABCTune(notation: "K:C\nC | D :| E |").playOrder, [0, 1, 0, 1, 2])
  }

  func testTimesCompoundMetersByTheDottedQuarter() {
    XCTAssertEqual(ABCTune.Meter.fraction(6, 8).beatLength, 0.375)
    XCTAssertEqual(ABCTune.Meter.cut.beatLength, 0.5)
    XCTAssertEqual(ABCTune.Meter.none.beatLength, 0.25)
    XCTAssertEqual(ABCTune(notation: "M:2/4\nK:C\nC").bars[0].elements[0].written, 0.0625)
  }

  private func content(_ json: String) throws -> ActivityStepContent {
    try JSONDecoder().decode(ActivityStepContent.self, from: Data(json.utf8))
  }

  /// Songbooks print chords by letter where notes are sung as syllables, and a singer sings
  /// syllables wherever they live.
  func testNamesChordsByLetterAndSungNotesBySyllable() {
    func chord(_ language: String) -> String {
      MusicNotes.chordSymbol(root: "B", quality: .minor, languageCode: language)
    }
    XCTAssertEqual(chord("en"), "Bm")
    XCTAssertEqual(chord("pt"), "Bm")
    XCTAssertEqual(chord("ja"), "Bm")
    XCTAssertEqual(chord("de"), "Hm")
    XCTAssertEqual(MusicNotes.sungName("B4", languageCode: "en"), "Ti")
    XCTAssertEqual(MusicNotes.sungName("B4", languageCode: "de"), "Si")
    XCTAssertEqual(MusicNotes.sungName("C4", languageCode: "pt"), "Dó")
  }
}
