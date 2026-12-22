import Foundation

extension PlayScore.Part {
  /// Its steps in the order they're played, its repeats included.
  public var sequence: [PlayStep] {
    Array(repeating: steps, count: times).flatMap(\.self)
  }
}

extension [PlayStep] {
  /// The beat each step starts on, and the one the last ends on.
  public var beats: [Double] {
    reduce(into: [0]) { starts, step in starts.append((starts.last ?? 0) + step.beats) }
  }

  /// The step to show at `index`: a rest shows the note after it, for the hands to get there.
  public func shown(at index: Int) -> Int? {
    indices.first { $0 >= index && !self[$0].isRest } ?? lastIndex { !$0.isRest }
  }
}

extension PlayStep {
  public var isRest: Bool { sound == .rest }

  /// What it sounds, moved to the singer's own key.
  public func midis(transpose: Int = 0) -> [Int] {
    switch sound {
    case .note(_, let midi, _): [midi + transpose]
    case .chord(_, _, _, let midis, _, _): midis.map { $0 + transpose }
    case .rest: []
    }
  }

  /// The names of `midis`, spelled for the key or the chord.
  public var written: [String] {
    switch sound {
    case .note(let written, _, _): [written]
    case .chord(_, _, let written, _, _, _): written
    case .rest: []
    }
  }

  public var position: PlayPosition? {
    switch sound {
    case .note(_, _, let position), .chord(_, _, _, _, _, let position): position
    case .rest: nil
    }
  }

  /// `inTime` when the music goes on whether or not it was right.
  func target(transpose: Int?, inTime: Bool = false) -> ListenTarget? {
    switch sound {
    case .note(_, let midi, _): .note(midi: midi + (transpose ?? 0))
    case .chord(_, _, _, _, let pitchClasses, _):
      .chord(pitchClasses: pitchClasses, inTime: inTime)
    case .rest: nil
    }
  }

  /// Whether a steady pitch is this single note's, in any octave.
  func isPitch(_ sung: Double, transpose: Int?) -> Bool {
    guard case .note(_, let midi, _) = sound else { return false }
    let distance = abs(sung - Double(midi + (transpose ?? 0)))
    return abs(distance - 12 * (distance / 12).rounded()) <= 0.5
  }

  /// The one string or key that carries a note missing from two tries; nil when two share it, since
  /// nothing tells them apart.
  func hint(missing tries: [[Int]]) -> PlayHint {
    guard case .chord(_, _, _, _, let pitchClasses, let position) = sound else {
      return PlayHint(midi: nil)
    }

    let sounding =
      switch position {
      case .frets(let strings): strings.compactMap { $0?.midi }
      case .keys(let keys): keys.map(\.midi)
      default: [Int]()
      }
    let note = pitchClasses.first { pitch in tries.count { $0.contains(pitch) } >= 2 }
    let carriers = sounding.filter { $0 % 12 == note }
    return PlayHint(midi: carriers.count == 1 ? carriers.first : nil)
  }
}

extension ListenerEvent {
  func matches(_ limits: PlayScore.Limits) -> Bool {
    switch self {
    case .start: false
    case .chord(let check, _, _): check.isRight
    case .note(let note, _, _): note.match == .right || (limits.anyOctave && note.match == .octave)
    }
  }

  /// When its sound began.
  var at: Double {
    switch self {
    case .start(let at), .chord(_, let at, _), .note(_, let at, _): at
    }
  }

  /// The same event on a clock that read `start` when the microphone opened.
  public func placed(from start: Double) -> ListenerEvent {
    switch self {
    case .start(let at): .start(at: start + at)
    case .chord(let check, let at, let heardAt):
      .chord(check, at: start + at, heardAt: start + heardAt)
    case .note(let note, let at, let heardAt): .note(note, at: start + at, heardAt: start + heardAt)
    }
  }
}
