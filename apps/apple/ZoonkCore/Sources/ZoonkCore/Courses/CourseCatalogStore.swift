import Foundation
import Observation

@MainActor
@Observable
public final class CourseCatalogStore {
  /// Public content changes rarely; pull to refresh fetches it sooner.
  private static let catalogMaxAge = Duration.seconds(60 * 60)

  public private(set) var isLoadingMore = false
  public private(set) var loadMoreFailure: APIError?

  @ObservationIgnored private let api: any CourseCatalogAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored public let language: String
  @ObservationIgnored private var chapters: [CatalogChapterKey: Resource<ChapterDetail>] = [:]
  @ObservationIgnored private var courseDetails: [String: Resource<CourseDetail>] = [:]
  @ObservationIgnored private var lessons: [CatalogLessonKey: Resource<CatalogLesson>] = [:]
  @ObservationIgnored private var progress: [String: Resource<Bool>] = [:]
  @ObservationIgnored private var pages: [CourseCategory?: Resource<CourseCatalogPage>] = [:]
  @ObservationIgnored private var searches: [String: Resource<CatalogSearchResults>] = [:]

  @ObservationIgnored public let categoryCounts: Resource<CourseCategoryCounts>

  public init(api: any CourseCatalogAPIClient, language: String, cache: AppCache) {
    self.api = api
    self.cache = cache
    self.language = language
    categoryCounts = cache.resource(audience: .everyone, maxAge: Self.catalogMaxAge) { _ in
      try await api.countCourses(language: language)
    }
  }

  public func courses(category: CourseCategory?) -> Resource<CourseCatalogPage> {
    let query = CourseCatalogQuery(category: category, language: language)

    return pages.kept(category) {
      cache.resource(
        audience: .everyone,
        maxAge: Self.catalogMaxAge,
        isEmpty: \.courses.isEmpty
      ) { [api] _ in
        try await api.listCourses(query: query)
      }
    }
  }

  public func loadMoreCourses(category: CourseCategory?) async {
    let resource = courses(category: category)

    guard
      !isLoadingMore,
      case .loaded(let page) = resource.state,
      page.canLoadMore,
      let cursor = page.nextCursor
    else {
      return
    }

    let revision = resource.revision
    isLoadingMore = true
    loadMoreFailure = nil
    defer { isLoadingMore = false }

    do {
      let nextPage = try await api.listCourses(
        query: CourseCatalogQuery(category: category, cursor: cursor, language: language))

      guard resource.revision == revision else {
        return
      }

      resource.update { merge(currentPage: $0, nextPage: nextPage) }
    } catch {
      let error = apiError(from: error)

      guard resource.revision == revision, !(error is CancellationError) else {
        return
      }

      loadMoreFailure = error as? APIError ?? .unavailable
    }
  }

  public func course(id: String) -> Resource<CourseDetail> {
    courseDetails.kept(id) {
      cache.resource(
        audience: .everyone,
        maxAge: Self.catalogMaxAge
      ) { [api] _ in
        async let loadingCourse = api.getCourse(id: id)
        async let loadingChapters = api.listCourseChapters(courseID: id)
        // The course first, so a missing course reads as not found whatever its chapters say.
        let (course, chapters) = try await (loadingCourse, loadingChapters)

        return CourseDetail(course: course, chapters: chapters)
      }
    }
  }

  public func lessonStarted(id: String) -> Resource<Bool> {
    progress.kept(id) {
      cache.resource(
        audience: .signedIn, domains: [.lessonProgress(id)], maxAge: .zero
      ) { [api] session in
        guard let session else { return nil }
        return try await api.lessonStarted(lessonID: id, token: session.bearerToken)
      }
    }
  }

  public func lesson(_ key: CatalogLessonKey) -> Resource<CatalogLesson> {
    lessons.kept(key) {
      cache.resource(audience: .everyone, maxAge: Self.catalogMaxAge) { [api] _ in
        try await api.getLesson(key)
      }
    }
  }

  public func chapter(_ key: CatalogChapterKey) -> Resource<ChapterDetail> {
    chapters.kept(key) {
      cache.resource(
        audience: .everyone,
        maxAge: Self.catalogMaxAge
      ) { [api, weak self] _ in
        do {
          return try await loadChapterDetail(api: api, key: key)
        } catch APIError.notFound {
          await self?.courseDetails[key.courseID]?.refresh()
          throw APIError.notFound
        }
      }
    }
  }

  /// Nil for blank text.
  public func search(query: String) -> Resource<CatalogSearchResults>? {
    guard let text = catalogText(query) else {
      return nil
    }

    let query = CatalogSearchQuery(language: language, query: text)

    return searches.kept(text) {
      cache.resource(audience: .everyone, isEmpty: \.isEmpty) { [api] _ in
        try await api.searchCatalog(query: query)
      }
    }
  }

  private func merge(
    currentPage: CourseCatalogPage,
    nextPage: CourseCatalogPage
  ) -> CourseCatalogPage {
    var seenIDs = Set(currentPage.courses.map(\.id))

    return CourseCatalogPage(
      courses: currentPage.courses + nextPage.courses.filter { seenIDs.insert($0.id).inserted },
      hasMore: nextPage.hasMore,
      nextCursor: nextPage.nextCursor)
  }
}

private func loadChapterDetail(
  api: any CourseCatalogAPIClient,
  key: CatalogChapterKey
) async throws -> ChapterDetail {
  async let chapter = loadCatalogSupplement {
    try await api.getChapter(key)
  }
  let lessons = try await api.listChapterLessons(key)

  return try await ChapterDetail(chapter: chapter, lessons: lessons)
}

/// Its failure doesn't fail the page.
private func loadCatalogSupplement<Value: Sendable>(
  _ operation: @Sendable () async throws -> Value
) async throws -> Value? {
  do {
    return try await operation()
  } catch is CancellationError {
    throw CancellationError()
  } catch {
    return nil
  }
}
