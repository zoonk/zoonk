import Foundation

/// The days a child won't be at school, as their family says them. It never ends before it starts,
/// nor goes past what a school takes at once.
public struct AwayDays: Hashable, Sendable {
  private static let most = 13
  private static let day: TimeInterval = 24 * 60 * 60

  /// Midnight in GMT, as every calendar day here.
  public let today: Date
  public private(set) var starts: Date
  public private(set) var ends: Date

  /// Starts on `firstDay`, the next one with class.
  public init(today: Date, firstDay: Date) {
    self.today = today
    starts = firstDay
    ends = firstDay
  }

  public var startsWithin: ClosedRange<Date> { today...today.addingTimeInterval(365 * Self.day) }
  public var endsWithin: ClosedRange<Date> {
    starts...starts.addingTimeInterval(Double(Self.most) * Self.day)
  }

  public mutating func start(on day: Date) {
    starts = min(max(day, startsWithin.lowerBound), startsWithin.upperBound)
    end(on: ends)
  }

  public mutating func end(on day: Date) {
    ends = min(max(day, endsWithin.lowerBound), endsWithin.upperBound)
  }
}
