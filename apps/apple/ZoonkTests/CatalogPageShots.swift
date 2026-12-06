import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of the catalog's course, chapter and lesson pages, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/CatalogPageShots`.
/// With `TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1`, each light picture is measured too, for
/// `pr:media adopt`.
@MainActor
final class CatalogPageShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let chapter = ChapterReference((course: Self.course, chapter: ShotsCatalog.chapter))
    let lessons = ShotsCatalog.lessons
    let lesson = LessonReference(
      chapter: chapter, chapterNumber: 1, id: lessons[0].id, lessonCount: lessons.count,
      minutes: 6, number: 1, title: lessons[0].displayTitle())
    let question = LessonReference(
      chapter: chapter, chapterNumber: 1, id: lessons[1].id, lessonCount: lessons.count,
      minutes: 5, number: 2, title: lessons[1].displayTitle())

    for (name, scheme, size) in [
      ("light", ColorScheme.light, DynamicTypeSize.large),
      ("dark", .dark, .large),
      ("ax3", .light, .accessibility3),
    ] {
      try await write(
        CourseView(course: CourseReference(Self.course)), shot: "catalog-course", variant: name,
        scheme: scheme, size: size, in: folder)
      try await write(
        ChapterView(chapter: chapter), shot: "catalog-chapter", variant: name, scheme: scheme,
        size: size, in: folder)
      try await write(
        CatalogLessonView(lesson: lesson), shot: "catalog-lesson", variant: name, scheme: scheme,
        size: size, in: folder)
      try await write(
        CatalogLessonView(lesson: question), shot: "catalog-lesson-question", variant: name,
        scheme: scheme, size: size, in: folder)
    }
  }

  private func write(
    _ screen: some View, shot: String, variant: String, scheme: ColorScheme, size: DynamicTypeSize,
    in folder: URL
  ) async throws {
    let dependencies = AppDependencies.hosted()
    let catalog = CourseCatalogStore(
      api: ShotsCatalog(course: Self.course), language: "en", cache: dependencies.cache)
    let window = try show(
      NavigationStack { screen }
        .environment(catalog)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .environment(AppRouter())
        .appDependencies(dependencies)
        .zoonkStyles()
        .dynamicTypeSize(size)
        .preferredColorScheme(scheme))
    window.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
    try await waitForLayout(in: window)
    try await Task.sleep(for: .milliseconds(1200))

    let format = UIGraphicsImageRendererFormat()
    format.scale = 3
    let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    try XCTUnwrap(image.pngData()).write(to: folder.appending(path: "\(shot).\(variant).png"))

    if variant == "light" {
      try writeMeasuredRender(shot, in: folder)
      try await measureRest(of: shot, in: window, folder: folder)
    }

    window.isHidden = true
  }

  /// The rest of the page a screen at a time, measured as `<shot>-2`, `<shot>-3`…, so the rows
  /// under the first screen are measured too.
  private func measureRest(of shot: String, in window: UIWindow, folder: URL) async throws {
    guard LayoutCapture.isOn, let list = Self.list(in: window) else { return }
    var page = 1

    while list.contentOffset.y + list.bounds.height
      < list.contentSize.height + list.adjustedContentInset.bottom - 1
    {
      page += 1
      let bottom =
        list.contentSize.height + list.adjustedContentInset.bottom - list.bounds.height
      list.setContentOffset(
        CGPoint(x: 0, y: min(list.contentOffset.y + list.bounds.height * 0.8, bottom)),
        animated: false)
      try await waitForLayout(in: window)
      try await Task.sleep(for: .milliseconds(600))
      try writeMeasuredRender("\(shot)-\(page)", in: folder)
    }
  }

  private static func list(in view: UIView) -> UIScrollView? {
    if let list = view as? UICollectionView, list.contentSize.height > list.bounds.height {
      return list
    }
    return view.subviews.lazy.compactMap { list(in: $0) }.first
  }

  /// The catalog fixture's course, whose 15-minute first day holds four of its chapter's lessons,
  /// more than the page shows, so it folds.
  private static let course: Course = {
    let fixture = Course.testFixture
    let chapter = ShotsCatalog.chapter.id
    let lessons = zip(ShotsCatalog.lessons, [5.5, 4, 3, 2.5]).map { lesson, minutes in
      CoursePlanEstimate.FirstDayLesson(
        chapterID: chapter, dayMinutes: minutes, id: lesson.id, title: lesson.displayTitle())
    }

    return Course(
      categories: fixture.categories, description: fixture.description, editions: [],
      examplePlan: CoursePlanExample(
        exam: nil,
        pace: CoursePlanExample.Pace(
          estimate: CoursePlanEstimate(
            reach: .toEnd(weeks: 14, firstDay: lessons),
            chapters: [CoursePlanEstimate.ChapterPlace(area: nil, chapterID: chapter)]),
          minutes: 15)),
      generationStatus: .completed, id: fixture.id, imageURL: nil, isExam: false,
      landingPage: fixture.landingPage, language: "en", languageFlag: nil,
      levels: fixture.levels, organization: fixture.organization,
      quickTestMinutes: fixture.quickTestMinutes, slug: fixture.slug, targetLanguage: nil,
      title: fixture.title)
  }()
}

private struct ShotsCatalog: CourseCatalogAPIClient {
  let course: Course

  func countCourses(language: String) async throws -> CourseCategoryCounts {
    throw APIError.unavailable
  }

  func listCourses(query: CourseCatalogQuery) async throws -> CourseCatalogPage {
    throw APIError.unavailable
  }

  func getCourse(id: String) async throws -> Course { course }

  func getChapter(_ key: CatalogChapterKey) async throws -> CourseChapter { Self.chapter }

  func listCourseChapters(courseID: String) async throws -> [CourseChapter] { [Self.chapter] }

  func listChapterLessons(_ key: CatalogChapterKey) async throws -> [CourseLesson] {
    Self.lessons
  }

  /// The fixture's chapter with five lessons, the first the fixture's own.
  static let lessons = ["The Sun", "The Moon", "Mercury", "Venus", "Mars"].enumerated().map {
    index, title in
    CourseLesson(
      chapterID: CourseChapter.testFixture.id, courseID: Course.testFixture.id,
      description: nil, estimatedMinutes: 6 - index / 2, generationStatus: .completed,
      id: index == 0 ? CourseLesson.testFixture.id : "00000000-0000-7000-8000-00000000010\(index)",
      language: "en", position: index, slug: title.lowercased(), title: title)
  }

  static let chapter = CourseChapter(
    courseID: Course.testFixture.id, description: CourseChapter.testFixture.description,
    generationStatus: .completed, id: CourseChapter.testFixture.id, language: "en",
    lessonCount: lessons.count,
    lessons: lessons.map {
      CourseOutlineLesson(
        estimatedMinutes: $0.estimatedMinutes, id: $0.id, title: $0.displayTitle())
    },
    level: .beginner, objectives: CourseChapter.testFixture.objectives, position: 0,
    slug: CourseChapter.testFixture.slug, title: CourseChapter.testFixture.title)

  static var questionLessonID: String { lessons[1].id }

  /// The Sun's lesson opens on a text, and the Moon's on a question to guess.
  func getLesson(_ key: CatalogLessonKey) async throws -> CatalogLesson {
    let json =
      key.lessonID == Self.questionLessonID
      ? """
      {"description": "Why it changes shape.", "estimatedMinutes": 6,
       "firstScreen": {"kind": "choice", "guess": true,
         "context": "Every night the Moon looks a little different.",
         "question": "Why does the Moon change shape?",
         "options": [{"id": "a", "text": "Earth's shadow covers it"},
           {"id": "b", "text": "We see more or less of its lit half"}]},
       "id": "\(Self.questionLessonID)", "title": "The Moon"}
      """
      : """
      {"description": "A first look at our star.", "estimatedMinutes": 6,
       "firstScreen": {"kind": "text", "text": "The Sun holds the planets in their paths."},
       "id": "\(CourseLesson.testFixture.id)", "title": "The Sun"}
      """
    return try JSONDecoder().decode(CatalogLesson.self, from: Data(json.utf8))
  }

  func searchCatalog(query: CatalogSearchQuery) async throws -> CatalogSearchResults {
    throw APIError.unavailable
  }
}
