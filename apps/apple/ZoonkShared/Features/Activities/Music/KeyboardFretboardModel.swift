import Foundation

enum NoteTarget: Decodable, Hashable, Sendable {
  case chord(root: String, quality: ChordQuality)
  case notes([String])

  private enum CodingKeys: String, CodingKey {
    case kind, notes, quality, root
  }

  init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)

    switch try container.decode(String.self, forKey: .kind) {
    case "chord":
      self = .chord(
        root: try container.decode(String.self, forKey: .root),
        quality: try container.decode(ChordQuality.self, forKey: .quality))
    case "notes":
      self = .notes(try container.decode([String].self, forKey: .notes))
    default:
      throw UnsupportedAPIEnum()
    }
  }

  var isMelody: Bool {
    if case .notes = self { true } else { false }
  }

  func pitches(of notes: [String]) -> [Int]? {
    guard isMelody else { return MusicNotes.pitchClasses(of: notes) }
    let played = notes.compactMap(MusicNotes.pitchClass)
    return played.count == notes.count ? played : nil
  }

  var pitches: [Int] {
    switch self {
    case .chord(let root, let quality):
      MusicNotes.chordPitchClasses(root: root, quality: quality) ?? []
    case .notes(let notes):
      pitches(of: notes) ?? []
    }
  }

  /// Its notes as written, without octaves: a chord spelled from its root (Eb in C minor).
  var spelling: [String] {
    switch self {
    case .chord(let root, let quality): MusicNotes.spellChord(root: root, quality: quality)
    case .notes(let notes): notes.map(MusicNotes.withoutOctave)
    }
  }

  /// The first note as written, which keeps its string; a chord names none.
  var written: String? {
    if case .notes(let notes) = self { notes.first } else { nil }
  }
}

struct KeyboardFretboardFields: Decodable, Hashable, Sendable {
  enum Instrument: String, OmittableAPIContent, Hashable, Sendable {
    case guitar, piano
  }

  /// The target sounds but isn't named or shown until the learner answers.
  let byEar: Bool?
  let instruments: [Instrument]
  let start: NoteTarget?
  let target: NoteTarget

  var isMelody: Bool { KeyboardFretboard.isTune(target, start: start) }

  var expected: [Int] {
    isMelody ? target.pitches : Array(Set(target.pitches)).sorted()
  }

  func pitches(of notes: [String]) -> [Int]? {
    isMelody ? target.pitches(of: notes) : MusicNotes.pitchClasses(of: notes)
  }

  var hasPlayableInstrument: Bool { showsPiano || showsGuitar }
  var isByEar: Bool { byEar == true }
  var showsPiano: Bool { instruments.contains(.piano) }
  var showsGuitar: Bool { instruments.contains(.guitar) }
}

/// Mirrors main's `keyboard-fretboard-notes.ts`.
enum KeyboardFretboard {
  /// The keyboard shows one octave from middle C: every note has one key.
  static let keyboardFrom = 60
  static let keyboardTo = 71

  static let melodyGap = 0.7
  static let chordGap = 0.03
  static let strumGap = 0.04
  /// One string after another, slow enough to see each.
  static let shownGap = 0.3

  static func isTune(_ target: NoteTarget, start: NoteTarget?) -> Bool {
    guard case .notes(let notes) = target else { return false }
    return start == nil || notes.count > Guitar.tuning.count
      || Set(target.pitches).count != notes.count
  }

  /// How each pitch class is spelled on screen: the way the target writes it (Eb in C minor),
  /// then the start, then the usual chord-root names.
  static func spelling(_ targets: [NoteTarget?]) -> @Sendable (Int) -> String {
    var spelled: [Int: String] = [:]

    for target in targets.reversed() {
      for name in target?.spelling ?? [] {
        if let pitch = MusicNotes.pitchClass(name) {
          spelled[pitch] = name
        }
      }
    }

    return { [spelled] pitch in
      spelled[MusicNotes.mod(pitch, MusicNotes.octave)] ?? MusicNotes.pitchClassName(pitch)
    }
  }

  /// The pressed key closest to this one, going around the octave.
  private static func closest(to pitch: Int, in pitches: [Int]) -> Int? {
    pitches.min { distance($0, pitch) < distance($1, pitch) }
  }

  private static func distance(_ first: Int, _ second: Int) -> Int {
    let apart = abs(first - second)
    return min(apart, MusicNotes.octave - apart)
  }

  /// Pressing a pressed key lets it go. Once as many are down as the sound has, a new one takes the
  /// place of the closest, so changing a note is one press and never leaves one too many. Where the
  /// whole change is one note, each press changes only that one: the others go back to the start.
  static func press(_ pitch: Int, in pitches: [Int], start: [Int], target: [Int]) -> [Int] {
    if pitches.contains(pitch) { return pitches.filter { $0 != pitch } }

    let isOneChange =
      start.count == target.count && target.filter { !start.contains($0) }.count == 1
    let isFull = pitches.count >= target.count
    let from = isOneChange && isFull ? start : pitches
    if from.contains(pitch) { return from }

    let moved = isFull ? closest(to: pitch, in: from) : nil
    return (from.filter { $0 != moved } + [pitch]).sorted()
  }

  /// As many places as the tune has notes, holding what the learner played so far.
  static func tuneSlots(_ count: Int, _ notes: [Int]) -> [Int?] {
    (0..<max(count, notes.count)).map { notes.indices.contains($0) ? notes[$0] : nil }
  }

  /// A note put in the first free place.
  static func filling(_ slots: [Int?], with note: Int) -> [Int?] {
    var next = slots
    if let free = slots.firstIndex(of: nil) { next[free] = note }
    return next
  }

  static func emptying(_ slots: [Int?], at index: Int) -> [Int?] {
    var next = slots
    next[index] = nil
    return next
  }

  /// Whether a place holds the tune's note, in any octave.
  static func mark(_ note: Int?, at index: Int, target: [Int], shows: Bool) -> ActivityTileMark {
    guard shows, let note else { return .plain }
    return target.indices.contains(index) && note % MusicNotes.octave == target[index]
      ? .right : .wrong
  }

  /// A try that didn't work marks its notes that don't belong, never the ones that do.
  static func answeringMarks(pressed: [Int], start: [Int], target: [Int], missed: Bool)
    -> [Int: NoteMarkKind]
  {
    Dictionary(
      pressed.map { pitch in
        let kind: NoteMarkKind =
          missed && !target.contains(pitch) ? .wrong : start.contains(pitch) ? .kept : .new
        return (keyboardFrom + pitch, kind)
      }, uniquingKeysWith: { $1 })
  }

  static func list(_ pitches: [Int], spell: (Int) -> String) -> String {
    pitches.map { MusicLabels.display(spell($0)) }.joined(separator: ", ")
  }

  /// What a set of notes is called: its chord, or its notes where it makes none.
  static func name(of pitches: [Int], spell: (Int) -> String) -> String {
    if let chord = MusicNotes.nameChord(pitches) {
      return MusicLabels.chord(root: chord.root, quality: chord.quality)
    }
    return pitches.isEmpty
      ? String(
        localized: "No notes yet", table: "ActivitiesMusic",
        comment: "[music] No key or fret of an instrument is pressed yet")
      : list(pitches, spell: spell)
  }

  static func pianoSummary(_ pitches: [Int], spell: (Int) -> String) -> String {
    let notes = MusicLabels.spokenList(pitches.map(spell))

    return String(
      localized: "A piano keyboard from C to B. Pressed: \(notes).", table: "ActivitiesMusic",
      comment: "What a piano reads to VoiceOver: the notes pressed on it")
  }

  static func checkedMarks(expected: [Int], pressed: [Int]) -> [Int: NoteMarkKind] {
    var marks: [Int: NoteMarkKind] = [:]

    for pitch in expected where !pressed.contains(pitch) {
      marks[keyboardFrom + pitch] = .missed
    }

    for pitch in pressed {
      marks[keyboardFrom + pitch] = expected.contains(pitch) ? .correct : .wrong
    }

    return marks
  }

  /// The notes of an answer, one per pressed key, named the way core grades them.
  static func notes(of pitches: [Int]) -> [String] {
    pitches.map { MusicNotes.midiToNote(keyboardFrom + $0) }
  }

  /// The bass of a guitar shape: the chord's root when the notes form one, else the lowest note.
  private static func bass(of pitches: [Int]) -> Int {
    let root = MusicNotes.nameChord(pitches).flatMap { MusicNotes.pitchClass($0.root) }
    return root ?? pitches.first ?? 0
  }

  /// A guitar shape for the pressed notes, or nil when one hand can't play them.
  static func voicing(for pitches: [Int], single: String? = nil) -> GuitarVoicing? {
    if pitches.count == 1, let single, let midi = MusicNotes.noteToMidi(single),
      let string = Guitar.tuning.lastIndex(where: { $0 <= midi }),
      midi - Guitar.tuning[string] <= MusicNotes.octave
    {
      var shape = Guitar.unplayed
      shape[string] = midi - Guitar.tuning[string]
      return shape
    }
    return pitches.isEmpty ? nil : Guitar.voicing(bass: bass(of: pitches), pitchClasses: pitches)
  }

  /// The neck with one finger on it, where a single note is played.
  static func fret(of midi: Int?) -> GuitarVoicing {
    midi.flatMap {
      voicing(for: [$0 % MusicNotes.octave], single: MusicNotes.midiToNote($0))
    } ?? Guitar.unplayed
  }

  static func pitches(of voicing: GuitarVoicing) -> [Int] {
    let pitches = voicing.enumerated().compactMap { string, fret in
      fret.map { Guitar.noteMidi(string: string, fret: $0) % MusicNotes.octave }
    }

    return Array(Set(pitches)).sorted()
  }

  static func midis(of voicing: GuitarVoicing) -> [Int] {
    voicing.enumerated().compactMap { string, fret in
      fret.map { Guitar.noteMidi(string: string, fret: $0) }
    }
  }

  /// The window of frets that shows a shape: from the nut unless the shape sits higher up.
  static func fretWindowStart(_ voicing: GuitarVoicing?) -> Int {
    let fretted = (voicing ?? []).compactMap { $0 }.filter { $0 > 0 }
    let highest = max(0, fretted.max() ?? 0)

    return highest <= Guitar.fretboardSpan ? 1 : fretted.min() ?? 1
  }

  /// Where the learner's notes begin: what they answered, or the sound they start from.
  static func initialPitches(answer: ActivityAnswer?, fields: KeyboardFretboardFields) -> [Int] {
    if let notes = answer?.notes, let answered = fields.pitches(of: notes) { return answered }
    let pitches = fields.start?.pitches ?? []
    return fields.isMelody ? pitches : Array(Set(pitches)).sorted()
  }

  /// Each note by itself, then all of them at once, so the learner hears what the sound is made of.
  static func shownSound(_ midis: [Int]) -> [MusicSound] {
    let gap = 0.45
    let together = Double(midis.count) * gap + chordGap
    return MusicSound.together(midis, gap: gap)
      + MusicSound.together(midis, gap: chordGap).map {
        MusicSound(at: together + $0.at, midi: $0.midi)
      }
  }

  static func melody(_ midis: [Int]) -> [MusicSound] {
    midis.enumerated().map { index, midi in
      MusicSound(at: Double(index) * melodyGap, midi: midi, duration: melodyGap)
    }
  }

  static func targetSound(_ target: NoteTarget, byEar: Bool = false) -> [MusicSound] {
    switch target {
    case .chord(let root, let quality):
      return MusicSound.together(MusicNotes.chordMidis(root: root, quality: quality), gap: chordGap)
    case .notes(let notes):
      var midis: [Int] = []
      for note in notes {
        guard let midi = MusicNotes.noteToMidi(note) else { continue }
        if byEar, let previous = midis.last, note.last?.isNumber != true {
          let octave = MusicNotes.octave
          midis.append(previous + ((midi - previous) % octave + octave) % octave)
        } else {
          midis.append(midi)
        }
      }
      return melody(midis)
    }
  }

  /// core's verdict (`pitchClasses` expected answer): the notes played, as pitch classes, are
  /// exactly the target's, in any octave.
  static func grade(_ content: ActivityStepContent, _ answer: ActivityAnswer) -> Bool {
    guard let fields = try? content.fields(as: KeyboardFretboardFields.self),
      answer.kind == "notes", let notes = answer.notes,
      let played = fields.pitches(of: notes)
    else {
      return false
    }

    let expected = fields.expected
    return !expected.isEmpty && played == expected
  }
}

enum NoteMarkKind: Hashable, Sendable {
  case correct, kept, missed, new, wrong
}

extension ActivityAnswer {
  /// A keyboard or fretboard answer: the notes played, as core grades them by pitch class.
  static func notes(_ notes: [String]) -> ActivityAnswer {
    ActivityAnswer(
      value: .object(["kind": .string("notes"), "notes": .array(notes.map(JSONValue.string))]))
  }

  var notes: [String]? {
    guard kind == "notes", case .array(let items) = value["notes"] else {
      return nil
    }

    return items.compactMap { if case .string(let text) = $0 { text } else { nil } }
  }
}
