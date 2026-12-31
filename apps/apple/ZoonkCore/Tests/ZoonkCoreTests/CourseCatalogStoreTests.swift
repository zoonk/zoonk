import XCTest

@testable import ZoonkCore

extension CourseCatalogStore {
  fileprivate convenience init(
    api: any CourseCatalogAPIClient,
    language: String,
    session: SessionStore = .preview()
  ) {
    self.init(api: api, language: language, cache: AppCache(session: session))
  }
}

@MainActor
final class CourseCatalogStoreTests: XCTestCase {
  func testEachCategoryKeepsItsPageWhenSwitchingBack() async {
    let sciencePage = CourseCatalogPage(courses: [.testFixture], hasMore: false, nextCursor: nil)
    let technologyPage = CourseCatalogPage(
      courses: [.secondTestFixture], hasMore: false, nextCursor: nil)
    let api = CourseCatalogAPIStub(
      coursePageResults: [.success(sciencePage), .success(technologyPage)])
    let store = CourseCatalogStore(api: api, language: "en")

    await store.courses(category: .science).load()
    await store.courses(category: .tech).load()
    await store.courses(category: .science).load()

    XCTAssertEqual(store.courses(category: .science).state, .loaded(sciencePage))
    XCTAssertEqual(store.courses(category: .tech).state, .loaded(technologyPage))
    let queries = await api.courseQueries
    XCTAssertEqual(queries.map(\.category), [.science, .tech])
  }

  func testLoadMoreMergesUniqueStableCourseIDs() async {
    let firstPage = CourseCatalogPage(
      courses: [.testFixture],
      hasMore: true,
      nextCursor: "page-two")
    let secondPage = CourseCatalogPage(
      courses: [.testFixture, .secondTestFixture, .secondTestFixture],
      hasMore: false,
      nextCursor: nil)
    let api = CourseCatalogAPIStub(
      coursePageResults: [.success(firstPage), .success(secondPage)])
    let store = CourseCatalogStore(api: api, language: "en")

    await store.courses(category: .science).load()
    await store.loadMoreCourses(category: .science)

    XCTAssertEqual(
      store.courses(category: .science).state,
      .loaded(
        CourseCatalogPage(
          courses: [.testFixture, .secondTestFixture],
          hasMore: false,
          nextCursor: nil)))
    XCTAssertFalse(store.isLoadingMore)
    XCTAssertNil(store.loadMoreFailure)
    let queries = await api.courseQueries
    XCTAssertEqual(queries.last?.cursor, "page-two")
  }

  func testLoadMoreFailurePreservesLoadedCourses() async {
    let firstPage = CourseCatalogPage(
      courses: [.testFixture],
      hasMore: true,
      nextCursor: "page-two")
    let api = CourseCatalogAPIStub(
      coursePageResults: [.success(firstPage), .failure(APIError.network)])
    let store = CourseCatalogStore(api: api, language: "en")

    await store.courses(category: nil).load()
    await store.loadMoreCourses(category: nil)

    XCTAssertEqual(store.courses(category: nil).state, .loaded(firstPage))
    XCTAssertEqual(store.loadMoreFailure, .network)
    XCTAssertFalse(store.isLoadingMore)
  }

  func testANextPageForARefreshedFirstPageIsDropped() async throws {
    let api = SuspendedCourseCatalogAPI()
    let store = CourseCatalogStore(api: api, language: "en")
    let firstPage = CourseCatalogPage(courses: [.testFixture], hasMore: true, nextCursor: "two")
    let refreshedPage = CourseCatalogPage(
      courses: [.secondTestFixture], hasMore: true, nextCursor: "two")
    let resource = store.courses(category: nil)

    let load = Task { await resource.load() }
    try await waitForCourseRequests(1, in: api)
    await api.resolveCourseRequest(at: 0, with: firstPage)
    await load.value

    let pagination = Task { await store.loadMoreCourses(category: nil) }
    try await waitForCourseRequests(2, in: api)
    let refresh = Task { await resource.refresh() }
    try await waitForCourseRequests(3, in: api)
    await api.resolveCourseRequest(at: 2, with: refreshedPage)
    await refresh.value
    await api.resolveCourseRequest(
      at: 1,
      with: CourseCatalogPage(courses: [.testFixture], hasMore: false, nextCursor: nil))
    await pagination.value

    XCTAssertEqual(resource.state, .loaded(refreshedPage))
  }

  func testCourseDetailOffersTheLessonTheCoursePicksToTry() async {
    var course = Course.testFixture
    course.tryLesson = CatalogTryLesson(
      chapterTitle: "Stocks", lessonId: CourseLesson.testFixture.id, number: 2,
      screen: .init(
        context: nil, guess: true, options: [.init(id: "a", text: "A share")],
        question: "What do you own?"))
    let api = CourseCatalogAPIStub(
      chapterResults: [.success([.testFixture])],
      courseResults: [.success(course)])
    let store = CourseCatalogStore(api: api, language: "en")

    await store.course(id: Course.testFixture.id).load()

    XCTAssertEqual(
      store.course(id: Course.testFixture.id).state,
      .loaded(CourseDetail(course: course, chapters: [.testFixture])))
    let chapterKeys = await api.chapterKeys
    XCTAssertEqual(chapterKeys, [])
  }

  func testMissingChapterRefreshesTheCourseItWasOpenedFrom() async {
    let api = CourseCatalogAPIStub(
      chapterResults: [.success([.testFixture]), .success([])],
      courseResults: [.success(.testFixture), .success(.testFixture)],
      lessonResults: [.failure(APIError.notFound)])
    let store = CourseCatalogStore(api: api, language: "en")

    await store.course(id: Course.testFixture.id).load()
    await store.chapter(.testFixture).load()

    XCTAssertEqual(store.chapter(.testFixture).state, .failed(.notFound))
    XCTAssertEqual(
      store.course(id: Course.testFixture.id).state,
      .loaded(CourseDetail(course: .testFixture, chapters: [])))
    let courseRequestCount = await api.courseRequestCount
    XCTAssertEqual(courseRequestCount, 2)
  }

  func testMissingChapterDoesNotLoadACourseThatWasNeverOpened() async {
    let api = CourseCatalogAPIStub(lessonResults: [.failure(APIError.notFound)])
    let store = CourseCatalogStore(api: api, language: "en")

    await store.chapter(.testFixture).load()

    XCTAssertEqual(store.chapter(.testFixture).state, .failed(.notFound))
    let courseRequestCount = await api.courseRequestCount
    XCTAssertEqual(courseRequestCount, 0)
  }

  func testTheSameNormalizedQueryReusesItsResults() async {
    let api = CourseCatalogAPIStub(searchResults: [.success(.testFixture)])
    let store = CourseCatalogStore(api: api, language: "en")
    await store.search(query: "stars")?.load()

    await store.search(query: "  stars\n")?.load()

    XCTAssertEqual(store.search(query: "stars")?.state, .loaded(.testFixture))
    let queries = await api.searchQueries
    XCTAssertEqual(queries, [CatalogSearchQuery(language: "en", query: "stars")])
  }

  func testLateCatalogSearchCannotReplaceANewerQuery() async throws {
    let api = SuspendedCourseCatalogAPI()
    let store = CourseCatalogStore(api: api, language: "en")

    let firstSearch = Task { await store.search(query: "stars")?.load() }
    try await waitForSearchRequests(1, in: api)
    let secondSearch = Task { await store.search(query: "planets")?.load() }
    try await waitForSearchRequests(2, in: api)

    await api.resolveSearchRequest(at: 1, with: .testFixture)
    await secondSearch.value
    await api.resolveSearchRequest(at: 0, with: CatalogSearchResults(chapters: [], courses: []))
    await firstSearch.value

    XCTAssertEqual(store.search(query: "planets")?.state, .loaded(.testFixture))
  }

  private func waitForCourseRequests(
    _ count: Int, in api: SuspendedCourseCatalogAPI, file: StaticString = #filePath,
    line: UInt = #line
  ) async throws {
    try await waitForTestCondition("Expected course requests", file: file, line: line) {
      await api.courseRequestCount >= count
    }
  }

  private func waitForSearchRequests(
    _ count: Int, in api: SuspendedCourseCatalogAPI, file: StaticString = #filePath,
    line: UInt = #line
  ) async throws {
    try await waitForTestCondition("Expected catalog searches", file: file, line: line) {
      await api.searchRequestCount >= count
    }
  }
}

private actor CourseCatalogAPIStub: CourseCatalogAPIClient {
  private var chapterDetailResults: [Result<CourseChapter, Error>] = [
    .success(.resourceTestFixture)
  ]
  private var chapterResults: [Result<[CourseChapter], Error>]
  private var coursePageResults: [Result<CourseCatalogPage, Error>]
  private var courseResults: [Result<Course, Error>]
  private var lessonResults: [Result<[CourseLesson], Error>]
  private var searchResults: [Result<CatalogSearchResults, Error>]
  private(set) var courseQueries: [CourseCatalogQuery] = []
  private(set) var chapterKeys: [CatalogChapterKey] = []
  private(set) var courseRequestCount = 0
  private(set) var searchQueries: [CatalogSearchQuery] = []

  init(
    chapterResults: [Result<[CourseChapter], Error>] = [],
    coursePageResults: [Result<CourseCatalogPage, Error>] = [],
    courseResults: [Result<Course, Error>] = [],
    lessonResults: [Result<[CourseLesson], Error>] = [],
    searchResults: [Result<CatalogSearchResults, Error>] = []
  ) {
    self.chapterResults = chapterResults
    self.coursePageResults = coursePageResults
    self.courseResults = courseResults
    self.lessonResults = lessonResults
    self.searchResults = searchResults
  }

  func countCourses(language: String) async throws -> CourseCategoryCounts {
    throw APIError.unavailable
  }

  func listCourses(query: CourseCatalogQuery) async throws -> CourseCatalogPage {
    courseQueries.append(query)
    return try takeFirstResult(from: &coursePageResults).get()
  }

  func getCourse(id: String) async throws -> Course {
    courseRequestCount += 1
    return try takeFirstResult(from: &courseResults).get()
  }

  func getChapter(_ key: CatalogChapterKey) async throws -> CourseChapter {
    chapterKeys.append(key)
    return try takeFirstResult(from: &chapterDetailResults).get()
  }

  func listCourseChapters(courseID: String) async throws -> [CourseChapter] {
    try takeFirstResult(from: &chapterResults).get()
  }

  func lessonStarted(lessonID: String, token: String) async throws -> Bool { false }

  func getLesson(_ key: CatalogLessonKey) async throws -> CatalogLesson {
    throw APIError.notFound
  }

  func listChapterLessons(_ key: CatalogChapterKey) async throws
    -> [CourseLesson]
  {
    chapterKeys.append(key)
    return try takeFirstResult(from: &lessonResults).get()
  }

  func searchCatalog(query: CatalogSearchQuery) async throws -> CatalogSearchResults {
    searchQueries.append(query)
    return try takeFirstResult(from: &searchResults).get()
  }

  private func takeFirstResult<Value>(
    from results: inout [Result<Value, Error>]
  ) -> Result<Value, Error> {
    guard !results.isEmpty else {
      return .failure(APIError.unavailable)
    }

    return results.removeFirst()
  }
}

private actor SuspendedCourseCatalogAPI: CourseCatalogAPIClient {
  private var requests: [TestContinuation<CourseCatalogPage>?] = []
  private var searchRequests: [TestContinuation<CatalogSearchResults>?] = []

  var courseRequestCount: Int {
    requests.count
  }

  var searchRequestCount: Int {
    searchRequests.count
  }

  func resolveCourseRequest(at index: Int, with page: CourseCatalogPage) {
    requests[index]?.resume(returning: page)
    requests[index] = nil
  }

  func resolveSearchRequest(at index: Int, with results: CatalogSearchResults) {
    searchRequests[index]?.resume(returning: results)
    searchRequests[index] = nil
  }

  func countCourses(language: String) async throws -> CourseCategoryCounts {
    throw APIError.unavailable
  }

  func listCourses(query: CourseCatalogQuery) async throws -> CourseCatalogPage {
    try await withTestContinuation { continuation in
      requests.append(continuation)
    }
  }

  func getCourse(id: String) async throws -> Course {
    throw APIError.unavailable
  }

  func getChapter(_ key: CatalogChapterKey) async throws -> CourseChapter {
    throw APIError.unavailable
  }

  func listCourseChapters(courseID: String) async throws -> [CourseChapter] {
    throw APIError.unavailable
  }

  func lessonStarted(lessonID: String, token: String) async throws -> Bool { false }

  func getLesson(_ key: CatalogLessonKey) async throws -> CatalogLesson {
    throw APIError.notFound
  }

  func listChapterLessons(_ key: CatalogChapterKey) async throws
    -> [CourseLesson]
  {
    throw APIError.unavailable
  }

  func searchCatalog(query: CatalogSearchQuery) async throws -> CatalogSearchResults {
    try await withTestContinuation { continuation in
      searchRequests.append(continuation)
    }
  }
}
