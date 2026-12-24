import Foundation

/// The school's clock by this device's own running one, which nobody can set.
@MainActor
public final class ServerClock {
  private let running: () -> ContinuousClock.Instant
  private let start: ContinuousClock.Instant
  private let date: () -> Date
  /// What the school's clock said when ours started.
  private var began: Date?

  public init(
    running: @escaping () -> ContinuousClock.Instant = { ContinuousClock.now },
    date: @escaping () -> Date = { Date() }
  ) {
    self.running = running
    self.date = date
    start = running()
  }

  private var elapsed: TimeInterval { start.duration(to: running()) / .seconds(1) }

  /// An answer takes a moment to get here, so whatever puts the clock furthest ahead is the closest.
  public func hear(_ now: Date) {
    let heard = now.addingTimeInterval(-elapsed)
    began = max(began ?? heard, heard)
  }

  /// By the device's own date until the school was heard once.
  public var now: Date { began?.addingTimeInterval(elapsed) ?? date() }
}
