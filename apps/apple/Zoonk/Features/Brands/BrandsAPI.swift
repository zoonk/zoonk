import Foundation

struct BrandsAPI: BrandsAPIClient {
  let clients: APIClientFactory

  func list(language: String, query: String?, cursor: String?) async throws -> BrandListPage {
    try await clients.perform(token: nil) { client in
      switch try await client.listBrands(
        query: .init(language: language, cursor: cursor, limit: 100, query: query))
      {
      case .ok(let response):
        let page = try response.body.json
        return BrandListPage(
          brands: page.data.map(Brand.init),
          nextCursor: page.pagination.hasMore ? page.pagination.nextCursor : nil)
      default: throw APIError.unavailable
      }
    }
  }

  func profile(slug: String, language: String) async throws -> BrandProfile {
    try await clients.perform(token: nil) { client in
      switch try await client.getBrand(
        path: .init(brandSlug: slug), query: .init(language: language))
      {
      case .ok(let response): return BrandProfile(try response.body.json)
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func course(slug: String, brandSlug: String, language: String) async throws -> BrandCourse {
    try await clients.perform(token: nil) { client in
      switch try await client.getBrandCourse(
        path: .init(brandSlug: brandSlug, courseSlug: slug), query: .init(language: language))
      {
      case .ok(let response): return BrandCourse(try response.body.json)
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func jobs(slug: String) async throws -> [BrandJobSummary] {
    try await clients.perform(token: nil) { client in
      switch try await client.listBrandOpenings(path: .init(brandSlug: slug)) {
      case .ok(let response):
        return try response.body.json.openings.map {
          BrandJobSummary($0)
        }
      case .notFound: return []
      default: throw APIError.unavailable
      }
    }
  }

  func job(slug: String, brandSlug: String, language: String) async throws -> BrandJob {
    try await clients.perform(token: nil) { client in
      switch try await client.getBrandOpening(
        path: .init(brandSlug: brandSlug, openingSlug: slug), query: .init(language: language))
      {
      case .ok(let response): return BrandJob(try response.body.json)
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func followed(token: String, language: String) async throws -> FollowedBrands {
    try await clients.perform(token: token) { client in
      switch try await client.listFollowedBrands(query: .init(language: language)) {
      case .ok(let response):
        let brands = try response.body.json
        return FollowedBrands(
          following: brands.following.map(FollowedBrand.init),
          more: brands.more.map {
            FollowableBrand(
              brand: Brand($0), productNames: $0.productNames, needsAgreement: $0.needsAgreement)
          })
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func news(token: String, language: String) async throws -> FollowedBrand? {
    try await clients.perform(token: token) { client in
      switch try await client.getFollowedBrandNews(query: .init(language: language)) {
      case .ok(let response): return try response.body.json.brand.map { FollowedBrand($0.value1) }
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func follow(token: String, brandID: Brand.ID) async throws -> BrandFollow {
    try await clients.perform(token: token) { client in
      switch try await client.getBrandFollow(path: .init(brandId: brandID)) {
      case .ok(let response):
        let follow = try response.body.json
        return BrandFollow(isFollowing: follow.following, needsAgreement: follow.needsAgreement)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func setFollow(token: String, brandID: Brand.ID, agreed: Bool) async throws -> FollowAnswer {
    try await clients.perform(token: token) { client in
      switch try await client.followBrand(
        path: .init(brandId: brandID), body: .json(.init(agreed: agreed ? true : nil)))
      {
      case .ok: return .saved
      case .conflict(let response)
      where try response.body.json.error.code == "AGREEMENT_NEEDED":
        return .agreementNeeded
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func unfollow(token: String, brandID: Brand.ID) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.unfollowBrand(path: .init(brandId: brandID)) {
      case .ok: return
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func sharing(token: String) async throws -> [Brand] {
    try await clients.perform(token: token) { client in
      switch try await client.listSharedCompanies() {
      case .ok(let response):
        return try response.body.json.companies.map { company in
          Brand(
            id: company.id, slug: "", name: company.name, kind: .company,
            logoURL: company.logo.flatMap(URL.init(string:)),
            color: company.color.flatMap(BrandColor.init(hex:)))
        }
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func stopSharing(token: String, brandID: Brand.ID) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.stopSharingWithCompany(path: .init(brandId: brandID)) {
      case .noContent: return
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func markNewsSeen(token: String, brandID: Brand.ID) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.createBrandNewsView(path: .init(brandId: brandID)) {
      case .noContent: return
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }
}

/// What every answer about a brand says of it.
private protocol BrandFields {
  var color: String? { get }
  var domain: String? { get }
  var id: String { get }
  var isClaimed: Bool { get }
  var line: String? { get }
  var logo: String? { get }
  var name: String { get }
  var slug: String { get }
}

extension Components.Schemas.BrandSummary: BrandFields {}
extension Components.Schemas.BrandProfile: BrandFields {}
extension Components.Schemas.FollowableBrand: BrandFields {}
extension Components.Schemas.FollowedBrand: BrandFields {}

extension Brand {
  fileprivate init(_ fields: some BrandFields) {
    self.init(
      id: fields.id, slug: fields.slug, name: fields.name,
      kind: fields.isClaimed ? .company : .zoonk, line: fields.line,
      logoURL: fields.logo.flatMap(URL.init(string:)),
      color: fields.color.flatMap(BrandColor.init(hex:)), domain: fields.domain)
  }
}

extension FollowedBrand {
  fileprivate init(_ followed: Components.Schemas.FollowedBrand) {
    self.init(
      brand: Brand(followed), productNames: followed.productNames,
      news: followed.news.map { News(title: $0.value1.title, courseID: $0.value1.courseId) },
      isNew: followed.isNew)
  }
}

extension BrandProfile {
  /// Fewer than this and a product's how-to courses share one place with the others', as on main.
  private static let ownListCourses = 3

  fileprivate init(_ profile: Components.Schemas.BrandProfile) {
    let own = profile.allCourses.filter { !$0.byZoonk }
    let ideas = own.filter { !$0.isHowTo }
    let guides = BrandShelf.guides(own.filter(\.isHowTo))

    let topics = profile.topics.map { topic in
      BrandShelf(
        id: topic.id, title: topic.name,
        courses: ideas.filter { $0.topicId == topic.id }.map(BrandCourse.init), guides: [])
    }

    let others = BrandShelf(
      id: "others", title: nil,
      courses: ideas.filter { $0.topicId == nil }.map(BrandCourse.init),
      guides: guides.filter { $0.courses.count >= Self.ownListCourses })

    self.init(
      brand: Brand(profile), productNames: profile.products.map(\.name),
      shelves: (topics + [others]).filter { !$0.courses.isEmpty || !$0.guides.isEmpty },
      firstCourses: guides.filter { $0.courses.count < Self.ownListCourses }.flatMap(\.courses),
      courses: profile.allCourses.filter(\.byZoonk).map { Course(id: $0.id, title: $0.title) })
  }
}

extension BrandShelf {
  /// Each product's courses, which come one product after another.
  fileprivate static func guides(_ courses: [Components.Schemas.BrandCourse]) -> [Guide] {
    courses.map(\.product.id).reduce(into: [String]()) { ids, id in
      if ids.last != id { ids.append(id) }
    }
    .compactMap { id in
      let group = courses.filter { $0.product.id == id }
      return group.first.map {
        Guide(id: id, productName: $0.product.name, courses: group.map(BrandCourse.init))
      }
    }
  }
}

extension BrandCourse {
  fileprivate init(_ course: Components.Schemas.BrandCourse) {
    self.init(
      id: course.id, slug: course.slug, title: course.title, line: course.line,
      imageURL: course.imageUrl.flatMap(URL.init(string:)), lessons: course.lessons,
      productName: course.product.name)
  }
}

extension BrandJobSummary {
  fileprivate init(_ opening: Components.Schemas.BrandOpeningSummary) {
    let places = opening.places.compactMap(\.place)

    self.init(
      id: opening.id, slug: opening.slug, title: opening.title,
      place: places.isEmpty ? nil : places.joined(separator: " · "))
  }
}

extension BrandJob {
  init(_ opening: Components.Schemas.BrandOpening) {
    func lines(_ kind: Components.Schemas.BrandOpeningSection.KindPayload) -> [String] {
      opening.sections.first { $0.kind == kind }?.lines.map(\.text) ?? []
    }

    self.init(
      slug: opening.slug, title: opening.title, place: opening.place, team: opening.team,
      applyURL: URL(string: opening.applyUrl),
      work: lines(.does), asks: lines(.asks),
      isOpen: opening.isOpen,
      isPaidByCompany: opening.isPaidByCompany)
  }
}

/// The open job someone named in their goal, with the company it's at.
struct NamedJob {
  let company: Brand
  let job: BrandJob

  init(_ named: Components.Schemas.NamedOpening) {
    let company = named.company
    self.company = Brand(
      id: company.slug, slug: company.slug, name: company.name, kind: .company,
      logoURL: company.logo.flatMap(URL.init(string:)),
      color: company.color.flatMap(BrandColor.init(hex:)), domain: company.domain)
    job = BrandJob(named.opening)
  }
}
