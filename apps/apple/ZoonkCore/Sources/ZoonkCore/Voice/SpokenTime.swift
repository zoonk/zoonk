import Foundation

/// How long the learner has spoken, from their own microphone (main's `spoken-time.ts`). A stretch
/// of sound counts once words come back for it, so a noisy room adds nothing on its own.
public struct SpokenTime {
  public private(set) var total: TimeInterval = 0
  private var heard: TimeInterval = 0
  private var stretch: (from: Date, until: Date)?

  public init() {}

  /// `voiced`: this sample heard a voice; `speaking` also holds the hangover after one.
  public mutating func hear(voiced: Bool, speaking: Bool, at now: Date) {
    if voiced {
      stretch = (stretch?.from ?? now, now)
    } else if !speaking, let stretch {
      heard += stretch.until.timeIntervalSince(stretch.from)
      self.stretch = nil
    }
  }

  public mutating func wordsCameBack() {
    total += heard
    heard = 0

    if let stretch {
      total += stretch.until.timeIntervalSince(stretch.from)
      self.stretch = (stretch.until, stretch.until)
    }
  }
}
