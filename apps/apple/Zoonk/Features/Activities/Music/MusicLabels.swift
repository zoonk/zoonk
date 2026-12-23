import Foundation

/// Mirrors main's `use-music-labels.ts` and `use-fretboard-labels.ts`. Names come in with "#" and "b"
/// and an optional octave, like "Eb4".
enum MusicLabels {
  private static var languageCode: String {
    Bundle.main.preferredLocalizations.first ?? "en"
  }

  static func display(_ name: String) -> String {
    MusicNotes.displayName(name, languageCode: languageCode)
  }

  static func chordSymbol(root: String, quality: ChordQuality) -> String {
    MusicNotes.chordSymbol(root: root, quality: quality, languageCode: languageCode)
  }

  static func sung(_ note: String) -> String {
    MusicNotes.sungName(note, languageCode: languageCode)
  }

  static func spoken(_ name: String) -> String {
    let shown = display(name)
    let letter = String(shown.prefix { $0 != "♯" && $0 != "♭" })

    if shown.contains("♯") {
      return String(
        localized: "\(letter) sharp", table: "ActivitiesMusic")
    }

    if shown.contains("♭") {
      return String(
        localized: "\(letter) flat", table: "ActivitiesMusic")
    }

    return letter
  }

  static func spokenList(_ names: [String]) -> String {
    names.isEmpty
      ? String(localized: "none", table: "ActivitiesMusic")
      : names.map(spoken).formatted(.list(type: .and, width: .narrow))
  }

  static func chord(root: String, quality: ChordQuality) -> String {
    let note = MusicNotes.displayChordRoot(root, quality: quality, languageCode: languageCode)

    return switch quality {
    case .augmented:
      String(
        localized: "\(note) augmented", table: "ActivitiesMusic")
    case .diminished:
      String(
        localized: "\(note) diminished", table: "ActivitiesMusic")
    case .dominant7:
      String(
        localized: "\(note) dominant seventh", table: "ActivitiesMusic")
    case .major:
      String(
        localized: "\(note) major", table: "ActivitiesMusic")
    case .major7:
      String(
        localized: "\(note) major seventh", table: "ActivitiesMusic")
    case .minor:
      String(
        localized: "\(note) minor", table: "ActivitiesMusic")
    case .minor7:
      String(
        localized: "\(note) minor seventh", table: "ActivitiesMusic")
    }
  }

  /// What an open string is called, on the screen and read aloud.
  static func stringName(_ note: String) -> String {
    MusicNotes.displayStringName(note, languageCode: languageCode)
  }

  static var stringNames: [String] {
    ["E", "A", "D", "G", "B", "E"].map(stringName)
  }

  static func string(_ index: Int) -> String {
    if index == 0 {
      return String(
        localized: "Low E string", table: "ActivitiesMusic")
    }

    if index == Guitar.tuning.count - 1 {
      return String(
        localized: "High E string", table: "ActivitiesMusic")
    }

    let note = stringNames[index]
    return String(
      localized: "\(note) string", table: "ActivitiesMusic")
  }

  static func position(fret: Int?, note name: String?) -> String {
    guard let fret, let name else {
      return String(
        localized: "Not played", table: "ActivitiesMusic")
    }

    let note = spoken(name)

    return fret == 0
      ? String(
        localized: "Open, \(note)", table: "ActivitiesMusic")
      : String(
        localized: "Fret \(fret), \(note)", table: "ActivitiesMusic",
        locale: .appLanguage)
  }
}
