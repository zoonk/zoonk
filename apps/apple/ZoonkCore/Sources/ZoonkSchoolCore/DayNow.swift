import Foundation

/// One of a day's classes, as far as the clock cares.
public struct ClassTimes: Hashable, Sendable {
  public let start: Date?
  public let end: Date?
  /// One roll for the whole day is asked for once, however many of its classes went by.
  public let rollKey: String
  /// Its roll is this person's to take, and nobody did.
  public let isUntaken: Bool
  /// How it went is in the diary.
  public let isTold: Bool
  /// It has something planned, so how it went is asked once it's over too.
  public let isPlanned: Bool
  /// It's one subject's. One that stands for all of a class's subjects has no diary to ask about.
  public let isOneSubjects: Bool

  public init(
    start: Date?, end: Date?, rollKey: String, isUntaken: Bool, isTold: Bool = false,
    isPlanned: Bool = false, isOneSubjects: Bool = true
  ) {
    self.start = start
    self.end = end
    self.rollKey = rollKey
    self.isUntaken = isUntaken
    self.isTold = isTold
    self.isPlanned = isPlanned
    self.isOneSubjects = isOneSubjects
  }

  public func overlaps(_ other: ClassTimes) -> Bool {
    guard let start, let end, let otherStart = other.start, let otherEnd = other.end else {
      return false
    }

    return start < otherEnd && otherStart < end
  }

  /// Nobody asks how a class with nothing planned went once it's over.
  fileprivate var isUnsaid: Bool { isOneSubjects && !isTold && isPlanned && !isUntaken }

  /// Its attendance and how it went are both in the diary, so nothing of it is left to do.
  fileprivate var isSaid: Bool { isTold && !isUntaken }
}

/// A class's one next step. `ready` is one still to come, whose plan is all there is to open.
public enum DayStep: Hashable, Sendable {
  case attendance, finish, ready, start
}

extension ClassTimes {
  /// The next class shows this long before it starts, since the room fills up first.
  private static let early: TimeInterval = 10 * 60
  /// Whether they finished is asked while the class packs up.
  private static let wrapUp: TimeInterval = 10 * 60

  /// Its room is filling up, or it has no time to wait for.
  public func hasBegun(at now: Date) -> Bool {
    start.map { $0.addingTimeInterval(-Self.early) <= now } ?? true
  }

  public func isOver(at now: Date) -> Bool { end.map { $0 <= now } ?? false }

  public func step(at now: Date) -> DayStep {
    if !hasBegun(at: now) { return .ready }
    if isUntaken { return .attendance }
    let isEnding = end.map { $0.addingTimeInterval(-Self.wrapUp) <= now } ?? false
    return isOneSubjects && !isTold && isEnding ? .finish : .start
  }
}

/// Which class the clock is at, as the web's `pickNow` says it.
public struct DayNow<Meeting> {
  /// On now, or next when nothing is. Two at once when two schools gave the same hour.
  public let current: [Meeting]
  public let later: [Meeting]
  /// Over with their attendance taken, and nobody said whether they finished.
  public let unsaid: [Meeting]
  /// Over, and nobody said who was there.
  public let untaken: [Meeting]

  /// A class nobody gave a time comes after the ones that have one, and may be on all day.
  public init(_ meetings: [Meeting], at now: Date, times: (Meeting) -> ClassTimes) {
    let meetings = meetings.enumerated().map {
      (id: $0.offset, it: $0.element, at: times($0.element))
    }
    let untimed = meetings.filter { $0.at.start == nil }
    let timed = meetings.filter { $0.at.start != nil }
    let over = timed.filter { $0.at.isOver(at: now) || $0.at.isSaid }
    let ahead = timed.filter { !($0.at.isOver(at: now) || $0.at.isSaid) }
    let on = ahead.filter { $0.at.hasBegun(at: now) }
    // Once the next class's ten minutes begin it's the one to get ready for, unless the one still on
    // owes its attendance.
    let started = on.filter { $0.at.start! <= now }
    let coming = on.filter { $0.at.start! > now }
    let left = untimed.filter { !$0.at.isSaid }
    let first =
      started.first { $0.at.isUntaken || coming.isEmpty } ?? coming.first ?? ahead.first
      ?? left.first { $0.at.isUntaken } ?? left.first
    let current = first.map { first in
      [first] + ahead.filter { $0.id != first.id && $0.at.overlaps(first.at) }
    }
    let shown = Set((current ?? []).map(\.at.rollKey))
    var asked: Set<String> = []

    let currentIDs = Set((current ?? []).map(\.id))
    self.current = (current ?? []).map(\.it)
    later = (ahead + untimed).filter { !currentIDs.contains($0.id) }.map(\.it)
    unsaid = (over + started).filter { !currentIDs.contains($0.id) && $0.at.isUnsaid }.map(\.it)
    untaken = over.filter {
      $0.at.isUntaken && !shown.contains($0.at.rollKey) && asked.insert($0.at.rollKey).inserted
    }
    .map(\.it)
  }
}

/// What a class's circle says on the road of a day.
public enum RoadState: Hashable, Sendable {
  case done, now, plain, untaken

  /// `isCurrent` is whether the page is about it.
  public init(of times: ClassTimes, isTaken: Bool, isCurrent: Bool, at now: Date) {
    // With no hour the day says nothing of a class but that its attendance was taken.
    guard let start = times.start else {
      self = isTaken ? .done : .plain
      return
    }

    if isCurrent, times.hasBegun(at: now), !times.isOver(at: now) {
      self = .now
      // The one before the class that's on may still be packing up.
    } else if times.isOver(at: now) || (!isCurrent && start <= now) {
      self = times.isUntaken ? .untaken : .done
    } else {
      self = .plain
    }
  }
}
