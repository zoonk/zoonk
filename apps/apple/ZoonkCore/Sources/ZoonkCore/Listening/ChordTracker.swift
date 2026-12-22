struct HeardChord {
  let check: ChordCheck
  let at: Double
}

/// Judges one strum at a time, once a slow strum's last string has had time to ring.
struct ChordTracker {
  struct Moment {
    let asked: [Int]
    let latest: (Int) -> [Double]
    let now: Double
  }

  private struct Strum {
    let at: Double
    var isDone = false
    var lastString: Double
    var readings: [[Double]] = []
  }

  private let sampleRate: Double
  private let spectrum: NoteSpectrum
  private let notes = SoundingNotes()
  private var strum: Strum?
  private var hops = 0

  init(sampleRate: Double) {
    self.sampleRate = sampleRate
    spectrum = NoteSpectrum(sampleRate: sampleRate)
  }

  mutating func attack(at start: Double, _ moment: Moment) -> HeardChord? {
    if let strum, !strum.isDone, start - strum.lastString < ChordLimits.strumGapSeconds {
      self.strum?.lastString = start
      self.strum?.readings = []
      return nil
    }

    let heard = cutShort(moment)
    strum = Strum(at: start, lastString: start)
    return heard
  }

  mutating func hop(_ moment: Moment) -> HeardChord? {
    hops += 1

    guard let strum, !strum.isDone, hops.isMultiple(of: ChordLimits.hopsPerReading) else {
      return nil
    }

    let since = moment.now - strum.lastString

    guard since >= ChordLimits.firstReadingSeconds else {
      return nil
    }

    read(strum, moment)
    return since < ChordLimits.decideSeconds ? nil : judge(asked: moment.asked)
  }

  mutating func reset() {
    strum = nil
  }

  /// The next strum came early: enough was heard to say yes, not to say no.
  private mutating func cutShort(_ moment: Moment) -> HeardChord? {
    guard let strum, !strum.isDone,
      moment.now - strum.lastString >= ChordLimits.shortestSeconds
    else {
      return nil
    }

    read(strum, moment)
    let heard = judge(asked: moment.asked)
    return heard?.check.isRight == true ? heard : nil
  }

  private mutating func read(_ strum: Strum, _ moment: Moment) {
    let length = Int((moment.now - strum.at - ChordLimits.skipSeconds) * sampleRate)
    let bins = spectrum.read(moment.latest(min(Frame.spectrumWindow, length)))
    self.strum?.readings.append(notes.chances(in: bins))
  }

  private mutating func judge(asked: [Int]) -> HeardChord? {
    guard let strum else {
      return nil
    }

    let chances = (0..<Pitches.semitones).map { note in
      strum.readings.reduce(0) { $0 + $1[note] } / Double(strum.readings.count)
    }

    let check = ChordCheck(asked: asked, chances: chances)
    self.strum?.isDone = true
    return check.sounding.count < ChordLimits.minSounding
      ? nil : HeardChord(check: check, at: strum.at)
  }
}
