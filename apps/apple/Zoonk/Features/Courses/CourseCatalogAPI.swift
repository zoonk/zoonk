import Foundation
import OpenAPIRuntime

struct CourseCatalogAPI: CourseCatalogAPIClient, @unchecked Sendable {
  private let clients: APIClientFactory

  init(clients: APIClientFactory) {
    self.clients = clients
  }

  func countCourses(language: String) async throws -> CourseCategoryCounts {
    try await clients.perform(token: nil) { client in
      let output = try await client.listCourseCategoryCounts(
        .init(query: .init(language: language)))

      switch output {
      case .ok(let response):
        let payload = try response.body.json

        return CourseCategoryCounts(
          counts: Dictionary(
            payload.categories.compactMap { item in
              CourseCategory(rawValue: item.category.rawValue).map { ($0, item.courseCount) }
            },
            uniquingKeysWith: +),
          total: payload.total)
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func listCourses(query: CourseCatalogQuery) async throws -> CourseCatalogPage {
    try await clients.perform(token: nil) { client in
      let output = try await client.listCourses(
        .init(
          query: .init(
            category: query.category.map(makeGeneratedCourseCategory),
            cursor: query.cursor,
            language: query.language,
            limit: query.limit)))

      switch output {
      case .ok(let response):
        return makeCourseCatalogPage(try response.body.json)
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func getCourse(id: String) async throws -> Course {
    try await clients.perform(token: nil) { client in
      let output = try await client.getCourse(.init(path: .init(courseId: id)))

      switch output {
      case .ok(let response):
        return makeCourse(try response.body.json)
      case .notFound:
        throw APIError.notFound
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  /// A course that doesn't place the chapter is not found.
  func getLesson(_ key: CatalogLessonKey) async throws -> CatalogLesson {
    try await clients.perform(token: nil) { client in
      switch try await client.getCatalogLesson(
        path: .init(lessonId: key.lessonID), query: .init(courseId: key.courseID))
      {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func lessonStarted(lessonID: String, token: String) async throws -> Bool {
    try await clients.perform(token: token) { client in
      switch try await client.getLibraryLessonProgress(path: .init(lessonId: lessonID)) {
      case .ok(let response): return try response.body.json.started
      default: throw APIError.unavailable
      }
    }
  }

  func getChapter(_ key: CatalogChapterKey) async throws -> CourseChapter {
    try await clients.perform(token: nil) { client in
      let output = try await client.getChapter(
        .init(path: .init(chapterId: key.chapterID), query: .init(courseId: key.courseID)))

      switch output {
      case .ok(let response):
        return makeCourseChapter(try response.body.json)
      case .notFound:
        throw APIError.notFound
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func listCourseChapters(courseID: String) async throws -> [CourseChapter] {
    try await clients.perform(token: nil) { client in
      let output = try await client.listCourseChapters(
        .init(path: .init(courseId: courseID)))

      switch output {
      case .ok(let response):
        return try response.body.json.data.map(makeCourseChapter)
      case .notFound:
        throw APIError.notFound
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func listChapterLessons(_ key: CatalogChapterKey) async throws -> [CourseLesson] {
    try await clients.perform(token: nil) { client in
      let output = try await client.listChapterLessons(
        .init(path: .init(chapterId: key.chapterID), query: .init(courseId: key.courseID)))

      switch output {
      case .ok(let response):
        return try response.body.json.data.map(makeCourseLesson)
      case .notFound:
        throw APIError.notFound
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func searchCatalog(query: CatalogSearchQuery) async throws -> CatalogSearchResults {
    try await clients.perform(token: nil) { client in
      let output = try await client.searchCatalog(
        .init(query: .init(language: query.language, query: query.query)))

      switch output {
      case .ok(let response):
        return makeCatalogSearchResults(try response.body.json)
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }
}

private func makeGeneratedCourseCategory(
  _ category: CourseCategory
) -> Operations.ListCourses.Input.Query.CategoryPayload {
  switch category {
  case .arts: .arts
  case .business: .business
  case .communication: .communication
  case .culture: .culture
  case .economics: .economics
  case .engineering: .engineering
  case .exams: .exams
  case .geography: .geography
  case .health: .health
  case .history: .history
  case .languages: .languages
  case .law: .law
  case .math: .math
  case .science: .science
  case .society: .society
  case .tech: .tech
  }
}

private func makeCourseCatalogPage(
  _ payload: Operations.ListCourses.Output.Ok.Body.JsonPayload
) -> CourseCatalogPage {
  CourseCatalogPage(
    courses: payload.data.map(makeCourseSummary),
    hasMore: payload.pagination.hasMore,
    nextCursor: payload.pagination.nextCursor)
}

private func makeCourseSummary(
  _ payload: Components.Schemas.CourseResult
) -> CourseSummary {
  CourseSummary(
    audience: payload.audience?.rawValue,
    audienceTwin: payload.audienceTwin,
    description: payload.description,
    estimatedMinutes: payload.estimatedMinutes,
    id: payload.id,
    imageURL: payload.imageUrl.flatMap(URL.init(string:)),
    language: payload.language,
    languageFlag: payload.languageFlag,
    lessonCount: payload.lessonCount,
    organization: makeCourseOrganization(payload.organization),
    promise: payload.promise,
    slug: payload.slug,
    subject: payload.subject.flatMap { CourseCategory(rawValue: $0.rawValue) },
    targetLanguage: payload.targetLanguage,
    title: payload.title)
}

private func makeTryLesson(_ lesson: Components.Schemas.CatalogTryLesson) -> CatalogTryLesson {
  let screen = lesson.screen
  return CatalogTryLesson(
    chapterTitle: lesson.chapterTitle, lessonId: lesson.lessonId, number: lesson.number,
    screen: .init(
      context: screen.context, guess: screen.guess,
      options: screen.options.map { .init(id: $0.id, text: $0.text) }, question: screen.question))
}

private func makeCourse(
  _ payload: Components.Schemas.CourseResource
) -> Course {
  Course(
    categories: payload.categories.compactMap { CourseCategory(rawValue: $0.rawValue) },
    audience: payload.audience?.rawValue,
    contentCountry: ContentCountry(payload.contentCountry),
    description: payload.description,
    supportsEditions: payload.supportsEditions,
    editions: payload.editions.map {
      CourseEdition(id: $0.id, language: $0.language, title: $0.title)
    },
    estimatedMinutes: payload.estimatedMinutes,
    lessonCount: payload.lessonCount,
    examplePlan: payload.examplePlan.map { makeCoursePlanExample($0.value1) },
    isExam: payload.format == .exam,
    generationStatus: makeCatalogGenerationStatus(payload.generationStatus),
    id: payload.id,
    imageURL: payload.imageUrl.flatMap(URL.init(string:)),
    landingPage: payload.landingPage.map {
      CourseLandingPage(
        audience: $0.value1.audience, outcomes: $0.value1.outcomes,
        valueProposition: $0.value1.valueProposition)
    },
    language: payload.language,
    languageFlag: payload.languageFlag,
    levels: payload.levels.map { makeCourseLevel($0.level) },
    organization: payload.organization.map { makeCourseOrganization($0.value1) },
    quickTestMinutes: payload.quickTestMinutes,
    release: payload.release.map {
      CourseRelease(isPinned: $0.value1.isPinned, name: $0.value1.name)
    },
    slug: payload.slug,
    targetLanguage: payload.targetLanguage,
    title: payload.title,
    tryLesson: payload.tryLesson.map { makeTryLesson($0.value1) })
}

/// Generation states share one set of values across resources. A value the app doesn't know yet
/// shows the content that exists, like a finished course.
private func makeCatalogGenerationStatus<Payload: RawRepresentable>(
  _ payload: Payload
) -> CatalogGenerationStatus where Payload.RawValue == String {
  CatalogGenerationStatus(rawValue: payload.rawValue) ?? .completed
}

func makeCourseOrganization(
  _ payload: Components.Schemas.OrganizationSummary
) -> CourseOrganization {
  CourseOrganization(
    id: payload.id,
    logoURL: payload.logo.flatMap(URL.init(string:)),
    name: payload.name,
    slug: payload.slug)
}

private func makeCourseChapter(
  _ payload: Components.Schemas.CourseChapter
) -> CourseChapter {
  CourseChapter(
    courseID: payload.courseId,
    description: payload.description,
    generationStatus: makeCatalogGenerationStatus(payload.generationStatus),
    id: payload.id,
    language: payload.language,
    lessonCount: payload.lessonCount,
    lessons: payload.lessons.map {
      CourseOutlineLesson(id: $0.id, title: $0.title)
    },
    level: makeCourseLevel(payload.level),
    objectives: payload.objectives,
    position: payload.position,
    slug: payload.slug,
    title: payload.title)
}

private func makeCourseChapter(
  _ payload: Components.Schemas.ChapterResource
) -> CourseChapter {
  CourseChapter(
    courseID: payload.courseId,
    description: payload.description,
    generationStatus: makeCatalogGenerationStatus(payload.generationStatus),
    id: payload.id,
    language: payload.language,
    lessonCount: nil,
    lessons: [],
    level: makeCourseLevel(payload.level),
    objectives: payload.objectives,
    position: payload.position,
    slug: payload.slug,
    title: payload.title,
    tryLesson: payload.tryLesson.map { makeTryLesson($0.value1) })
}

private func makeCourseLesson(
  _ payload: Components.Schemas.LessonResource
) -> CourseLesson {
  CourseLesson(
    chapterID: payload.chapterId,
    courseID: payload.courseId,
    description: payload.description,
    estimatedMinutes: payload.estimatedMinutes,
    generationStatus: makeCatalogGenerationStatus(payload.generationStatus),
    id: payload.id,
    language: payload.language,
    position: payload.position,
    slug: payload.slug,
    title: payload.title)
}

/// Chapter and course resources declare the same level values inline, so they map by raw value. A
/// level the app doesn't know yet joins the overview band instead of hiding the chapter.
private func makeCourseLevel<Payload: RawRepresentable>(
  _ payload: Payload
) -> CourseLevel where Payload.RawValue == String {
  CourseLevel(rawValue: payload.rawValue) ?? .overview
}

private func makeCatalogSearchResults(
  _ payload: Components.Schemas.CatalogSearchResponse
) -> CatalogSearchResults {
  CatalogSearchResults(
    chapters: payload.chapters.map(makeCatalogChapterSearchResult),
    courses: payload.courses.map(makeCatalogCourseSearchResult))
}

private func makeCatalogChapterSearchResult(
  _ payload: Components.Schemas.CatalogSearchResponse.ChaptersPayloadPayload
) -> CatalogChapterSearchResult {
  CatalogChapterSearchResult(
    courseID: payload.courseId,
    courseSlug: payload.courseSlug,
    courseTitle: payload.courseTitle,
    description: payload.description,
    id: payload.id,
    language: payload.language,
    organizationSlug: payload.organizationSlug,
    slug: payload.slug,
    title: payload.title)
}

private func makeCatalogCourseSearchResult(
  _ payload: Components.Schemas.CatalogSearchResponse.CoursesPayloadPayload
) -> CatalogCourseSearchResult {
  CatalogCourseSearchResult(
    description: payload.description,
    id: payload.id,
    imageURL: payload.imageUrl.flatMap(URL.init(string:)),
    language: payload.language,
    organizationSlug: payload.organizationSlug,
    slug: payload.slug,
    title: payload.title)
}

private func makeCoursePlanExample(
  _ payload: Components.Schemas.CoursePlanExample
) -> CoursePlanExample {
  CoursePlanExample(
    chapterAreas: payload.chapterAreas.map { areas in
      areas.map { CoursePlanExample.ChapterArea(area: $0.area, chapterID: $0.chapterId) }
    })
}
