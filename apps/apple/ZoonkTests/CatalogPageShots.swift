import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of the catalog's course, chapter and lesson pages, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/CatalogPageShots`.
/// With `TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1`, each light picture is measured too, for
/// `pnpm verify:alignment`.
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
      number: 1, title: lessons[0].displayTitle())
    let question = LessonReference(
      chapter: chapter, chapterNumber: 1, id: lessons[1].id, lessonCount: lessons.count,
      number: 2, title: lessons[1].displayTitle())

    for (name, scheme, size) in [
      ("light", ColorScheme.light, DynamicTypeSize.large),
      ("dark", .dark, .large),
      ("ax3", .light, .accessibility3),
      ("wide", .light, .large),
    ] {
      try await write(
        CourseView(course: CourseReference(Self.course)), shot: "catalog-course", variant: name,
        scheme: scheme, size: size, in: folder, signedIn: false)
      try await write(
        CourseView(course: CourseReference(Self.course)), shot: "catalog-course-started",
        variant: name, scheme: scheme, size: size, in: folder,
        api: ShotsCatalog(course: Self.course, started: true))
      try await write(
        ChapterView(chapter: chapter), shot: "catalog-chapter", variant: name, scheme: scheme,
        size: size, in: folder)
      if name == "wide" { continue }

      try await write(
        CatalogLessonView(lesson: lesson), shot: "catalog-lesson", variant: name, scheme: scheme,
        size: size, in: folder)
      try await write(
        CatalogLessonView(lesson: question), shot: "catalog-lesson-question", variant: name,
        scheme: scheme, size: size, in: folder)
      // A visitor sees the first level open, its chapters past six folded.
      try await write(
        CourseView(course: CourseReference(Self.course)), shot: "catalog-course-outline",
        variant: name, scheme: scheme, size: size, in: folder, signedIn: false,
        api: ShotsCatalog(course: Self.course, chapters: ShotsCatalog.outline))
      // A learner whose plan is at the third chapter sees the plan's mark in its number's place.
      try await write(
        ZoonkList {
          CourseOutlineSections(
            detail: CourseDetail(course: Self.course, chapters: ShotsCatalog.outline),
            example: nil, lead: nil,
            learner: .follows(chapterID: ShotsCatalog.outline[2].id, level: .beginner),
            disclosures: .constant(CourseOutlineDisclosures()))
        }, shot: "catalog-course-outline-here", variant: name, scheme: scheme, size: size,
        in: folder)
      try await write(
        AllCoursesView(category: .constant(.health)), shot: "catalog-category", variant: name,
        scheme: scheme, size: size, in: folder, signedIn: false)
    }
  }

  private func write(
    _ screen: some View, shot: String, variant: String, scheme: ColorScheme, size: DynamicTypeSize,
    in folder: URL, signedIn: Bool = true, api: ShotsCatalog? = nil
  ) async throws {
    let dependencies =
      signedIn
      ? AppDependencies.hosted()
      : AppDependencies(
        clients: APIClientFactory(
          baseURL: URL(string: "https://api.zoonk.test")!, transport: OfflineTransport()),
        session: .preview(), imageLoader: .live(), subscriptionStore: .live())
    let catalog = CourseCatalogStore(
      api: api ?? ShotsCatalog(course: Self.course), language: "en", cache: dependencies.cache)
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
    if variant == "wide" {
      window.rootViewController?.traitOverrides.horizontalSizeClass = .regular
      window.frame = CGRect(x: 0, y: 0, width: 1194, height: 834)
    }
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

  /// The catalog fixture's course.
  private static let course: Course = {
    let fixture = Course.testFixture

    return Course(
      categories: fixture.categories, description: fixture.description, editions: [],
      estimatedMinutes: ShotsCatalog.lessons.reduce(0) { $0 + $1.estimatedMinutes },
      lessonCount: ShotsCatalog.lessons.count,
      examplePlan: CoursePlanExample(chapterAreas: nil),
      generationStatus: .completed, id: fixture.id, imageURL: nil,
      landingPage: fixture.landingPage, language: "en", languageFlag: nil,
      levels: fixture.levels, organization: fixture.organization,
      quickTestMinutes: fixture.quickTestMinutes, slug: fixture.slug, targetLanguage: nil,
      title: fixture.title)
  }()
}

private struct ShotsCatalog: CourseCatalogAPIClient {
  let course: Course
  var chapters = [Self.chapter]
  var started = false

  func countCourses(language: String) async throws -> CourseCategoryCounts {
    CourseCategoryCounts(counts: [.health: 5, .science: 12, .languages: 8], total: 25)
  }

  func listCourses(query: CourseCatalogQuery) async throws -> CourseCatalogPage {
    CourseCatalogPage(courses: Self.healthCourses, hasMore: false, nextCursor: nil)
  }

  func getCourse(id: String) async throws -> Course {
    var result = course
    if chapters.count == 1 { result.tryLesson = try await preview() }
    result.lessonCount = chapters.flatMap(\.lessons).count
    result.estimatedMinutes += (result.lessonCount - course.lessonCount) * 4
    return result
  }

  func getChapter(_ key: CatalogChapterKey) async throws -> CourseChapter {
    var chapter = Self.chapter
    chapter.tryLesson = try await preview()
    return chapter
  }

  private func preview() async throws -> CatalogTryLesson? {
    let lesson = try await getLesson(.init(courseID: course.id, lessonID: Self.questionLessonID))
    guard case .choice(let screen) = lesson.firstScreen else { return nil }
    return CatalogTryLesson(
      chapterTitle: Self.chapter.title, lessonId: lesson.id, number: 2, screen: screen)
  }

  func listCourseChapters(courseID: String) async throws -> [CourseChapter] { chapters }

  /// Nine chapters, so the first level's list folds after six.
  static let outline: [CourseChapter] =
    [chapter]
    + [
      ("Rocky Planets", ["Mercury and Venus", "Earth and Mars"]),
      ("Gas Giants", ["Jupiter", "Saturn's Rings", "Uranus and Neptune"]),
      ("Moons", ["Our Moon's Phases", "Moons of Jupiter"]),
      ("Comets and Asteroids", ["Comet Tails", "The Asteroid Belt"]),
      ("Reading a Star Map", ["Coordinates", "Finding North"]),
      ("Constellations", ["Orion", "The Big Dipper", "The Zodiac"]),
      ("Telescopes", ["Lenses and Mirrors", "Choosing One"]),
      ("How Stars Live", ["Star Birth", "Red Giants", "Supernovas"]),
    ].enumerated().map { index, item in
      let position = index + 1
      let id = String(format: "00000000-0000-7000-8000-0000000002%02d", position)
      return CourseChapter(
        courseID: Course.testFixture.id, description: item.0, generationStatus: .completed,
        id: id, language: "en", lessonCount: item.1.count,
        lessons: item.1.enumerated().map { lesson, title in
          CourseOutlineLesson(id: "\(id)-\(lesson)", title: title)
        },
        level: .beginner, objectives: [], position: position, slug: item.0.lowercased(),
        title: item.0)
    }

  static let healthCourses = [
    ("First Aid", "Know what to do in the first minutes of an emergency.", 18, 95),
    ("Nutrition", "Read a food label and plan meals that keep you full.", 24, 130),
    ("Sleep", "Understand why you wake up tired and what helps.", 12, 60),
    ("Human Anatomy", "Name the body's systems and how they work together.", 40, 220),
    ("Mental Health", "Notice stress early and build habits that steady you.", 20, 110),
  ].enumerated().map { index, item in
    CourseSummary(
      description: item.1, estimatedMinutes: item.3,
      id: "00000000-0000-7000-8000-00000000030\(index)", imageURL: nil, language: "en",
      languageFlag: nil, lessonCount: item.2, organization: .testFixture, promise: item.1,
      slug: item.0.lowercased(), subject: .health, targetLanguage: nil, title: item.0)
  }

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
      CourseOutlineLesson(id: $0.id, title: $0.displayTitle())
    },
    level: .beginner, objectives: CourseChapter.testFixture.objectives, position: 0,
    slug: CourseChapter.testFixture.slug, title: CourseChapter.testFixture.title)

  static var questionLessonID: String { lessons[1].id }

  func lessonStarted(lessonID: String, token: String) async throws -> Bool { started }

  /// The Sun's lesson opens on a text, and the Moon's on a question to guess.
  func getLesson(_ key: CatalogLessonKey) async throws -> CatalogLesson {
    let json =
      key.lessonID == Self.questionLessonID
      ? """
      {"description": "Why it changes shape.",
       "firstScreen": {"kind": "choice", "guess": true,
         "context": "Every night the Moon looks a little different.",
         "question": "Why does the Moon change shape?",
         "options": [{"id": "a", "text": "Earth's shadow covers it"},
           {"id": "b", "text": "We see more or less of its lit half"}]},
       "id": "\(Self.questionLessonID)", "title": "The Moon"}
      """
      : """
      {"description": "A first look at our star.",
       "firstScreen": {"kind": "text", "text": "The Sun holds the planets in their paths."},
       "id": "\(CourseLesson.testFixture.id)", "title": "The Sun"}
      """
    return try JSONDecoder().decode(CatalogLesson.self, from: Data(json.utf8))
  }

  func searchCatalog(query: CatalogSearchQuery) async throws -> CatalogSearchResults {
    throw APIError.unavailable
  }
}
