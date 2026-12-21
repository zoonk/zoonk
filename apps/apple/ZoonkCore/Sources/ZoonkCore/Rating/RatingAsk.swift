import Foundation

/// When the app asks the store for a rating, as this device remembers it: after a lesson finished
/// on a second day of lessons, then again only for a new version and `quietDays` after the last
/// ask. The store decides whether its sheet shows, so this only says when to ask.
public struct RatingAsk: Codable, Equatable, Sendable {
  public static let quietDays = 120

  /// The learner's calendar day of the first lesson finished on this device.
  public var firstLessonDay: String?
  public var askedAt: Date?
  public var askedVersion: String?

  public init(firstLessonDay: String? = nil, askedAt: Date? = nil, askedVersion: String? = nil) {
    self.firstLessonDay = firstLessonDay
    self.askedAt = askedAt
    self.askedVersion = askedVersion
  }

  /// Records a lesson finished on `day` (as `LessonTodayChoices.day` writes it), and says whether
  /// to ask once it closes.
  public mutating func lessonFinished(on day: String, at now: Date, version: String) -> Bool {
    guard let firstLessonDay else {
      firstLessonDay = day
      return false
    }

    guard firstLessonDay != day else { return false }
    guard let askedAt else { return true }

    return askedVersion != version
      && now.timeIntervalSince(askedAt) >= TimeInterval(Self.quietDays) * 86_400
  }

  public mutating func asked(at now: Date, version: String) {
    askedAt = now
    askedVersion = version
  }
}
