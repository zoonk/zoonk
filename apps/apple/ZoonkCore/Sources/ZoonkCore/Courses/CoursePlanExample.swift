import Foundation

public struct CoursePlanExample: Codable, Equatable, Sendable {
  /// Days are counted in the exam's own time zone.
  public struct Exam: Codable, Equatable, Sendable {
    public let days: [String]
    public let daysLeft: Int
    public let estimated: Bool

    public init(days: [String], daysLeft: Int, estimated: Bool) {
      self.days = days
      self.daysLeft = daysLeft
      self.estimated = estimated
    }
  }

  public struct Pace: Codable, Equatable, Sendable {
    public let estimate: CoursePlanEstimate
    public let minutes: Int

    public init(estimate: CoursePlanEstimate, minutes: Int) {
      self.estimate = estimate
      self.minutes = minutes
    }
  }

  public let exam: Exam?
  public let pace: Pace?

  public init(exam: Exam?, pace: Pace?) {
    self.exam = exam
    self.pace = pace
  }

  /// Nil for a course read to its end, or while any of its chapters has no area: its levels place
  /// them then.
  public var chapterAreas: [String: String]? {
    guard let estimate = pace?.estimate, case .byDate = estimate.reach, !estimate.chapters.isEmpty
    else {
      return nil
    }

    var areas: [String: String] = [:]

    for chapter in estimate.chapters {
      guard let area = chapter.area else {
        return nil
      }

      areas[chapter.chapterID] = area
    }

    return areas
  }
}

public struct CoursePlanEstimate: Codable, Equatable, Sendable {
  public enum Reach: Codable, Equatable, Sendable {
    case toEnd(weeks: Int, firstDay: [FirstDayLesson])
    /// The exam's subjects, in the course's order.
    case byDate(areas: [String])
  }

  public struct FirstDayLesson: Codable, Equatable, Identifiable, Sendable {
    public let chapterID: String?
    public let dayMinutes: Double
    public let id: String
    public let title: String

    public init(chapterID: String?, dayMinutes: Double, id: String, title: String) {
      self.chapterID = chapterID
      self.dayMinutes = dayMinutes
      self.id = id
      self.title = title
    }
  }

  public struct ChapterPlace: Codable, Equatable, Sendable {
    public let area: String?
    public let chapterID: String

    public init(area: String?, chapterID: String) {
      self.area = area
      self.chapterID = chapterID
    }
  }

  public let reach: Reach
  public let chapters: [ChapterPlace]

  public init(reach: Reach, chapters: [ChapterPlace]) {
    self.reach = reach
    self.chapters = chapters
  }
}
