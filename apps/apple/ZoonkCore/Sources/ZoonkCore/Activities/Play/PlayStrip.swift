import Foundation

/// What a step of the strip shows: how it went, that it's next, or that it's still to come.
public enum PlayStepState: Hashable, Sendable {
  case played(PlayWork.Mark)
  case now, ahead
  /// The count comes in over what was played before Play along took over.
  case hidden
}

/// The part under way at one moment. Views draw from it instead of the session, which can be on
/// the next part, with fewer steps, before all of them have caught up.
public struct PlayMoment: Equatable, Sendable {
  public let isAlong: Bool
  public let isSounding: Bool
  public let part: PlayScore.Part
  public let partIndex: Int
  public let stage: PlaySession.Stage
  /// One per step. The one marked now is always the one shown large.
  public let states: [PlayStepState]
  public let step: Int
  /// The part's steps in the order they're played.
  public let steps: [PlayStep]
  public let timeline: PlayTimeline?
  public let transpose: Int

  /// The step shown large; nil for a part of nothing but rests.
  public var shown: PlayStep? { steps.shown(at: step).map { steps[$0] } }
}

extension PlaySession {
  public var moment: PlayMoment {
    let steps = part.sequence
    let shown = steps.shown(at: step)
    let states = steps.indices.map { index -> PlayStepState in
      if let timeline, index < timeline.from { return .hidden }
      if marks.indices.contains(index) { return .played(marks[index]) }
      return index == shown ? .now : .ahead
    }

    return PlayMoment(
      isAlong: isAlong, isSounding: isSounding, part: part, partIndex: work.part, stage: stage,
      states: states, step: step, steps: steps, timeline: timeline,
      transpose: work.transpose ?? 0)
  }
}

/// Where a strip's steps sit, in points.
public struct PlayStripLayout: Hashable, Sendable {
  /// How far from the start of the strip the learner plays: room for what just passed, more for
  /// what comes.
  private static let lineShare = 0.28
  /// Waiting, the strip moves only once its step nears the middle, so a staff keeps its clef at
  /// first.
  private static let waitingShare = 0.42
  private static let lead = 64.0

  /// The beat each step starts on, and the last one's end.
  public let beats: [Double]
  /// Where each of those beats sits.
  public let xs: [Double]

  public init(beats: [Double], xs: [Double]) {
    self.beats = beats
    self.xs = xs
  }

  public var width: Double { xs.last ?? 0 }

  /// Where the line that marks now stands.
  public static func line(in width: Double) -> Double {
    (width * lineShare).rounded()
  }

  /// Before `from` the count comes in at one pace, whatever the steps' widths.
  public func place(of beat: Double, from: Int) -> Double {
    guard beats.count > 1, xs.count == beats.count else { return 0 }
    if beat < beats[from] { return xs[from] + (beat - beats[from]) * Self.lead }

    let step = min(beats.lastIndex { $0 <= beat } ?? 0, beats.count - 2)
    let share = (beat - beats[step]) / (beats[step + 1] - beats[step])
    return xs[step] + share * (xs[step + 1] - xs[step])
  }

  /// Where the strip sits while a step waits.
  public func resting(step: Int, in width: Double) -> Double {
    guard self.width > width else { return (width - self.width) / 2 }
    let x = xs.indices.contains(step) ? xs[step] : self.width
    return min(0, max(width - self.width, width * Self.waitingShare - x))
  }
}
