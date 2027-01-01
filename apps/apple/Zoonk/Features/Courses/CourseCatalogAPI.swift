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
            uniquingKeysWith: +))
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
            category: query.category.flatMap { .init(rawValue: $0.rawValue) },
            cursor: query.cursor,
            language: query.language)))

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
    id: payload.id,
    imageURL: payload.imageUrl.flatMap(URL.init(string:)),
    languageFlag: payload.languageFlag,
    promise: payload.promise,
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
    exam: payload.exam.map { makeExamPage($0.value1) },
    isExam: payload.format == .exam,
    instrument: payload.instrument.map {
      CourseInstrument(isSung: $0.value1.family == .voice)
    },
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
    listedAsID: payload.listedAsId,
    organization: payload.organization.map { CourseOrganization(slug: $0.value1.slug) },
    quickTestMinutes: payload.quickTestMinutes,
    release: payload.release.map {
      CourseRelease(isPinned: $0.value1.isPinned, name: $0.value1.name)
    },
    slug: payload.slug,
    targetLanguage: payload.targetLanguage,
    title: payload.title,
    tryLesson: payload.tryLesson.map { makeTryLesson($0.value1) })
}

private func makeCourseChapter(
  _ payload: Components.Schemas.CourseChapter
) -> CourseChapter {
  CourseChapter(
    courseID: payload.courseId,
    description: payload.description,
    id: payload.id,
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
    id: payload.id,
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
    estimatedMinutes: payload.estimatedMinutes,
    id: payload.id,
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
    courses: payload.courses.map(makeCatalogCourseSearchResult),
    companies: payload.brands.map { .init(id: $0.id, name: $0.name, slug: $0.slug) }
      + payload.products.map {
        .init(
          id: $0.id, name: $0.name, slug: $0.brandSlug, productSlug: $0.slug,
          brandName: $0.brandName)
      })
}

private func makeCatalogChapterSearchResult(
  _ payload: Components.Schemas.CatalogSearchResponse.ChaptersPayloadPayload
) -> CatalogChapterSearchResult {
  CatalogChapterSearchResult(
    courseID: payload.courseId,
    courseTitle: payload.courseTitle,
    description: payload.description,
    id: payload.id,
    title: payload.title)
}

private func makeCatalogCourseSearchResult(
  _ payload: Components.Schemas.CatalogSearchResponse.CoursesPayloadPayload
) -> CatalogCourseSearchResult {
  CatalogCourseSearchResult(
    description: payload.description,
    id: payload.id,
    imageURL: payload.imageUrl.flatMap(URL.init(string:)),
    title: payload.title)
}

private func makeExamPage(_ payload: Components.Schemas.ExamPage) -> ExamPage {
  ExamPage(
    board: payload.board, examDate: payload.examDate, examDateExpected: payload.examDateExpected,
    jobs: payload.jobs.map { job in
      ExamPage.Job(
        board: job.board, examDate: job.examDate, examDateExpected: job.examDateExpected,
        id: job.id, lastYear: job.lastYear, name: job.name,
        noticeURL: job.noticeUrl.flatMap(URL.init(string:)),
        parts: job.parts.map(makeExamPagePart), pay: job.pay.flatMap { makeExamPay($0.value1) },
        questions: job.questions, worth: job.worth.map(ExamPage.SubjectWorth.init))
    },
    lastYear: payload.lastYear, noticeURL: payload.noticeUrl.flatMap(URL.init(string:)),
    parts: payload.parts.map(makeExamPagePart), pay: payload.pay.flatMap { makeExamPay($0.value1) },
    worth: payload.worth.map(ExamPage.SubjectWorth.init))
}

extension ExamPage.SubjectWorth {
  init(_ payload: Components.Schemas.ExamSubjectWorth) {
    self.init(name: payload.name, questions: payload.questions, share: payload.share)
  }
}

private func makeExamPay(_ payload: Components.Schemas.ExamPay) -> ExamPage.Pay? {
  ExamPage.Pay.Period(rawValue: payload.per.rawValue).map {
    ExamPage.Pay(amount: payload.amount, currency: payload.currency, per: $0)
  }
}

private func makeExamPagePart(_ payload: Components.Schemas.ExamPagePart) -> ExamPage.Part {
  ExamPage.Part(
    choices: payload.choices.map {
      ExamPage.Choice(
        fewest: $0.fewest, name: $0.name, options: $0.options.map(makeExamPageSubject),
        take: $0.take)
    },
    name: payload.name, questions: payload.questions,
    subjects: payload.subjects.map(makeExamPageSubject))
}

private func makeExamPageSubject(
  _ payload: Components.Schemas.ExamPageSubject
) -> ExamPage.Subject {
  ExamPage.Subject(
    name: payload.name, onlyFor: payload.onlyFor, questions: payload.questions,
    topics: payload.topics)
}
