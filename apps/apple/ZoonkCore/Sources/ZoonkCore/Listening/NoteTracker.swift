import Foundation

public struct HeardNote: Equatable, Sendable {
  public enum Match: Sendable {
    case octave, other, right
  }

  /// From the asked note when it was right, from the nearest note otherwise.
  public let cents: Int
  public let match: Match
  public let midi: Int

  init(_ midi: Double, asked: Int) {
    let distance = abs(midi - Double(asked))
    let semitones = Double(Pitches.semitones)
    let fromOctave = abs(distance - (distance / semitones).roundedHalfUp * semitones)

    match =
      if distance <= NoteLimits.rightWithin {
        .right
      } else if fromOctave <= NoteLimits.rightWithin {
        .octave
      } else {
        .other
      }

    self.midi = match == .right ? asked : Int(midi.roundedHalfUp)
    cents = Int(((midi - Double(self.midi)) * Pitches.cents).roundedHalfUp)
  }
}

extension Double {
  /// JavaScript's `Math.round`, which takes -2.5 to -2 where Swift's `rounded()` takes it to -3.
  var roundedHalfUp: Double { (self + 0.5).rounded(.down) }
}

/// Follows one steady pitch at a time and judges it once. A note already heard counts again only when
/// it's struck again, louder than it had faded to, so one still ringing is never a new answer.
struct NoteTracker {
  /// `rise` is how far it climbed back from its quietest since it was heard.
  private struct Ringing {
    let midi: Double
    var quietest: Double
    var rise = 0.0
  }

  private var steady: [Double] = []
  private var gap = 0
  private var loudness = LevelLimits.silenceDb
  private var ringing: Ringing?
  private var isJudged = false

  mutating func attack() {
    steady = []
    isJudged = false
  }

  mutating func read(_ pitch: Pitch?, db: Double, asked: Int?) -> HeardNote? {
    hearLoudness(db)

    guard let pitch, pitch.clarity >= PitchLimits.minClarity else {
      gap += 1

      if gap >= NoteLimits.gapReadings {
        attack()
      }

      return nil
    }

    gap = 0
    follow(pitch.midi)

    guard let asked, !isJudged, steady.count >= NoteLimits.rightReadings else {
      return nil
    }

    let midi = median(steady)
    let heard = HeardNote(midi, asked: asked)

    guard heard.match == .right || steady.count >= NoteLimits.otherReadings,
      !isStillRinging(midi)
    else {
      return nil
    }

    isJudged = true
    keepRinging()
    return heard
  }

  /// What sounds now belongs to the question before.
  mutating func reset() {
    keepRinging()
    attack()
  }

  /// The pitch once it holds still, for a tuner; nil while it moves or stops.
  var steadyPitch: Double? {
    steady.count < NoteLimits.rightReadings ? nil : median(steady)
  }

  private mutating func hearLoudness(_ db: Double) {
    loudness += (db - loudness) * NoteLimits.loudnessShare

    if var ringing {
      ringing.quietest = min(ringing.quietest, loudness)
      ringing.rise = max(ringing.rise, loudness - ringing.quietest)
      self.ringing = ringing
    }
  }

  private mutating func follow(_ midi: Double) {
    if !steady.isEmpty, abs(midi - median(steady)) > NoteLimits.steadyWithin {
      attack()
    }

    steady.append(midi)
  }

  private func isStillRinging(_ midi: Double) -> Bool {
    guard let ringing else {
      return false
    }

    return abs(ringing.midi - midi) <= NoteLimits.steadyWithin
      && ringing.rise < LevelLimits.strikeRiseDb
  }

  private mutating func keepRinging() {
    if !steady.isEmpty {
      ringing = Ringing(midi: median(steady), quietest: loudness)
    }
  }

  private func median(_ values: [Double]) -> Double {
    values.sorted()[values.count / 2]
  }
}
