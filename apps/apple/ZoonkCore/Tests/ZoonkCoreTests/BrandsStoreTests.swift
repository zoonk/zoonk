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

  private func makeStore(api: BrandsAPIStub) -> BrandsStore {
    BrandsStore(
      api: api, language: "en", cache: AppCache(session: .preview(account: .brandsTestAccount)))
  }
}

private actor BrandsAPIStub: BrandsAPIClient {
  private static let brands = ["bikes", "paper"].map {
    Brand(id: $0, slug: $0, name: $0, kind: .company)
  }

  private var following: Set<Brand.ID>
  private var isOffline = false
  private var seen: Set<Brand.ID> = []

  init(following: Set<Brand.ID> = []) {
    self.following = following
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
    throw APIError.notFound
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
