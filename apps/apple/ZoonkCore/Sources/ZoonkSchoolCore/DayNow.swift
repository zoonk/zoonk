import Foundation

/// One of a day's classes, as far as the clock cares.
public struct ClassTimes: Hashable, Sendable {
  public let start: Date?
  public let end: Date?
  /// One roll for the whole day is asked for once, however many of its classes went by.
  public let rollKey: String
  /// Its roll is this person's to take, and nobody did.
  public let isUntaken: Bool

  public init(start: Date?, end: Date?, rollKey: String, isUntaken: Bool) {
    self.start = start
    self.end = end
    self.rollKey = rollKey
    self.isUntaken = isUntaken
  }

  public func overlaps(_ other: ClassTimes) -> Bool {
    guard let start, let end, let otherStart = other.start, let otherEnd = other.end else {
      return false
    }

    return start < otherEnd && otherStart < end
  }
}

extension ClassTimes {
  /// The next class shows this long before it starts, since the room fills up first.
  private static let early: TimeInterval = 10 * 60

  /// Its room is filling up, or it has no time to wait for.
  public func hasBegun(at now: Date) -> Bool {
    start.map { $0.addingTimeInterval(-Self.early) <= now } ?? true
  }
}

/// A class's one next step on a phone.
public enum DayStep: Hashable, Sendable {
  case attendance, howItWent
}

extension ClassTimes {
  /// How it went is asked while the class packs up.
  private static let wrapUp: TimeInterval = 10 * 60

  /// `isPlanned` is a subject's class nobody has written in its diary yet.
  public func step(at now: Date, isPlanned: Bool) -> DayStep? {
    if isUntaken { return .attendance }
    let isEnding = end.map { $0.addingTimeInterval(-Self.wrapUp) <= now } ?? false
    return isPlanned && isEnding ? .howItWent : nil
  }
}

/// Which class the clock is at, as the web's `pickNow` says it.
public struct DayNow<Meeting> {
  /// On now, or next when nothing is. Two at once when two schools gave the same hour.
  public let current: [Meeting]
  public let later: [Meeting]
  /// Over, and nobody said who was there.
  public let untaken: [Meeting]

  /// A class nobody gave a time comes after the ones that have one, and may be on all day.
  public init(_ meetings: [Meeting], at now: Date, times: (Meeting) -> ClassTimes) {
    let meetings = meetings.enumerated().map {
      (id: $0.offset, it: $0.element, at: times($0.element))
    }
    let untimed = meetings.filter { $0.at.start == nil }
    let timed = meetings.filter { $0.at.start != nil }
    let over = timed.filter { $0.at.end.map { $0 <= now } ?? false }
    let ahead = timed.filter { !($0.at.end.map { $0 <= now } ?? false) }
    // While one class ends, the next one's ten minutes have begun: the one still on comes first.
    let started = ahead.filter { $0.at.start! <= now }
    let on = ahead.filter { $0.at.hasBegun(at: now) }
    let first =
      started.first ?? on.first ?? ahead.first ?? untimed.first(where: { $0.at.isUntaken })
      ?? untimed.first
    let current = first.map { first in
      [first] + ahead.filter { $0.id != first.id && $0.at.overlaps(first.at) }
    }
    let shown = Set((current ?? []).map(\.at.rollKey))
    var asked: Set<String> = []

    let currentIDs = Set((current ?? []).map(\.id))
    self.current = (current ?? []).map(\.it)
    later = (ahead + untimed).filter { !currentIDs.contains($0.id) }.map(\.it)
    untaken = over.filter {
      $0.at.isUntaken && !shown.contains($0.at.rollKey) && asked.insert($0.at.rollKey).inserted
    }
    .map(\.it)
  }
}
