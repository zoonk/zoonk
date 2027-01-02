import Foundation

/// Whether the day turned at one of these schools since `readAt`, so what was read then says nothing
/// of today. Both moments are the phone's, so one whose clock is wrong still shows what it just read.
public func dayTurned(since readAt: Date, now: Date, in zones: [String]) -> Bool {
  zones.contains { zone in
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: zone) ?? .gmt
    return !calendar.isDate(readAt, inSameDayAs: now)
  }
}
