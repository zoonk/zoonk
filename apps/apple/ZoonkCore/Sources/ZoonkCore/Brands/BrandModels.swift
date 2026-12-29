import Foundation

public struct Brand: Equatable, Hashable, Identifiable, Sendable {
  public enum Kind: Hashable, Sendable {
    /// It runs its own page.
    case company
    /// Zoonk wrote courses about its products; the brand has no part in them.
    case zoonk
  }

  public let id: String
  public let slug: String
  public let name: String
  public let kind: Kind
  public let isVerified: Bool
  /// What the company offers, in the app's language.
  public let line: String?
  public let logoURL: URL?
  public let color: BrandColor?
  /// Its website. A company proved it's its own, so it's shown wherever a person decides to trust it,
  /// since a company writes its own name.
  public let domain: String?

  public init(
    id: String, slug: String, name: String, kind: Kind, isVerified: Bool = false,
    line: String? = nil, logoURL: URL? = nil,
    color: BrandColor? = nil, domain: String? = nil
  ) {
    self.id = id
    self.slug = slug
    self.name = name
    self.kind = kind
    self.isVerified = isVerified
    self.line = line
    self.logoURL = logoURL
    self.color = color
    self.domain = domain
  }

  /// What stands in for a logo it doesn't have, as main's `CompanyMark` draws it.
  public var initials: String {
    name.split { $0.isWhitespace || "-_/".contains($0) }
      .compactMap { word in word.first { $0.isLetter || $0.isNumber } }
      .prefix(2)
      .map { $0.uppercased() }
      .joined()
  }
}

/// The brands anyone can open, a page at a time.
public struct BrandListPage: Equatable, Sendable {
  public var brands: [Brand]
  /// Nil on the last page.
  public var nextCursor: String?

  public init(brands: [Brand], nextCursor: String? = nil) {
    self.brands = brands
    self.nextCursor = nextCursor
  }
}

/// A company's own color, as `#rrggbb`.
public struct BrandColor: Equatable, Hashable, Sendable {
  public let red: Double
  public let green: Double
  public let blue: Double

  public init?(hex: String) {
    let digits = hex.dropFirst()

    guard hex.first == "#", digits.count == 6, let value = UInt32(digits, radix: 16) else {
      return nil
    }

    red = Double(value >> 16 & 0xFF) / 255
    green = Double(value >> 8 & 0xFF) / 255
    blue = Double(value & 0xFF) / 255
  }

  /// Black letters on a light color, white on the rest: main's cut, at OKLab's lightness 0.71.
  public var takesBlackInk: Bool {
    let (red, green, blue) = (linear(red), linear(green), linear(blue))
    let long = cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue)
    let medium = cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue)
    let short = cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue)
    return 0.2104542553 * long + 0.7936177850 * medium - 0.0040720468 * short > 0.71
  }

  private func linear(_ channel: Double) -> Double {
    channel <= 0.04045 ? channel / 12.92 : pow((channel + 0.055) / 1.055, 2.4)
  }
}

public enum FollowTarget: Hashable, Sendable {
  case brand(String)
  case product(String)
}

public struct FollowedBrand: Equatable, Identifiable, Sendable {
  public struct News: Equatable, Sendable {
    public let title: String
    public let courseID: String?
    public let openingSlug: String?
    public init(title: String, courseID: String?, openingSlug: String? = nil) {
      self.title = title
      self.courseID = courseID
      self.openingSlug = openingSlug
    }
  }

  public let brand: Brand
  public let product: ProductSummary?
  public let productNames: [String]
  public let news: News?
  public internal(set) var isNew: Bool
  public var id: FollowTarget { product.map { .product($0.id) } ?? .brand(brand.id) }

  public init(
    brand: Brand, product: ProductSummary? = nil, productNames: [String], news: News?, isNew: Bool
  ) {
    self.brand = brand
    self.product = product
    self.productNames = productNames
    self.news = news
    self.isNew = isNew
  }
}

public struct BrandFollow: Equatable, Sendable {
  public internal(set) var isFollowing: Bool
  /// Following shares the person's name and email with the company, which they haven't accepted yet.
  public internal(set) var needsAgreement: Bool

  public init(isFollowing: Bool, needsAgreement: Bool) {
    self.isFollowing = isFollowing
    self.needsAgreement = needsAgreement
  }
}

public struct FollowedBrands: Equatable, Sendable {
  public internal(set) var following: [FollowedBrand]
  public let all: [Brand]
  public let productNames: [Brand.ID: [String]]

  public init(following: [FollowedBrand], others: [(brand: Brand, products: [String])]) {
    self.following = following
    let brands = following.filter { $0.product == nil }
    all = (brands.map(\.brand) + others.map(\.brand)).sorted { a, b in
      if a.isVerified != b.isVerified { return a.isVerified }
      if a.kind != b.kind { return a.kind == .company }
      return a.name.localizedCaseInsensitiveCompare(b.name) == .orderedAscending
    }
    productNames = Dictionary(
      brands.map { ($0.brand.id, $0.productNames) } + others.map { ($0.brand.id, $0.products) },
      uniquingKeysWith: { first, _ in first })
  }
}
public struct BrandCourse: Equatable, Identifiable, Sendable {
  public let id: String
  public let slug: String
  public let title: String
  public let line: String
  public let imageURL: URL?
  public let lessons: [String]
  public let lessonCount: Int?
  public let productID: String
  public let productName: String
  public let topicID: String?
  public let isHowTo: Bool
  public let byZoonk: Bool
  public init(
    id: String, slug: String, title: String, line: String, imageURL: URL?, lessons: [String],
    lessonCount: Int?, productID: String, productName: String, topicID: String?, isHowTo: Bool,
    byZoonk: Bool
  ) {
    self.id = id
    self.slug = slug
    self.title = title
    self.line = line
    self.imageURL = imageURL
    self.lessons = lessons
    self.lessonCount = lessonCount
    self.productID = productID
    self.productName = productName
    self.topicID = topicID
    self.isHowTo = isHowTo
    self.byZoonk = byZoonk
  }

}
public struct BrandTopic: Equatable, Identifiable, Sendable {
  public let id: String
  public let name: String
  public init(id: String, name: String) {
    self.id = id
    self.name = name
  }

}
public struct ProductSummary: Equatable, Identifiable, Sendable {
  public let id: String
  public let slug: String
  public let name: String
  public let line: String?
  public let imageURL: URL?
  public init(id: String, slug: String, name: String, line: String?, imageURL: URL?) {
    self.id = id
    self.slug = slug
    self.name = name
    self.line = line
    self.imageURL = imageURL
  }

}
public struct ProductUse: Equatable, Identifiable, Sendable {
  public let id: String
  public let title: String
  public let line: String?
  public let courses: [BrandCourse]
  public init(id: String, title: String, line: String?, courses: [BrandCourse]) {
    self.id = id
    self.title = title
    self.line = line
    self.courses = courses
  }

}
public struct ProductUpdate: Equatable, Identifiable, Sendable {
  public let id: String
  public let title: String
  public let publishedAt: Date
  public let isMonthOnly: Bool
  public let courseID: String?
  public init(id: String, title: String, publishedAt: Date, isMonthOnly: Bool, courseID: String?) {
    self.id = id
    self.title = title
    self.publishedAt = publishedAt
    self.isMonthOnly = isMonthOnly
    self.courseID = courseID
  }

}
public struct BrandProduct: Equatable, Sendable {
  public let summary: ProductSummary
  public let brand: Brand
  public let website: URL?
  public let helpURL: URL?
  public let about: String?
  public let uses: [ProductUse]
  public let more: [BrandCourse]
  public let howTo: [BrandCourse]
  public let updates: [ProductUpdate]
  public init(
    summary: ProductSummary, brand: Brand, website: URL?, helpURL: URL?, about: String?,
    uses: [ProductUse], more: [BrandCourse], howTo: [BrandCourse], updates: [ProductUpdate]
  ) {
    self.summary = summary
    self.brand = brand
    self.website = website
    self.helpURL = helpURL
    self.about = about
    self.uses = uses
    self.more = more
    self.howTo = howTo
    self.updates = updates
  }

}
public struct BrandProfile: Equatable, Sendable {
  public let brand: Brand
  public let site: URL?
  public let links: [URL]
  public let products: [ProductSummary]
  public let finder: BrandCourseFinder
  public let hasJobs: Bool
  public init(
    brand: Brand, site: URL?, links: [URL], products: [ProductSummary], finder: BrandCourseFinder,
    hasJobs: Bool
  ) {
    self.brand = brand
    self.site = site
    self.links = links
    self.products = products
    self.finder = finder
    self.hasJobs = hasJobs
  }

}

public enum BrandCourseOpening: Equatable, Sendable {
  /// The company's page, which also draws its own wait and failure: the course left it.
  case company
  case course(BrandCourse, Brand)
  case failed
  case loading
}

public struct BrandJobSummary: Equatable, Identifiable, Sendable {
  public let id: String
  public let slug: String
  public let title: String
  public let places: [String]
  public let team: String?
  public let productIDs: [String]
  public init(
    id: String, slug: String, title: String, places: [String], team: String?, productIDs: [String]
  ) {
    self.id = id
    self.slug = slug
    self.title = title
    self.places = places
    self.team = team
    self.productIDs = productIDs
  }

}
public struct JobPlace: Equatable, Identifiable, Sendable {
  public let slug: String
  public let place: String?
  public let applyURL: URL?
  public init(slug: String, place: String?, applyURL: URL?) {
    self.slug = slug
    self.place = place
    self.applyURL = applyURL
  }
  public var id: String { slug }
}
public struct JobLine: Equatable, Identifiable, Sendable {
  public let id: String
  public let text: String
  public let lessons: Int
  public let isListItem: Bool
  public init(id: String, text: String, lessons: Int, isListItem: Bool) {
    self.isListItem = isListItem
    self.id = id
    self.text = text
    self.lessons = lessons
  }

}
public struct JobSection: Equatable, Identifiable, Sendable {
  public let kind: Kind
  public let lines: [JobLine]
  public init(kind: Kind, lines: [JobLine]) {
    self.kind = kind
    self.lines = lines
  }
  public enum Kind: String, Sendable { case about, does, asks, plus, offers, steps, company }
  public var id: Kind { kind }
}
public struct JobPay: Equatable, Sendable {
  public let currency: String?
  public let minimum: Double?
  public let maximum: Double?
  public let period: Period?
  public let words: String?
  public init(
    currency: String?, minimum: Double?, maximum: Double?, period: Period?, words: String?
  ) {
    self.currency = currency
    self.minimum = minimum
    self.maximum = maximum
    self.period = period
    self.words = words
  }
  public enum Period: String, Sendable { case hour, month, year }
}
public struct BrandJob: Equatable, Identifiable, Sendable {
  public let id: String
  public let slug: String
  public let title: String
  public let places: [JobPlace]
  public let applyURL: URL?
  public let sections: [JobSection]
  public let language: String?
  public let writtenIn: String?
  public let workMode: WorkMode?
  public let employment: Employment?
  public let pay: JobPay?
  public let isOpen: Bool
  public let isPaidByCompany: Bool
  /// False for a company that doesn't subscribe, since it sees nobody.
  public let isSharedWithCompany: Bool
  public init(
    id: String, slug: String, title: String, places: [JobPlace], applyURL: URL?,
    sections: [JobSection], language: String?, writtenIn: String?, workMode: WorkMode?,
    employment: Employment?, pay: JobPay?, isOpen: Bool, isPaidByCompany: Bool,
    isSharedWithCompany: Bool
  ) {
    self.id = id
    self.slug = slug
    self.title = title
    self.places = places
    self.applyURL = applyURL
    self.sections = sections
    self.language = language
    self.writtenIn = writtenIn
    self.workMode = workMode
    self.employment = employment
    self.pay = pay
    self.isOpen = isOpen
    self.isPaidByCompany = isPaidByCompany
    self.isSharedWithCompany = isSharedWithCompany
  }
  public enum WorkMode: String, Sendable { case hybrid, onSite, remote }
  public enum Employment: String, Sendable {
    case contract, fullTime, internship, partTime, temporary
  }
}
