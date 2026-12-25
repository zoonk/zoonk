import SwiftUI

enum CourseDestination: Hashable {
  case course(CourseReference)
  case chapter(ChapterReference)
  case lesson(LessonReference)

  var title: String {
    switch self {
    case .course(let course): course.title
    case .chapter(let chapter): chapter.title
    case .lesson(let lesson): lesson.title
    }
  }
}

struct CourseReference: Hashable {
  let id: String
  let title: String
}

/// A shared chapter belongs to several courses and has a position in each, so the course comes from
/// where the learner came from.
struct ChapterReference: Hashable {
  let courseID: String
  let courseTitle: String
  let description: String
  let id: String
  let position: Int?
  let title: String

  var key: CatalogChapterKey {
    CatalogChapterKey(chapterID: id, courseID: courseID)
  }

  init(_ source: (course: Course, chapter: CourseChapter)) {
    courseID = source.course.id
    courseTitle = source.course.title
    description = source.chapter.description
    id = source.chapter.id
    position = source.chapter.position
    title = source.chapter.title
  }

  init(_ result: CatalogChapterSearchResult) {
    courseID = result.courseID
    courseTitle = result.courseTitle
    description = result.description
    id = result.id
    position = nil
    title = result.title
  }
}

/// A lesson as the chapter it was opened from places it.
struct LessonReference: Hashable {
  let chapter: ChapterReference
  let chapterNumber: Int?
  let id: String
  let title: String

  var key: CatalogLessonKey {
    CatalogLessonKey(courseID: chapter.courseID, lessonID: id)
  }
}

extension View {
  func catalogDestinations() -> some View {
    navigationDestination(for: CourseDestination.self) { destination in
      Group {
        switch destination {
        case .course(let course):
          CourseView(course: course)
        case .chapter(let chapter):
          ChapterView(chapter: chapter)
        case .lesson(let lesson):
          CatalogLessonView(lesson: lesson)
        }
      }
      .barTitleAfterHero(destination.title)
      .offersLogIn()
    }
  }
}
