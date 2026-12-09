import Foundation

struct CoursePlanExample: Codable, Equatable, Sendable {
  /// Days are counted in the exam's own time zone.
  struct Exam: Codable, Equatable, Sendable {
    let days: [String]
    let daysLeft: Int
    let estimated: Bool
  }

  /// The exam subject a chapter belongs to.
  struct ChapterArea: Codable, Equatable, Sendable {
    let area: String
    let chapterID: String
  }

  /// In the course's order; nil unless every chapter of an exam course has a subject.
  let chapterAreas: [ChapterArea]?
  let exam: Exam?

  /// Each chapter's subject, by chapter id.
  var areaByChapter: [String: String]? {
    chapterAreas.map { areas in
      Dictionary(areas.map { ($0.chapterID, $0.area) }, uniquingKeysWith: { first, _ in first })
    }
  }

  /// The subjects, each once, in the order the course first reaches them.
  var areaNames: [String] {
    (chapterAreas ?? []).reduce(into: [String]()) { names, place in
      if !names.contains(place.area) {
        names.append(place.area)
      }
    }
  }
}
