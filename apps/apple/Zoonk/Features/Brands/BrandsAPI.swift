import CoreGraphics
import Foundation

struct BrandsAPI: BrandsAPIClient {
  let clients: APIClientFactory

  func list(
    language: String, query: String?, cursor: String?, limit: Int
  ) async throws -> BrandListPage {
    try await clients.perform(token: nil) { client in
      switch try await client.listBrands(
        query: .init(language: language, cursor: cursor, limit: limit, query: query))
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

  func product(slug: String, brandSlug: String, language: String) async throws -> BrandProduct {
    try await clients.perform(token: nil) { client in
      switch try await client.getBrandProduct(
        path: .init(brandSlug: brandSlug, productSlug: slug), query: .init(language: language))
      {
      case .ok(let response): return BrandProduct(try response.body.json)
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func knownLines(token: String, openingID: String) async throws -> Set<String> {
    try await clients.perform(token: token) { client in
      switch try await client.getKnownOpeningLines(path: .init(openingId: openingID)) {
      case .ok(let response): return Set(try response.body.json.lineIds)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func lesson(at place: CompanyLessonPlace, language: String) async throws -> CompanyLesson {
    try await clients.perform(token: nil) { client in
      switch try await client.getCompanyLesson(
        path: .init(brandSlug: place.brandSlug, courseSlug: place.courseSlug),
        query: .init(language: language, lesson: place.lessonSlug))
      {
      case .ok(let response): return CompanyLesson(try response.body.json)
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func course(slug: String, brandSlug: String, language: String) async throws -> CompanyCourse {
    try await clients.perform(token: nil) { client in
      switch try await client.getCompanyCourse(
        path: .init(brandSlug: brandSlug, courseSlug: slug), query: .init(language: language))
      {
      case .ok(let response): return CompanyCourse(try response.body.json.course)
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func lessonWords(slug: String, language: String) async throws -> CompanyLessonWords {
    try await clients.perform(token: nil) { client in
      switch try await client.listCompanyLessonWords(
        path: .init(brandSlug: slug), query: .init(language: language))
      {
      case .ok(let response):
        return CompanyLessonWords(
          Dictionary(
            try response.body.json.lessons.map {
              ($0.id, .init(lines: $0.lines, words: $0.words, code: $0.code))
            },
            uniquingKeysWith: { first, _ in first }))
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func count(
    _ moment: CompanyLessonVisit.Moment, lessonID: String, brandSlug: String, token: String?
  ) async throws {
    let time = await BackgroundTime("Lesson visit")
    defer { Task { await time.end() } }

    _ = try await clients.perform(token: token) { client in
      try await client.countLessonVisit(
        path: .init(brandSlug: brandSlug, lessonId: lessonID),
        body: .json(
          .init(
            finished: moment.finished ? true : nil, opened: moment.opened ? true : nil,
            reached: moment.reached.isEmpty ? nil : moment.reached,
            wentOn: moment.wentOn ? true : nil)))
    }
  }

  func ask(_ words: String, brandSlug: String, language: String) async throws {
    try await clients.perform(token: nil) { client in
      switch try await client.askCompany(
        path: .init(brandSlug: brandSlug), body: .json(.init(language: language, words: words)))
      {
      case .noContent: return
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
          BrandJobSummary(
            id: $0.id, slug: $0.slug, title: $0.title, places: $0.places.compactMap(\.place),
            team: $0.team, productIDs: $0.productIds)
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
          following: brands.following.map(FollowedBrand.init)
            + brands.products.map(FollowedBrand.init),
          others: brands.more.map { (Brand($0), $0.productNames) })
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

  func follow(token: String, target: FollowTarget) async throws -> BrandFollow {
    try await clients.perform(token: token) { client in
      // copied-on-purpose: each operation answers with types of its own.
      switch target {
      case .brand(let id):
        switch try await client.getBrandFollow(path: .init(brandId: id)) {
        case .ok(let response):
          let follow = try response.body.json
          return BrandFollow(isFollowing: follow.following, needsAgreement: follow.needsAgreement)
        case .unauthorized: throw APIError.unauthorized
        case .notFound: throw APIError.notFound
        default: throw APIError.unavailable
        }
      case .product(let id):
        switch try await client.getProductFollow(path: .init(productId: id)) {
        case .ok(let response):
          let follow = try response.body.json
          return BrandFollow(isFollowing: follow.following, needsAgreement: follow.needsAgreement)
        case .unauthorized: throw APIError.unauthorized
        case .notFound: throw APIError.notFound
        default: throw APIError.unavailable
        }
      }
    }
  }

  func setFollow(token: String, target: FollowTarget, agreed: Bool) async throws -> FollowAnswer {
    try await clients.perform(token: token) { client in
      // copied-on-purpose: each operation answers with types of its own.
      switch target {
      case .brand(let id):
        switch try await client.followBrand(
          path: .init(brandId: id), body: .json(.init(agreed: agreed ? true : nil)))
        {
        case .ok: return .saved
        case .conflict(let response)
        where try response.body.json.error.code == "AGREEMENT_NEEDED":
          return .agreementNeeded
        case .unauthorized: throw APIError.unauthorized
        case .notFound: throw APIError.notFound
        default: throw APIError.unavailable
        }
      case .product(let id):
        switch try await client.followProduct(
          path: .init(productId: id), body: .json(.init(agreed: agreed ? true : nil)))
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
  }

  func unfollow(token: String, target: FollowTarget) async throws {
    try await clients.perform(token: token) { client in
      switch target {
      case .brand(let id):
        switch try await client.unfollowBrand(path: .init(brandId: id)) {
        case .ok: return
        case .unauthorized: throw APIError.unauthorized
        case .notFound: throw APIError.notFound
        default: throw APIError.unavailable
        }
      case .product(let id):
        switch try await client.unfollowProduct(path: .init(productId: id)) {
        case .ok: return
        case .unauthorized: throw APIError.unauthorized
        case .notFound: throw APIError.notFound
        default: throw APIError.unavailable
        }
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

  func markNewsSeen(token: String, target: FollowTarget) async throws {
    try await clients.perform(token: token) { client in
      switch target {
      case .brand(let id):
        switch try await client.createBrandNewsView(path: .init(brandId: id)) {
        case .noContent: return
        case .unauthorized: throw APIError.unauthorized
        case .notFound: throw APIError.notFound
        default: throw APIError.unavailable
        }
      case .product(let id):
        switch try await client.createProductNewsView(path: .init(productId: id)) {
        case .noContent: return
        case .unauthorized: throw APIError.unauthorized
        case .notFound: throw APIError.notFound
        default: throw APIError.unavailable
        }
      }
    }
  }
}

/// What every answer about a brand says of it.
private protocol BrandFields {
  var color: String? { get }
  var domain: String? { get }
  var id: String { get }
  var isVerified: Bool { get }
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
      kind: fields.isClaimed ? .company : .zoonk, isVerified: fields.isVerified, line: fields.line,
      logoURL: fields.logo.flatMap(URL.init(string:)),
      color: fields.color.flatMap(BrandColor.init(hex:)), domain: fields.domain)
  }
}

extension FollowedBrand.News {
  fileprivate init(_ item: Components.Schemas.BrandNews) {
    self.init(
      title: item.title, courseID: item.courseId, openingSlug: item.openingSlug,
      lessonSlug: item.lessonSlug)
  }
}
extension FollowedBrand {
  fileprivate init(_ followed: Components.Schemas.FollowedBrand) {
    self.init(
      brand: Brand(followed), productNames: followed.productNames,
      news: followed.news.map { News($0.value1) }, isNew: followed.isNew)
  }
  fileprivate init(_ product: Components.Schemas.FollowedProduct) {
    self.init(
      brand: Brand(product.brand), product: ProductSummary(product), productNames: [product.name],
      news: product.news.map { News($0.value1) }, isNew: product.isNew)
  }
}

private protocol ProductFields {
  var id: String { get }
  var slug: String { get }
  var name: String { get }
  var imageUrl: String? { get }
  var line: String? { get }
}
extension Components.Schemas.BrandProduct: ProductFields {}
extension Components.Schemas.BrandProductSummary: ProductFields {}
extension Components.Schemas.FollowedProduct: ProductFields {}
extension ProductSummary {
  fileprivate init(_ product: some ProductFields) {
    self.init(
      id: product.id, slug: product.slug, name: product.name, line: product.line,
      imageURL: product.imageUrl.flatMap(URL.init(string:)))
  }
}

extension BrandProfile {
  fileprivate init(_ profile: Components.Schemas.BrandProfile) {
    self.init(
      brand: Brand(profile), site: profile.url.flatMap(URL.init(string:)),
      links: profile.links.compactMap(URL.init(string:)),
      products: profile.products.map(ProductSummary.init),
      finder: BrandFinder(
        lessons: profile.companyCourses.map(CompanyCourse.init),
        courses: profile.allCourses.map(BrandCourse.init),
        topics: profile.topics.map { BrandTopic(id: $0.id, name: $0.name) }),
      hasJobs: profile.hasJobs)
  }
}

extension BrandProduct {
  fileprivate init(_ product: Components.Schemas.BrandProduct) {
    self.init(
      summary: ProductSummary(product), brand: Brand(product.brand),
      website: URL(string: product.website), helpURL: product.helpUrl.flatMap(URL.init(string:)),
      finder: BrandFinder(
        lessons: product.companyCourses.map(CompanyCourse.init),
        courses: product.courses.map(BrandCourse.init), topics: []),
      updates: product.updates.map {
        ProductUpdate(
          id: $0.id, title: $0.title, publishedAt: $0.publishedAt, isMonthOnly: $0.isMonthOnly,
          courseID: $0.courseId)
      })
  }
}

extension BrandCourse {
  fileprivate init(_ course: Components.Schemas.BrandCourse) {
    self.init(
      id: course.id, title: course.title, line: course.line,
      imageURL: course.imageUrl.flatMap(URL.init(string:)), lessonCount: course.lessonCount,
      productID: course.product.id, productName: course.product.name, topicID: course.topicId)
  }
}

extension CompanyCourse {
  fileprivate init(_ course: Components.Schemas.CompanyCourse) {
    self.init(
      id: course.id, slug: course.slug, title: course.title, line: course.line,
      needs: course.needs, minutes: course.minutes,
      opening: course.opening.flatMap { Opening($0.value1) }, cover: Cover(course.cover),
      language: course.language,
      chapters: course.chapters.map { chapter in
        Chapter(
          id: chapter.id, title: chapter.title,
          lessons: chapter.lessons.map { Lesson(id: $0.id, slug: $0.slug, title: $0.title) })
      }, productID: course.product.id, productName: course.product.name, topicID: course.topicId)
  }
}

extension CompanyCourse.Opening {
  fileprivate init?(_ opening: Components.Schemas.CourseOpening) {
    guard let picture = CompanyCourse.Picture(opening.picture) else { return nil }
    self.init(
      picture: picture,
      video: opening.video.flatMap { URL(string: $0.url) }.map(ProductVideo.init(url:)))
  }
}

extension CompanyCourse.Cover {
  fileprivate init?(_ cover: Components.Schemas.LessonCover) {
    if let line = cover.icon {
      self = .icon(line)
    } else if let picture = cover.picture.flatMap({ CompanyCourse.Picture($0.value1) }) {
      self = .picture(picture)
    } else {
      return nil
    }
  }
}

extension CompanyCourse.Picture {
  fileprivate init?(_ picture: Components.Schemas.CoverPicture) {
    guard let url = URL(string: picture.url) else { return nil }
    self.init(
      url: url,
      size: picture.width.flatMap { width in
        picture.height.map { CGSize(width: width, height: $0) }
      },
      frame: picture.frame.map {
        PictureArea(x: $0.x, y: $0.y, width: $0.width, height: $0.height)
      } ?? .whole)
  }
}

extension CompanyLesson {
  fileprivate init(_ page: Components.Schemas.CompanyLesson) {
    let course = CompanyCourse(page.course)

    self.init(
      id: page.lesson.id, title: course.isCourse ? page.lesson.title : course.title,
      steps: page.lesson.steps, brand: Brand(page.brand), course: course,
      next: page.next.map { next in
        let next = next.value1
        return Next(
          at: CompanyLessonPlace(
            brandSlug: page.brand.slug, courseSlug: next.courseSlug, lessonSlug: next.lessonSlug),
          title: next.title)
      })
  }
}

extension BrandJob {
  init(_ opening: Components.Schemas.BrandOpening) {
    self.init(
      id: opening.id, slug: opening.slug, title: opening.title,
      places: opening.places.map {
        JobPlace(slug: $0.slug, place: $0.place, applyURL: URL(string: $0.applyUrl))
      }, applyURL: URL(string: opening.applyUrl),
      sections: opening.sections.compactMap { section in
        guard let kind = JobSection.Kind(rawValue: section.kind.rawValue) else { return nil }
        return JobSection(
          kind: kind,
          lines: section.lines.map {
            JobLine(id: $0.id, text: $0.text, lessons: $0.lessons, isListItem: $0.isListItem)
          })
      }, language: opening.language, writtenIn: opening.writtenIn,
      workMode: opening.workMode.flatMap { WorkMode(rawValue: $0.rawValue) },
      employment: opening.employment.flatMap { Employment(rawValue: $0.rawValue) },
      pay: opening.pay.map {
        let pay = $0.value1
        return JobPay(
          currency: pay.currency, minimum: pay.min, maximum: pay.max,
          period: pay.period.flatMap { JobPay.Period(rawValue: $0.rawValue) }, words: pay.words)
      }, isOpen: opening.isOpen, isPaidByCompany: opening.isPaidByCompany,
      isSharedWithCompany: opening.isSharedWithCompany)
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
