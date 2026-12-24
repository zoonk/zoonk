import Foundation

public struct Brand: Equatable, Hashable, Identifiable, Sendable {
  public enum Kind: Hashable, Sendable {
    /// It runs its own page.
    case company
    /// Added after this version came out: a brand like any other, with nobody named as who made its
    /// page.
    case unrecognized
    /// Zoonk wrote courses about its products; the brand has no part in them.
    case zoonk
  }

  public let id: String
  public let slug: String
  public let name: String
  public let kind: Kind
  /// What the company offers, in the app's language.
  public let line: String?
  public let logoURL: URL?
  public let color: BrandColor?
  /// The website the company proved is its own, shown wherever a person decides to trust it, since
  /// a company writes its own name. Nil for a brand Zoonk wrote about, which proved nothing.
  public let domain: String?

  public init(
    id: String, slug: String, name: String, kind: Kind, line: String? = nil, logoURL: URL? = nil,
    color: BrandColor? = nil, domain: String? = nil
  ) {
    self.id = id
    self.slug = slug
    self.name = name
    self.kind = kind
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

public struct FollowedBrand: Equatable, Identifiable, Sendable {
  /// Its newest course or release.
  public struct News: Equatable, Sendable {
    public let title: String
    /// The course that teaches it; nil for a release without one.
    public let courseID: String?

    public init(title: String, courseID: String?) {
      self.title = title
      self.courseID = courseID
    }
  }

  public let brand: Brand
  public let productNames: [String]
  public let news: News?
  /// `news` came out after the follow, and the person hasn't opened it.
  public internal(set) var isNew: Bool

  public var id: Brand.ID { brand.id }

  public init(brand: Brand, productNames: [String], news: News?, isNew: Bool) {
    self.brand = brand
    self.productNames = productNames
    self.news = news
    self.isNew = isNew
  }
}

public struct FollowableBrand: Equatable, Identifiable, Sendable {
  public let brand: Brand
  public let productNames: [String]
  public internal(set) var follow: BrandFollow

  public var id: Brand.ID { brand.id }

  public init(brand: Brand, productNames: [String], needsAgreement: Bool) {
    self.brand = brand
    self.productNames = productNames
    follow = BrandFollow(isFollowing: false, needsAgreement: needsAgreement)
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
  /// The newest news first.
  public internal(set) var following: [FollowedBrand]
  /// The brands the person doesn't follow, companies that subscribe first.
  public internal(set) var more: [FollowableBrand]

  public init(following: [FollowedBrand], more: [FollowableBrand]) {
    self.following = following
    self.more = more
  }

  public var isEmpty: Bool { following.isEmpty && more.isEmpty }

  var brands: [Brand] { following.map(\.brand) + more.map(\.brand) }

  /// What each brand makes, for a search to find it by.
  public var productNames: [Brand.ID: [String]] {
    let named = following.map { ($0.id, $0.productNames) } + more.map { ($0.id, $0.productNames) }
    return Dictionary(named) { first, _ in first }
  }

  func follow(of id: Brand.ID) -> BrandFollow? {
    following.contains { $0.id == id }
      ? BrandFollow(isFollowing: true, needsAgreement: false)
      : more.first { $0.id == id }?.follow
  }
}

/// A course on a company's page.
public struct BrandCourse: Equatable, Identifiable, Sendable {
  public let id: String
  /// Its address on the company's page, which never changes.
  public let slug: String
  public let title: String
  public let line: String
  /// Nil while its picture is being drawn.
  public let imageURL: URL?
  /// The lessons it promises, in order.
  public let lessons: [String]
  public let productName: String

  public init(
    id: String, slug: String, title: String, line: String, imageURL: URL?, lessons: [String],
    productName: String
  ) {
    self.id = id
    self.slug = slug
    self.title = title
    self.line = line
    self.imageURL = imageURL
    self.lessons = lessons
    self.productName = productName
  }
}

/// A company's courses for one kind of customer.
public struct BrandShelf: Equatable, Identifiable, Sendable {
  /// How to use one product, its courses in the order someone needs them.
  public struct Guide: Equatable, Identifiable, Sendable {
    public let id: String
    public let productName: String
    public let courses: [BrandCourse]

    public init(id: String, productName: String, courses: [BrandCourse]) {
      self.id = id
      self.productName = productName
      self.courses = courses
    }
  }

  public let id: String
  /// Who the courses are for.
  public let title: String?
  public let courses: [BrandCourse]
  public let guides: [Guide]

  public init(id: String, title: String?, courses: [BrandCourse], guides: [Guide]) {
    self.id = id
    self.title = title
    self.courses = courses
    self.guides = guides
  }
}

public struct BrandProfile: Equatable, Sendable {
  /// A public course Zoonk wrote about something the brand makes.
  public struct Course: Equatable, Identifiable, Sendable {
    public let id: String
    public let title: String

    public init(id: String, title: String) {
      self.id = id
      self.title = title
    }
  }

  public let brand: Brand
  /// The rest of a sentence that starts with "I want to".
  public let example: String?
  public let productNames: [String]
  /// The company's own courses, in its page's order; empty before it has any, or a page in the
  /// app's language.
  public let shelves: [BrandShelf]
  /// The first courses of the products with too few for a guide of their own.
  public let firstCourses: [BrandCourse]
  public let courses: [Course]

  public init(
    brand: Brand, example: String?, productNames: [String], shelves: [BrandShelf],
    firstCourses: [BrandCourse], courses: [Course]
  ) {
    self.brand = brand
    self.example = example
    self.productNames = productNames
    self.shelves = shelves
    self.firstCourses = firstCourses
    self.courses = courses
  }

  /// Every course on the company's page.
  public var ownCourses: [BrandCourse] {
    shelves.flatMap { $0.courses + $0.guides.flatMap(\.courses) } + firstCourses
  }
}

/// What a course's address opens.
public enum BrandCourseOpening: Equatable, Sendable {
  /// The company's page, which also draws its own wait and failure: the course left it.
  case company
  case course(BrandCourse, Brand)
  case failed
  case loading
}

/// One of a company's jobs, as its list shows it.
public struct BrandJobSummary: Equatable, Identifiable, Sendable {
  public let id: String
  public let slug: String
  public let title: String
  /// Where the job is, as the company writes it.
  public let place: String?

  public init(id: String, slug: String, title: String, place: String?) {
    self.id = id
    self.slug = slug
    self.title = title
    self.place = place
  }
}

public struct BrandJob: Equatable, Sendable {
  public let slug: String
  public let title: String
  public let place: String?
  public let team: String?
  /// The company's own page to apply on.
  public let applyURL: URL?
  /// What the posting asks for; empty until it's been read in the app's language.
  public let asks: [String]
  /// False once the company closed it: the plans people started from it stay.
  public let isOpen: Bool
  /// Otherwise preparing for it takes the person's own subscription.
  public let isPaidByCompany: Bool

  public init(
    slug: String, title: String, place: String?, team: String?, applyURL: URL?, asks: [String],
    isOpen: Bool, isPaidByCompany: Bool
  ) {
    self.slug = slug
    self.title = title
    self.place = place
    self.team = team
    self.applyURL = applyURL
    self.asks = asks
    self.isOpen = isOpen
    self.isPaidByCompany = isPaidByCompany
  }
}
