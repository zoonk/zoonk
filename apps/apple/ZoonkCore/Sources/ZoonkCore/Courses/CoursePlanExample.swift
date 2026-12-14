import Foundation

public struct CoursePlanExample: Codable, Equatable, Sendable {
  /// The exam subject a chapter belongs to.
  public struct ChapterArea: Codable, Equatable, Sendable {
    public let area: String
    public let chapterID: String

    public init(area: String, chapterID: String) {
      self.area = area
      self.chapterID = chapterID
    }
  }

  /// In the course's order; nil unless every chapter of an exam course has a subject.
  public let chapterAreas: [ChapterArea]?

  public init(chapterAreas: [ChapterArea]?) {
    self.chapterAreas = chapterAreas
  }

  /// Each chapter's subject, by chapter id.
  public var areaByChapter: [String: String]? {
    chapterAreas.map { areas in
      Dictionary(areas.map { ($0.chapterID, $0.area) }, uniquingKeysWith: { first, _ in first })
    }
  }

  /// The subjects, each once, in the order the course first reaches them.
  public var areaNames: [String] {
    (chapterAreas ?? []).reduce(into: [String]()) { names, place in
      if !names.contains(place.area) {
        names.append(place.area)
      }
    }
  }
}
