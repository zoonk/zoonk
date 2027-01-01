import Foundation
import ZoonkCore

private let maxPlanSubjects = 4
private let maxPlanChapters = 6
private let minDescriptionQueryLength = 5

/// Main's `toPaletteSearchResults`: what a query found in the learner's plan and in the catalog. A
/// course or chapter in both is listed once, as the learner's.
struct SearchFound {
  struct PlanChapter {
    let id: String
    let title: String
    /// Nil when its subject's own row already says it for every chapter found.
    let subject: String?
  }

  struct CatalogMatch: Identifiable {
    let id: String
    let title: String
    /// Nil for a course, and when one row already says the course of every chapter found.
    var course: String?
    let systemImage: String
    let destination: CourseDestination
  }

  let subjects: [SyllabusSubject]
  let chapters: [PlanChapter]
  let catalog: [CatalogMatch]

  init(text: String, syllabus: GoalSyllabus?, catalog results: CatalogSearchResults?) {
    let planSubjects = syllabus?.subjects ?? []
    subjects =
      syllabus?.hasSubjectPages == true
      ? Array(
        planSubjects
          .filter { "\($0.name) \($0.shortName)".localizedStandardContains(text) }
          .prefix(maxPlanSubjects)) : []

    let matched = planSubjects.flatMap { subject in
      subject.chapters.compactMap { chapter -> PlanChapter? in
        guard let id = chapter.chapterId, chapter.title.localizedStandardContains(text) else {
          return nil
        }
        return PlanChapter(id: id, title: chapter.title, subject: subject.shortName)
      }
    }
    let shown = matched.prefix(maxPlanChapters)
    let subjectNames = Set(subjects.flatMap { [folded($0.name), folded($0.shortName)] })
    let saysSubject = !isSaidOnce(shown.compactMap(\.subject), by: subjectNames)
    chapters = shown.map {
      PlanChapter(id: $0.id, title: $0.title, subject: saysSubject ? $0.subject : nil)
    }

    let inPlan = Set(matched.map(\.id))
    let courses = (results?.courses ?? []).filter { !subjectNames.contains(folded($0.title)) }
    let catalogChapters = (results?.chapters ?? []).filter {
      !inPlan.contains($0.id)
        && (text.count >= minDescriptionQueryLength || $0.title.localizedStandardContains(text))
    }
    let saysCourse = !isSaidOnce(
      catalogChapters.map(\.courseTitle),
      by: subjectNames.union(courses.map { folded($0.title) }))

    let matches =
      courses.map {
        CatalogMatch(
          id: "course-\($0.id)", title: $0.title, systemImage: "book.closed",
          destination: .course(CourseReference(id: $0.id, title: $0.title)))
      }
      + catalogChapters.map {
        CatalogMatch(
          id: "chapter-\($0.id)", title: $0.title, course: saysCourse ? $0.courseTitle : nil,
          systemImage: "rectangle.stack", destination: .chapter(ChapterReference($0)))
      }
    // The ones whose title says what was typed come first.
    catalog =
      matches.filter { $0.title.localizedStandardContains(text) }
      + matches.filter { !$0.title.localizedStandardContains(text) }
  }
}

/// A name every row shares is said once by its own row; rows from different courses or subjects keep
/// theirs, which tells them apart.
private func isSaidOnce(_ details: [String], by names: Set<String>) -> Bool {
  let shared = Set(details.map(folded))
  return shared.count == 1 && shared.isSubset(of: names)
}

private func folded(_ name: String) -> String {
  name.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
}
