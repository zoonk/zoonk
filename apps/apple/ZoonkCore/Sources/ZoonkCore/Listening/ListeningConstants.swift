/// The web listener's numbers (`packages/player/src/listening/listening-constants.ts`), which every
/// port shares so each phone gives the same answers.
enum Pitches {
  static let semitones = 12
  static let a4Midi = 69.0
  static let a4Hz = 440.0
  static let cents = 100.0
}

/// In samples, the same at every sample rate: a hop is about 11 ms, a pitch window about 90 ms.
enum Frame {
  static let history = 65_536
  static let hop = 512
  static let onsetWindow = 2048
  static let pitchWindow = 4096
  static let spectrumWindow = 16_384
}

enum LevelLimits {
  /// Share of a second's samples at full scale before the input counts as clipped.
  static let clippedShare = 0.002
  static let clippedValue = 0.985
  static let loudestFallDbPerSecond = 1.0
  /// Sounds this far above the room are played on purpose; a fan or a road isn't.
  static let overRoomDb = 5.0
  static let quietDb = -62.0
  static let riseHops = 8
  static let roomRiseDbPerSecond = 3.0
  static let silenceDb = -120.0
  /// A new strum or note is at least this much louder than what still rings.
  static let strikeRiseDb = 5.0
  /// Sounds this far below the last ones played are the room: a voice next door, a chair.
  static let underLoudestDb = 30.0
}

enum PitchLimits {
  /// The first peak this close to the highest is the period, so an overtone isn't taken for it.
  static let firstPeakShare = 0.9
  static let hopsPerReading = 2
  static let maxHz = 4300.0
  static let minClarity = 0.8
  static let minHz = 26.0
}

/// Counted in pitch readings, about 23 ms apart.
enum NoteLimits {
  static let gapReadings = 3
  static let loudnessShare = 0.4
  static let otherReadings = 12
  static let rightReadings = 6
  static let rightWithin = 0.5
  static let steadyWithin = 0.6
}

enum OnsetLimits {
  static let bands = 32
  static let highestHz = 10_000.0
  static let lag = 2
  static let loudness = 100.0
  static let lowestHz = 80.0
  static let meanFrames = 24
  static let minGapSeconds = 0.06
  static let overMean = 0.5
  static let threshold = 0.25
}

/// The spectrum the note weights were trained on, in thirds of a semitone.
enum SpectrumScale {
  static let binsPerSemitone = 3
  static let contrastRadius = 18
  static let highestMidi = 115
  static let highestNote = 88
  static let lowestMidi = 36
  static let lowestNote = 40
}

enum ChordLimits {
  static let decideSeconds = 0.45
  static let firstReadingSeconds = 0.38
  static let hopsPerReading = 4
  static let minSounding = 2
  static let missingBelow = 0.07
  static let otherAbove = 0.85
  static let shortestSeconds = 0.25
  /// The pick's own noise comes first.
  static let skipSeconds = 0.05
  static let soundingAbove = 0.5
  /// Strings of one slow strum start this close together.
  static let strumGapSeconds = 0.18
}

enum TunerLimits {
  static let inTuneCents = 8
}
