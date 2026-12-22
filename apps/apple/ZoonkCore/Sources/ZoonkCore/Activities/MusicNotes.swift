import Foundation

/// Mirrors core's `library/activities/templates/_utils/music.ts` and main's `music-notes.ts`: a
/// pitch class is 0 for C up to 11 for B, and MIDI 60 is middle C.
public enum MusicNotes {
  public static let octave = 12

  /// Note letters placed on the 12 semitones of an octave from C; "_" marks the black keys.
  private static let chromaticLetters = Array("C_D_EF_G_A_B")
  private static let letters = Array("CDEFGAB")

  /// How the keys are named in an answer: sharps, which core's pitch-class grading accepts.
  private static let sharpNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]

  /// Chord roots the way musicians usually write them: Eb and Bb, but F#.
  private static let rootNames = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]

  /// Chords stack thirds, so each tone above the root is two more letters up (C, E, G, B).
  private static let lettersPerThird = 2

  public static func mod(_ value: Int, _ by: Int) -> Int {
    ((value % by) + by) % by
  }

  /// Whether `note` is a note core takes: `^[A-G](?:#|b)?[0-8]?$`.
  public static func isNote(_ note: String) -> Bool {
    var characters = Array(note)

    guard let letter = characters.first, letters.contains(letter) else {
      return false
    }

    characters.removeFirst()

    if let sign = characters.first, sign == "#" || sign == "b" {
      characters.removeFirst()
    }

    if let digit = characters.first, ("0"..."8").contains(digit) {
      characters.removeFirst()
    }

    return characters.isEmpty
  }

  /// The note's pitch class, 0 for C up to 11 for B, or nil when it isn't a note.
  public static func pitchClass(_ note: String) -> Int? {
    guard isNote(note), let letter = note.first,
      let base = chromaticLetters.firstIndex(of: letter)
    else {
      return nil
    }

    return mod(base + accidentalShift(note), octave)
  }

  private static func accidentalShift(_ note: String) -> Int {
    switch note.dropFirst().first {
    case "#": 1
    case "b": -1
    default: 0
    }
  }

  /// The pitch classes of `notes`, sorted and once each, or nil when one isn't a note.
  public static func pitchClasses(of notes: [String]) -> [Int]? {
    var classes: [Int] = []

    for note in notes {
      guard let pitch = pitchClass(note) else {
        return nil
      }

      classes.append(pitch)
    }

    return Array(Set(classes)).sorted()
  }

  public static func chordPitchClasses(root: String, quality: ChordQuality) -> [Int]? {
    guard let rootClass = pitchClass(root) else {
      return nil
    }

    let above = quality.intervals.map { mod(rootClass + $0.semitones, octave) }
    return Array(Set([rootClass] + above)).sorted()
  }

  public static func midiToNote(_ midi: Int) -> String {
    let octaveNumber = Int((Double(midi) / Double(octave)).rounded(.down)) - 1
    return "\(sharpNames[mod(midi, octave)])\(octaveNumber)"
  }

  /// A note's MIDI number; notes written without an octave sit in `defaultOctave`. Cb and B#
  /// cross the octave line: Cb4 sits just below C4.
  public static func noteToMidi(_ note: String, defaultOctave: Int = 4) -> Int? {
    guard pitchClass(note) != nil, let letter = note.first,
      let letterPitch = chromaticLetters.firstIndex(of: letter)
    else {
      return nil
    }

    let written = note.last.flatMap { $0.wholeNumberValue }
    return ((written ?? defaultOctave) + 1) * octave + letterPitch + accidentalShift(note)
  }

  /// A pitch class named as a chord root would be: Eb rather than D#.
  public static func pitchClassName(_ pitch: Int) -> String {
    rootNames[mod(pitch, octave)]
  }

  public static func withoutOctave(_ note: String) -> String {
    note.last?.isNumber == true ? String(note.dropLast()) : note
  }

  /// The pitch written on `letter` (0 for C up to 6 for B), or by its plain name when that would
  /// take a double sharp or flat.
  public static func spellOnLetter(_ pitch: Int, letter: Int) -> String {
    let name = String(letters[mod(letter, letters.count)])

    return switch mod(pitch - (pitchClass(name) ?? 0), octave) {
    case 0: name
    case 1: "\(name)#"
    case octave - 1: "\(name)b"
    default: pitchClassName(pitch)
    }
  }

  /// The note `letterSteps` letters and `distance` semitones above `root`, spelled from the
  /// letter, so a minor third above C is Eb, never D#.
  private static func spellAbove(root: String, distance: Int, letterSteps: Int) -> String {
    let rootLetter = root.first.flatMap { letters.firstIndex(of: $0) } ?? 0
    return spellOnLetter((pitchClass(root) ?? 0) + distance, letter: rootLetter + letterSteps)
  }

  public static func spellChord(root: String, quality: ChordQuality) -> [String] {
    let name = withoutOctave(root)

    return [name]
      + quality.intervals.enumerated().map { index, interval in
        spellAbove(
          root: name, distance: interval.semitones, letterSteps: (index + 1) * lettersPerThird)
      }
  }

  public static func chordMidis(root: String, quality: ChordQuality) -> [Int] {
    let base = noteToMidi(root) ?? 0
    return [base] + quality.intervals.map { base + $0.semitones }
  }

  public static func nameChord(_ pitchClasses: [Int]) -> (root: String, quality: ChordQuality)? {
    let target = Array(Set(pitchClasses)).sorted()

    for root in rootNames {
      for quality in ChordQuality.allCases
      where chordPitchClasses(root: root, quality: quality) == target {
        return (root, quality)
      }
    }

    return nil
  }

  /// Whether a pitch class is a black key on the piano (its plain name needs a sharp).
  public static func isBlackKey(_ pitch: Int) -> Bool {
    sharpNames[mod(pitch, octave)].count > 1
  }

  private static let solfege = [
    "pt": ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"],
    "fr": ["Do", "Ré", "Mi", "Fa", "Sol", "La", "Si"],
    "es": ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"],
    "it": ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"],
    "tr": ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"],
    "ja": ["ド", "レ", "ミ", "ファ", "ソ", "ラ", "シ"],
    "ko": ["도", "레", "미", "파", "솔", "라", "시"],
  ]

  private static let namesNotesInWords: Set = ["de", "pl"]

  /// Notes are ド and 도 on the keys, but a chord or a guitar string goes by its letter.
  private static let namesChordsByLetter: Set = ["ja", "ko"]

  /// "Cis", "Es" and "As", with H for B and B for B flat: notes are words in German and Polish,
  /// never a letter with a sign.
  private static func germanNoteName(_ letter: String, accidental: String) -> String {
    if letter == "B", accidental == "b" {
      return "B"
    }

    let stem = letter == "B" ? "H" : letter

    return switch accidental {
    case "#": "\(stem)is"
    case "b": ["A", "E"].contains(stem) ? "\(stem)s" : "\(stem)es"
    default: stem
    }
  }

  private static func nameNote(_ note: String, language: String, syllables: [String]?) -> String {
    let letter = String(note.prefix(1))
    let accidental = String(note.dropFirst().prefix { $0 == "#" || $0 == "b" })

    if namesNotesInWords.contains(language) {
      return germanNoteName(letter, accidental: accidental)
    }

    let sign = accidental.map { $0 == "#" ? "♯" : "♭" }.joined()
    let syllable = syllables.flatMap { names in
      Array("CDEFGAB").firstIndex { String($0) == letter }.map { names[$0] }
    }
    return "\(syllable ?? letter)\(sign)"
  }

  public static func displayName(_ note: String, languageCode: String) -> String {
    let language = String(languageCode.prefix(2))
    return nameNote(note, language: language, syllables: solfege[language])
  }

  /// The name an open guitar string goes by.
  public static func displayStringName(_ note: String, languageCode: String) -> String {
    let language = String(languageCode.prefix(2))
    return namesChordsByLetter.contains(language)
      ? nameNote(note, language: language, syllables: nil)
      : displayName(note, languageCode: languageCode)
  }

  /// The root as a chord's name writes it: German and Polish put a minor chord's in lowercase
  /// ("c-Moll").
  public static func displayChordRoot(
    _ root: String, quality: ChordQuality, languageCode: String
  ) -> String {
    let name = displayStringName(root, languageCode: languageCode)
    let isMinor = quality == .minor || quality == .minor7

    return isMinor && namesNotesInWords.contains(String(languageCode.prefix(2)))
      ? name.lowercased() : name
  }

  /// "Em", as songbooks print it: a chord's symbol goes by letter even where its name is "mi menor".
  public static func chordSymbol(root: String, quality: ChordQuality, languageCode: String)
    -> String
  {
    let suffix =
      switch quality {
      case .augmented: "aug"
      case .diminished: "dim"
      case .dominant7: "7"
      case .major: ""
      case .major7: "maj7"
      case .minor: "m"
      case .minor7: "m7"
      }
    return nameNote(root, language: String(languageCode.prefix(2)), syllables: nil) + suffix
  }

  /// What a singer sings: syllables in every language, since the key is the singer's own.
  public static func sungName(_ note: String, languageCode: String) -> String {
    let language = String(languageCode.prefix(2))
    let syllable = displayName(note, languageCode: solfege[language] == nil ? "it" : language)
    return language == "en" ? syllable.replacingOccurrences(of: "Si", with: "Ti") : syllable
  }
}

/// A chord's quality, in core's order (`CHORD_QUALITIES`), which decides the name a set of notes
/// gets first.
public enum ChordQuality: String, CaseIterable, Codable, Hashable, Sendable {
  case augmented, diminished, dominant7, major, major7, minor, minor7

  public var intervals: [MusicInterval] {
    switch self {
    case .augmented: [.majorThird, .minorSixth]
    case .diminished: [.minorThird, .tritone]
    case .dominant7: [.majorThird, .perfectFifth, .minorSeventh]
    case .major: [.majorThird, .perfectFifth]
    case .major7: [.majorThird, .perfectFifth, .majorSeventh]
    case .minor: [.minorThird, .perfectFifth]
    case .minor7: [.minorThird, .perfectFifth, .minorSeventh]
    }
  }
}

public enum MusicInterval: Int {
  case minorSecond = 1
  case majorSecond, minorThird, majorThird, perfectFourth, tritone, perfectFifth
  case minorSixth, majorSixth, minorSeventh, majorSeventh, octave

  public var semitones: Int { rawValue }
}
