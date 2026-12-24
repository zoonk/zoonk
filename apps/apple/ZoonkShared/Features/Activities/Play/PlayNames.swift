import SwiftUI

/// Mirrors main's `use-step-name.ts` and `use-position-words.ts`.
extension PlayStep {
  /// The note or chord as the learner reads it: "Em", "D", or the syllable they sing.
  var name: String {
    switch sound {
    case .rest: ""
    case .chord(let root, let quality, _, _, _, _):
      MusicLabels.chordSymbol(root: root, quality: quality)
    case .note(let written, _, .height): MusicLabels.sung(written)
    case .note(let written, _, _): MusicLabels.display(written)
    }
  }

  /// The same name in full words, for VoiceOver.
  var spokenName: String {
    switch sound {
    case .chord(let root, let quality, _, _, _, _):
      MusicLabels.chord(root: root, quality: quality)
    case .note(_, _, .height), .rest: name
    case .note(let written, _, _): MusicLabels.spoken(written)
    }
  }

  func spokenPosition(on drawing: PlayDrawing) -> String {
    position.map { PlayPositionWords(drawing: drawing, written: written).words(for: $0) } ?? ""
  }
}

/// Where the hands go, in words: what a learner who can't see the drawing hears. Empty when this
/// version can't name a finger of it, since the rest alone would be another position.
struct PlayPositionWords {
  let drawing: PlayDrawing
  /// The step's notes, spelled for its key: one per key pressed.
  let written: [String]

  func words(for position: PlayPosition) -> String {
    switch position {
    case .frets(let presses):
      presses.enumerated().compactMap { index, press in
        press.map { string(presses.count - index, $0, hasFrets: true) }
      }.joined(separator: ". ")
    case .string(let index, let press):
      if case .string(let strings) = drawing {
        string(strings.count - index, press, hasFrets: false)
      } else {
        ""
      }
    case .keys(let keys):
      allNamed(zip(keys, written).map(key))?.joined(separator: ". ") ?? ""
    case .valves(let pressed, _):
      valves(pressed)
    case .slide(let position, _):
      String(
        localized: "Slide position \(String(position))", table: "ActivitiesPlay",
        comment: "VoiceOver: how far out a trombone's slide goes, from 1 (closed) to 7.")
    case .holes(let closed) where closed.isEmpty:
      String(
        localized: "No fingers", table: "ActivitiesPlay",
        comment: "VoiceOver: a clarinet note played with every hole open.")
    case .holes(let closed):
      if case .holes(let holes) = drawing {
        allNamed(holes.filter { closed.contains($0.id) }.map(finger))?.formatted(
          .list(type: .and).locale(.appLanguage)) ?? ""
      } else {
        ""
      }
    case .height:
      ""
    }
  }

  /// Players number the strings from the thinnest.
  private func string(_ number: Int, _ press: PlayPosition.StringPress, hasFrets: Bool) -> String {
    let string = String(number)
    let finger = press.finger.map(String.init) ?? ""

    if press.fret == 0 {
      return String(
        localized: "String \(string), open", table: "ActivitiesPlay",
        comment: "VoiceOver: a string played without a finger on it. Strings go by number.")
    }

    return hasFrets
      ? String(
        localized: "String \(string), fret \(String(press.fret)), finger \(finger)",
        table: "ActivitiesPlay",
        comment: "VoiceOver: where a finger goes on a guitar's neck; all three are numbers.")
      : String(
        localized: "String \(string), finger \(finger)", table: "ActivitiesPlay",
        comment: "VoiceOver: where a finger goes on a violin's neck; both are numbers.")
  }

  private func allNamed(_ words: [String?]) -> [String]? {
    words.contains(nil) ? nil : words.compactMap(\.self)
  }

  private func key(_ key: PlayPosition.Key, written: String) -> String? {
    guard let hand = key.hand else { return nil }
    guard let number = key.finger else {
      return hand == .left
        ? String(localized: "Left hand", table: "ActivitiesPlay")
        : String(localized: "Right hand", table: "ActivitiesPlay")
    }

    let note = MusicLabels.spoken(written)
    let finger = String(number)

    return hand == .left
      ? String(
        localized: "\(note), left hand, finger \(finger)", table: "ActivitiesPlay",
        comment: "VoiceOver: a piano key and the numbered finger that presses it.")
      : String(
        localized: "\(note), right hand, finger \(finger)", table: "ActivitiesPlay",
        comment: "VoiceOver: a piano key and the numbered finger that presses it.")
  }

  private func valves(_ pressed: [Int]) -> String {
    let numbers = pressed.map(String.init).formatted(.list(type: .and).locale(.appLanguage))

    return switch pressed.count {
    case 0:
      String(
        localized: "No valves", table: "ActivitiesPlay",
        comment: "VoiceOver: a trumpet note played with no valve pressed.")
    case 1:
      String(
        localized: "Valve \(numbers)", table: "ActivitiesPlay",
        comment: "VoiceOver: the one trumpet valve to press, by number.")
    default:
      String(
        localized: "Valves \(numbers)", table: "ActivitiesPlay",
        comment: "VoiceOver: the trumpet valves to press together, by number: \"1 and 2\".")
    }
  }

  private func finger(_ hole: PlayDrawing.Hole) -> String? {
    if hole.shape == .half {
      return String(
        localized: "Left index finger over half the hole", table: "ActivitiesPlay",
        comment: "VoiceOver: the finger rolls down and leaves an oboe's first hole half open.")
    }

    guard let hand = hole.hand, let finger = hole.finger else { return nil }

    return switch (hand, finger) {
    case (.left, .thumb): String(localized: "Left thumb", table: "ActivitiesPlay")
    case (.left, .index): String(localized: "Left index finger", table: "ActivitiesPlay")
    case (.left, .middle): String(localized: "Left middle finger", table: "ActivitiesPlay")
    case (.left, .ring): String(localized: "Left ring finger", table: "ActivitiesPlay")
    case (.left, .little): String(localized: "Left little finger", table: "ActivitiesPlay")
    case (.right, .thumb): String(localized: "Right thumb", table: "ActivitiesPlay")
    case (.right, .index): String(localized: "Right index finger", table: "ActivitiesPlay")
    case (.right, .middle): String(localized: "Right middle finger", table: "ActivitiesPlay")
    case (.right, .ring): String(localized: "Right ring finger", table: "ActivitiesPlay")
    case (.right, .little): String(localized: "Right little finger", table: "ActivitiesPlay")
    }
  }
}
