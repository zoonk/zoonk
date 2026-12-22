import Foundation

/// Every moment of a part that keeps time, in seconds on the clock the set runs by.
public struct PlayTimeline: Hashable, Sendable {
  /// The learner sees where the hands go before the count starts.
  private static let ready = 1.5
  private static let fewestClicks = 3
  /// A chord is judged this long after it's strummed, so its step can't give way sooner.
  private static let chordVerdict = 0.65

  public let beat: Double
  /// When each click of the count-in falls.
  public let clicks: [Double]
  public let endsAt: Double
  /// The step it starts on: later than the first when Play along takes over midway.
  public let from: Int
  /// When a sound starts counting for each step, a little before its own time.
  let opens: [Double]
  /// When each step is shown large: ahead of its time, so the hands can get there.
  let shows: [Double]
  public let starts: [Double]

  init(part: PlayScore.Part, from: Int, early: Double, now: Double) {
    let steps = part.sequence
    let beats = steps.beats
    let beat = 60 / Double(part.tempo)
    let count = Self.countBeats(part, from: from)
    let lead = count * beat
    let firstAt = now + Self.ready + lead
    let starts = beats.map { firstAt + ($0 - beats[from]) * beat }

    func before(_ index: Int) -> Double {
      index == from || index == 0 ? .infinity : steps[index - 1].beats * beat
    }

    func earlier(_ index: Int) -> Double {
      if index > 0, case .chord = steps[index - 1].sound {
        return max(0, min(early, before(index) - Self.chordVerdict))
      }

      return min(early, before(index) / 3)
    }

    self.beat = beat
    self.from = from
    self.starts = Array(starts.dropLast())
    clicks = (0..<Int(count.rounded(.up))).map { firstAt - lead + Double($0) * beat }
    endsAt = starts.last ?? firstAt
    opens = steps.indices.map { starts[$0] - earlier($0) }
    shows = steps.indices.map { starts[$0] - min(beat, before($0) / 2) }
  }

  /// A bar of clicks, or two short ones, and then what comes before a tune that starts mid-bar.
  private static func countBeats(_ part: PlayScore.Part, from: Int) -> Double {
    let bar = Double(part.beatsPerBar)
    let count = part.beatsPerBar < fewestClicks ? bar * 2 : bar
    guard from == 0, let pickup = part.pickup, pickup > 0 else { return count }
    return count + bar - pickup
  }

  /// The step whose moment has come, by one of the lists of times.
  func step(at now: Double, by times: KeyPath<PlayTimeline, [Double]>) -> Int {
    max(from, self[keyPath: times].lastIndex { $0 <= now } ?? -1)
  }

  /// The beat of the part it is, below the first step's while the count comes in.
  public func beat(at now: Double, beats: [Double]) -> Double {
    beats[from] + (now - starts[from]) / beat
  }
}
