import XCTest

@testable import ZoonkCore

@MainActor
final class BrandsStoreTests: XCTestCase {
  func testAFollowThatSharesANameIsSavedOnlyOnceThePersonAgrees() async throws {
    let api = BrandsAPIStub()
    // The list was read before the company subscribed, so the first press can't know it must ask.
    let store = makeStore(api: api)
    await store.followed.load()

    guard case .done(.agreementNeeded) = await store.setFollow("bikes", agreed: false) else {
      return XCTFail("Expected the follow to wait for the agreement")
    }

    XCTAssertEqual(
      store.follow(of: "bikes"), BrandFollow(isFollowing: false, needsAgreement: true))

    guard case .done(.saved) = await store.setFollow("bikes", agreed: true) else {
      return XCTFail("Expected the agreed follow to save")
    }

    XCTAssertEqual(store.follow(of: "bikes")?.isFollowing, true)
  }

  func testABrandFollowedFromTheListKeepsItsRowUntilTheListIsOpenedAgain() async {
    let api = BrandsAPIStub()
    let store = makeStore(api: api)
    store.followed.beginViewing()
    await store.followed.load()

    _ = await store.setFollow("bikes", agreed: true)

    XCTAssertEqual(store.followed.value?.more.map(\.id), ["bikes", "paper"])
    XCTAssertEqual(store.follow(of: "bikes")?.isFollowing, true)

    await store.followed.show()

    XCTAssertEqual(store.followed.value?.following.map(\.id), ["bikes"])
    XCTAssertEqual(store.followed.value?.more.map(\.id), ["paper"])
  }

  func testOpeningABrandsNewsTakesItsDotAndTodaysRowAway() async throws {
    let api = BrandsAPIStub(following: ["bikes"])
    let store = makeStore(api: api)
    store.news.beginViewing()
    await store.followed.load()
    await store.news.load()
    XCTAssertEqual(store.news.value?.id, "bikes")

    store.openNews("bikes")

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

  private func course(_ slug: String) -> BrandCourse {
    BrandCourse(
      id: slug, slug: slug, title: slug, line: slug, imageURL: nil, lessons: [slug],
      productName: slug)
  }

  private func makeStore(api: BrandsAPIStub) -> BrandsStore {
    BrandsStore(
      api: api, language: "en", cache: AppCache(session: .preview(account: .brandsTestAccount)))
  }
}

private actor BrandsAPIStub: BrandsAPIClient {
  private static let brands = ["bikes", "paper"].map {
    Brand(id: $0, slug: $0, name: $0, kind: .company)
  }

  /// The addresses looked up.
  private(set) var asked: [String] = []
  private var following: Set<Brand.ID>
  /// The courses in the profile, and what an address answers.
  private let held: [BrandCourse]
  private let linked: [String: BrandCourse]
  private var isOffline = false
  private var seen: Set<Brand.ID> = []

  init(
    following: Set<Brand.ID> = [], held: [BrandCourse] = [], linked: [String: BrandCourse] = [:]
  ) {
    self.following = following
    self.held = held
    self.linked = linked
  }

  func setIsOffline(_ isOffline: Bool) {
    self.isOffline = isOffline
  }

  func list(language: String, query: String?, cursor: String?) async throws -> BrandListPage {
    guard !isOffline else { throw APIError.network }

    return cursor == nil
      ? BrandListPage(brands: [Self.brands[0]], nextCursor: "2")
      : BrandListPage(brands: Self.brands)
  }

  func profile(slug: String, language: String) async throws -> BrandProfile {
    BrandProfile(
      brand: Self.brands[0], example: nil, productNames: [], shelves: [], firstCourses: held,
      courses: [])
  }

  func course(slug: String, brandSlug: String, language: String) async throws -> BrandCourse {
    asked.append(slug)
    guard !isOffline else { throw APIError.network }
    guard let course = linked[slug] else { throw APIError.notFound }
    return course
  }

  func jobs(slug: String) async throws -> [BrandJobSummary] { [] }

  func job(slug: String, brandSlug: String, language: String) async throws -> BrandJob {
    throw APIError.notFound
  }

  func followed(token: String, language: String) async throws -> FollowedBrands {
    FollowedBrands(
      following: Self.brands.filter { following.contains($0.id) }.map(followed),
      more: Self.brands.filter { !following.contains($0.id) }.map {
        FollowableBrand(brand: $0, productNames: [], needsAgreement: false)
      })
  }

  func news(token: String, language: String) async throws -> FollowedBrand? {
    Self.brands.first { following.contains($0.id) && !seen.contains($0.id) }.map(followed)
  }

  func follow(token: String, brandID: Brand.ID) async throws -> BrandFollow {
    BrandFollow(isFollowing: following.contains(brandID), needsAgreement: false)
  }

  func setFollow(token: String, brandID: Brand.ID, agreed: Bool) async throws -> FollowAnswer {
    guard agreed else { return .agreementNeeded }
    following.insert(brandID)
    return .saved
  }

  func unfollow(token: String, brandID: Brand.ID) async throws {
    following.remove(brandID)
  }

  func sharing(token: String) async throws -> [Brand] { [] }

  func stopSharing(token: String, brandID: Brand.ID) async throws {}

  func markNewsSeen(token: String, brandID: Brand.ID) async throws {
    seen.insert(brandID)
  }

  private func followed(_ brand: Brand) -> FollowedBrand {
    FollowedBrand(
      brand: brand, productNames: [], news: .init(title: "Fit the new rack", courseID: nil),
      isNew: !seen.contains(brand.id))
  }
}

extension CurrentAccount {
  fileprivate static let brandsTestAccount = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test", id: "brands-test-user", image: nil, name: "Learner",
      username: "learner"))
}
