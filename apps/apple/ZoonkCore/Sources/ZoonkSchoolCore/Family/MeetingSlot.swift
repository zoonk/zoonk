import Foundation

/// A time a teacher offered, on the school's own clock.
public struct MeetingSlot: Hashable, Identifiable, Sendable {
  public let id: String
  public let startsAt: Date

  public init(id: String, startsAt: Date) {
    self.id = id
    self.startsAt = startsAt
  }

  /// The times by the school's day, each day's first one saying which it is.
  public static func byDay(_ slots: [MeetingSlot], timeZone: String) -> [[MeetingSlot]] {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: timeZone) ?? .gmt

    return slots.sorted { $0.startsAt < $1.startsAt }.reduce(into: []) { days, slot in
      if let last = days.last?.first,
        calendar.isDate(last.startsAt, inSameDayAs: slot.startsAt)
      {
        days[days.count - 1].append(slot)
      } else {
        days.append([slot])
      }
    }
  }
}
