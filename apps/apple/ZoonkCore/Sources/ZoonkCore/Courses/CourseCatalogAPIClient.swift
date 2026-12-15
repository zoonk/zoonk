import Foundation

public protocol CourseCatalogAPIClient: Sendable {
  func countCourses(language: String) async throws -> CourseCategoryCounts
  func listCourses(query: CourseCatalogQuery) async throws -> CourseCatalogPage
  func getCourse(id: String) async throws -> Course
  func getChapter(_ key: CatalogChapterKey) async throws -> CourseChapter
  func listCourseChapters(courseID: String) async throws -> [CourseChapter]
  func listChapterLessons(_ key: CatalogChapterKey) async throws -> [CourseLesson]
  func lessonStarted(lessonID: String, token: String) async throws -> Bool
  func getLesson(_ key: CatalogLessonKey) async throws -> CatalogLesson
  func searchCatalog(query: CatalogSearchQuery) async throws -> CatalogSearchResults
}
