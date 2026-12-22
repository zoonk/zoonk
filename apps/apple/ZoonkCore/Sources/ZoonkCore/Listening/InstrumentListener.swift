import Foundation

public enum ListenTarget: Equatable, Sendable {
  /// `inTime`: the music goes on whether or not it was right.
  case chord(pitchClasses: [Int], inTime: Bool = false)
  case note(midi: Int)
  /// Only when each sound starts: claps, taps, drums, strums.
  case rhythm
}

extension ListenTarget? {
  /// In time, a strum is judged by the chord asked when it began, even once the next is asked.
  func keepsStrum(of before: ListenTarget?) -> Bool {
    if case .chord(_, inTime: true) = self, case .chord = before { true } else { false }
  }
}

/// `at` and `heardAt` count seconds of microphone input.
public enum ListenerEvent: Equatable, Sendable {
  case chord(ChordCheck, at: Double, heardAt: Double)
  case note(HeardNote, at: Double, heardAt: Double)
  case start(at: Double)
}

/// What sounds now, for a tuner or a meter. `midi` has decimals: 69.1 is A4, 10 cents high.
public struct ListenerReading: Equatable, Sendable {
  public let level: InputLevel
  public let midi: Double?
  public let seconds: Double
}

/// Hears which notes and chords an instrument plays. A port of the web's `createListener`
/// (`packages/player/src/listening`), with the same answers for the same sound.
public struct InstrumentListener {
  private let sampleRate: Double
  private var levels: LevelMeter
  private var onsets: OnsetDetector
  private let pitches: PitchDetector
  private var chords: ChordTracker
  private var notes = NoteTracker()
  private var history = [Double](repeating: 0, count: Frame.history)
  private var pending: [Double] = []
  private var heard = 0
  private var isPaused = false
  private var lastStart = 0.0
  private var level = InputLevel.silence
  private var target: ListenTarget?

  public init(sampleRate: Double) {
    self.sampleRate = sampleRate
    levels = LevelMeter(sampleRate: sampleRate)
    onsets = OnsetDetector(sampleRate: sampleRate)
    pitches = PitchDetector(sampleRate: sampleRate)
    chords = ChordTracker(sampleRate: sampleRate)
    pending.reserveCapacity(Frame.hop)
  }

  public var reading: ListenerReading {
    ListenerReading(level: level, midi: notes.steadyPitch, seconds: Double(heard) / sampleRate)
  }

  /// Drops what still sounds, except a strum in time.
  public mutating func setTarget(_ next: ListenTarget?) {
    let keepsStrum = next.keepsStrum(of: target)
    target = next
    if !keepsStrum { reset() }
  }

  /// Stops judging while the app itself makes a sound.
  public mutating func pause() {
    isPaused = true
    reset()
  }

  /// Judges only what starts from here on; a note still ringing doesn't count.
  public mutating func resume() {
    isPaused = false
    reset()
  }

  /// Takes samples from -1 to 1, in chunks of any size.
  public mutating func push(_ samples: some Sequence<Float>) -> [ListenerEvent] {
    var events: [ListenerEvent] = []

    for sample in samples {
      pending.append(Double(sample))

      if pending.count == Frame.hop {
        events += readHop()
        pending.removeAll(keepingCapacity: true)
      }
    }

    return events
  }

  private mutating func reset() {
    chords.reset()
    notes.reset()
  }

  private func latest(_ count: Int) -> [Double] {
    Array(history.suffix(count))
  }

  private mutating func readHop() -> [ListenerEvent] {
    history.removeFirst(Frame.hop)
    history.append(contentsOf: pending)
    heard += Frame.hop
    level = levels.read(pending)

    let now = Double(heard) / sampleRate
    let isStart = onsets.read(latest(Frame.onsetWindow), isPlaying: level.isPlaying)

    if isPaused {
      return readNote(now)
    }

    let at = now - Double(Frame.hop + Frame.onsetWindow / 2) / sampleRate

    if isStart {
      lastStart = at
      notes.attack()
    }

    let start = isStart ? at : nil
    return (isStart ? [.start(at: at)] : []) + readNote(now) + readChord(now, start: start)
  }

  private mutating func readNote(_ now: Double) -> [ListenerEvent] {
    guard (heard / Frame.hop).isMultiple(of: PitchLimits.hopsPerReading) else {
      return []
    }

    let asked: Int?

    switch target {
    case .chord, .rhythm:
      return []
    case .note(let midi):
      asked = isPaused ? nil : midi
    case nil:
      asked = nil
    }

    let pitch = level.isPlaying ? pitches.read(latest(Frame.pitchWindow)) : nil
    let note = notes.read(pitch, db: level.db, asked: asked)
    return note.map { [.note($0, at: lastStart, heardAt: now)] } ?? []
  }

  private mutating func readChord(_ now: Double, start: Double?) -> [ListenerEvent] {
    guard case .chord(let pitchClasses, let inTime) = target else {
      return []
    }

    let history = history
    let moment = ChordTracker.Moment(
      latest: { Array(history.suffix($0)) }, now: now)
    let asked = ChordTracker.Asked(pitchClasses: pitchClasses, inTime: inTime)
    // The same chord strummed again over its own ring gets little louder.
    let isStrum = inTime || level.riseDb >= LevelLimits.strikeRiseDb

    let chord =
      if let start, isStrum {
        chords.attack(at: start, asked: asked, moment)
      } else {
        chords.hop(moment)
      }

    return chord.map { [.chord($0.check, at: $0.at, heardAt: now)] } ?? []
  }
}
