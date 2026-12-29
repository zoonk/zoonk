import XCTest

@testable import ZoonkCore

@MainActor
final class BrandsStoreTests: XCTestCase {
  func testAFollowThatSharesANameIsSavedOnlyOnceThePersonAgrees() async throws {
    let api = BrandsAPIStub()
    // The list was read before the company subscribed, so the first press can't know it must ask.
    let store = makeStore(api: api)
    await store.followState(id: .brand("bikes")).load()

    guard case .done(.agreementNeeded) = await store.setFollow(.brand("bikes"), agreed: false)
    else {
      return XCTFail("Expected the follow to wait for the agreement")
    }

    XCTAssertEqual(
      store.follow(of: .brand("bikes")), BrandFollow(isFollowing: false, needsAgreement: true))

    guard case .done(.saved) = await store.setFollow(.brand("bikes"), agreed: true) else {
      return XCTFail("Expected the agreed follow to save")
    }

    XCTAssertEqual(store.follow(of: .brand("bikes"))?.isFollowing, true)
  }

  func testAProductAndItsBrandHaveIndependentFollowsAndShareOneAgreement() async {
    let api = BrandsAPIStub()
    let store = makeStore(api: api)
    let product = FollowTarget.product("rack")
    let brand = FollowTarget.brand("bikes")
    await store.followState(id: brand).load()
    await store.followState(id: product).load()
    _ = await store.setFollow(product, agreed: true)
    XCTAssertEqual(store.follow(of: product)?.isFollowing, true)
    XCTAssertFalse(store.follow(of: brand)?.isFollowing == true)
    await store.followState(id: brand).load()
    XCTAssertEqual(store.follow(of: brand)?.needsAgreement, false)
    _ = await store.unfollow(product)
    await store.followState(id: brand).load()
    XCTAssertEqual(store.follow(of: brand)?.needsAgreement, true)
  }

  func testOpeningABrandsNewsTakesItsDotAndTodaysRowAway() async throws {
    let api = BrandsAPIStub(following: [.brand("bikes")])
    let store = makeStore(api: api)
    store.news.beginViewing()
    await store.followed.load()
    await store.news.load()
    XCTAssertEqual(store.news.value?.id, .brand("bikes"))

    store.openNews(.brand("bikes"))

    _ = try await waitForTestCondition("Today still shows the news") { store.news.state == .empty }
    XCTAssertEqual(store.followed.value?.following.map(\.isNew), [false])
  }

  func testABrandsPageThatFailsLeavesTheRowsShownAndCanBeTriedAgain() async {
    let api = BrandsAPIStub()
    let store = makeStore(api: api)
    await store.list.load()
    XCTAssertEqual(store.list.value?.brands.map(\.id), ["bikes"])

    await api.setIsOffline(true)
    await store.loadMore()

    XCTAssertEqual(store.list.value?.brands.map(\.id), ["bikes"])
    XCTAssertTrue(store.loadMoreFailed)

    await api.setIsOffline(false)
    await store.loadMore()

    XCTAssertEqual(store.list.value?.brands.map(\.id), ["bikes", "paper"])
    XCTAssertNil(store.list.value?.nextCursor)
    XCTAssertFalse(store.loadMoreFailed)
  }

  func testAVisitorCanFindAProductOnALaterPageWithoutRepeatedBrands() async {
    let store = makeStore(api: BrandsAPIStub())
    let lookup = store.search("rack")
    await lookup.load()
    XCTAssertEqual(lookup.value?.map(\.id), ["bikes", "paper"])
  }

  func testAFieldThatOffersBrandsReadsOnlyTheOnesItShows() async {
    let api = BrandsAPIStub()
    let offered = makeStore(api: api).suggestions("b")
    await offered.load()
    XCTAssertEqual(offered.value?.map(\.id), ["bikes"])
    let sizes = await api.pageSizes
    XCTAssertEqual(sizes, [6])
  }

  func testACourseLinkInAnotherLanguageOpensTheCourseInsteadOfTheCompany() async throws {
    let chain = course("chain")
    // The page in the app's language holds one course, and one of the links names another edition.
    let api = BrandsAPIStub(
      held: [chain], linked: ["corrente": chain, "freio": course("freio")])
    let store = makeStore(api: api)

    func open(_ slug: String) async -> BrandCourseOpening {
      for _ in 0..<2 {
        for read in store.reads(ofCourse: slug, brandSlug: "bikes") { await read.load() }
      }
      return store.opening(ofCourse: slug, brandSlug: "bikes")
    }

    let bikes = Brand(id: "bikes", slug: "bikes", name: "bikes", kind: .company)
    let held = await open("chain")
    let asked = await api.asked
    XCTAssertEqual(held, .course(chain, bikes))
    XCTAssertEqual(asked, [])

    let translated = await open("corrente")
    XCTAssertEqual(translated, .course(chain, bikes))

    let onlyTheirs = await open("freio")
    XCTAssertEqual(onlyTheirs, .course(course("freio"), bikes))

    let gone = await open("nothing")
    XCTAssertEqual(gone, .company)

    await api.setIsOffline(true)
    let offline = await open("unread")
    XCTAssertEqual(offline, .failed)
  }

  func testFindingALessonOutsideTheSelectedTopicDoesNotLoseTheTopic() {
    let mill = BrandCourse(
      id: "mill", slug: "mill", title: "Choose a tool", line: "Your first cut", imageURL: nil,
      lessons: ["Acabamento de peças"], lessonCount: 1, productID: "mill", productName: "Mill",
      topicID: "parts", isHowTo: false, byZoonk: false)
    let finder = BrandCourseFinder(
      courses: [mill] + (1...7).map { course("Your drawing \($0)") },
      topics: [BrandTopic(id: "parts", name: "Parts")])
    XCTAssertEqual(
      finder.matches(.topic("parts"), words: "your draw").map(\.id),
      (1...7).map { "Your drawing \($0)" })
    XCTAssertEqual(finder.matches(.all, words: "your pecas").map(\.id), ["mill"])
    XCTAssertEqual(finder.matches(.topic("parts"), words: "").map(\.id), ["mill"])
  }

  func testCourseSearchKeepsShortNamesAndProgrammingLanguagesDistinct() {
    for (query, match) in [
      ("AI", "Write with AI"), ("Go", "Build servers in Go"), ("car", "Repair a car"),
      ("C++", "Pointers in C++"), ("learn C#", "Classes in C#"),
      ("aftercare", "Aftercare for tattoos"),
    ] {
      let finder = BrandCourseFinder(
        courses: ["Rest after a run", "Drawing in C", match].map(course), topics: [])
      XCTAssertEqual(finder.matches(.all, words: query).map(\.id), [match], query)
    }
  }

  func testNamedTopicsDoNotShareAnAddressWithStartOrOneAnother() {
    let topics = ["Start", "C++", "C plus plus", "文章", "São Paulo", "C#", "Start", "🍎"]
      .enumerated().map { BrandTopic(id: String($0.offset), name: $0.element) }
    let courses = topics.map { topic in
      BrandCourse(
        id: topic.id, slug: topic.id, title: topic.name, line: "", imageURL: nil,
        lessons: [], lessonCount: 0, productID: "p", productName: "", topicID: topic.id,
        isHowTo: topic.id == "0", byZoonk: false)
    }
    let finder = BrandCourseFinder(courses: courses, topics: topics)
    XCTAssertEqual(finder.filter(for: "start"), .start)
    for (index, slug) in [
      "start-2", "c-plus-plus", "c-plus-plus-2", "文章", "sao-paulo", "c-sharp", "start-3", "7",
    ].enumerated() {
      XCTAssertEqual(finder.filter(for: slug), .topic(String(index)), slug)
    }
  }

  func testWholeQuestionsFindTheCourseDespiteWordEndingsAndCommonWords() {
    for (language, query, match, other) in [
      ("it", "pulire il paralume", "Pulisci i paralumi di stoffa", "Appendi il lampadario"),
      ("pt", "cartões para comprar", "Compre sem usar o cartão", "Guarde para viajar"),
      ("ko", "복도가 어두워요", "밤에 복도를 밝히기", "전구를 갈기"),
      ("pl", "wymiana żarówek", "Wymieniaj żarówki raz na lata", "Powieś żyrandol"),
    ] {
      let finder = BrandCourseFinder(courses: [course(other), course(match)], topics: [])
      XCTAssertEqual(finder.matches(.all, words: query, language: language).first?.id, match, query)
    }

    let gym = ["Lift at the gym", "Rest at the gym", "Eat before the gym", "Join a gym"]
    let finder = BrandCourseFinder(courses: gym.map(course), topics: [])
    XCTAssertEqual(finder.matches(.all, words: "my gym").map(\.id), gym)
    XCTAssertTrue(finder.matches(.all, words: "learn to play the guitar").isEmpty)
  }

  private func course(_ slug: String) -> BrandCourse {
    BrandCourse(
      id: slug, slug: slug, title: slug, line: slug, imageURL: nil, lessons: [slug],
      lessonCount: 1, productID: slug, productName: slug, topicID: nil, isHowTo: false,
      byZoonk: false)
  }

  private func makeStore(api: BrandsAPIStub) -> BrandsStore {
    BrandsStore(
      api: api, language: "en", cache: AppCache(session: .preview(account: .testFixture)))
  }
}

private actor BrandsAPIStub: BrandsAPIClient {
  private static let brands = ["bikes", "paper"].map {
    Brand(id: $0, slug: $0, name: $0, kind: .company)
  }

  /// The addresses looked up.
  private(set) var asked: [String] = []
  private(set) var pageSizes: [Int] = []
  private var following: Set<FollowTarget>
  /// The courses in the profile, and what an address answers.
  private let held: [BrandCourse]
  private let linked: [String: BrandCourse]
  private var isOffline = false
  private var seen: Set<FollowTarget> = []

  init(
    following: Set<FollowTarget> = [], held: [BrandCourse] = [], linked: [String: BrandCourse] = [:]
  ) {
    self.following = following
    self.held = held
    self.linked = linked
  }

  func setIsOffline(_ isOffline: Bool) {
    self.isOffline = isOffline
  }

  func list(
    language: String, query: String?, cursor: String?, limit: Int
  ) async throws -> BrandListPage {
    pageSizes.append(limit)
    guard !isOffline else { throw APIError.network }

    return cursor == nil
      ? BrandListPage(brands: [Self.brands[0]], nextCursor: "2")
      : BrandListPage(brands: Self.brands)
  }

  func profile(slug: String, language: String) async throws -> BrandProfile {
    BrandProfile(
      brand: Self.brands[0], site: nil, links: [], products: [],
      finder: BrandCourseFinder(courses: held, topics: []), hasJobs: false)
  }

  func course(slug: String, brandSlug: String, language: String) async throws -> BrandCourse {
    asked.append(slug)
    guard !isOffline else { throw APIError.network }
    guard let course = linked[slug] else { throw APIError.notFound }
    return course
  }

  func product(slug: String, brandSlug: String, language: String) async throws -> BrandProduct {
    throw APIError.notFound
  }
  func knownLines(token: String, openingID: String) async throws -> Set<String> { [] }

  func jobs(slug: String) async throws -> [BrandJobSummary] { [] }

  func job(slug: String, brandSlug: String, language: String) async throws -> BrandJob {
    throw APIError.notFound
  }

  func followed(token: String, language: String) async throws -> FollowedBrands {
    FollowedBrands(
      following: Self.brands.filter { following.contains(.brand($0.id)) }.map(followed),
      others: Self.brands.filter { !following.contains(.brand($0.id)) }.map {
        ($0, [])
      })
  }

  func news(token: String, language: String) async throws -> FollowedBrand? {
    Self.brands.first { following.contains(.brand($0.id)) && !seen.contains(.brand($0.id)) }.map(
      followed)
  }

  private var hasReadFollow = false
  func follow(token: String, target: FollowTarget) async throws -> BrandFollow {
    defer { hasReadFollow = true }
    return BrandFollow(
      isFollowing: following.contains(target), needsAgreement: hasReadFollow && following.isEmpty)
  }

  func setFollow(token: String, target: FollowTarget, agreed: Bool) async throws -> FollowAnswer {
    guard agreed else { return .agreementNeeded }
    following.insert(target)
    return .saved
  }

  func unfollow(token: String, target: FollowTarget) async throws {
    following.remove(target)
  }

  func sharing(token: String) async throws -> [Brand] { [] }

  func stopSharing(token: String, brandID: Brand.ID) async throws {}

  func markNewsSeen(token: String, target: FollowTarget) async throws {
    seen.insert(target)
  }

  private func followed(_ brand: Brand) -> FollowedBrand {
    FollowedBrand(
      brand: brand, productNames: [], news: .init(title: "Fit the new rack", courseID: nil),
      isNew: !seen.contains(.brand(brand.id)))
  }
}
