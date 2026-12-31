import CoreGraphics
import Foundation

public struct CompanyCourse: Equatable, Identifiable, Sendable {
  public enum Cover: Equatable, Sendable {
    /// A thin icon: the path of its line, on a 24 by 24 grid.
    case icon(String)
    /// The lesson's own photo.
    case picture(Picture)
  }

  public struct Picture: Equatable, Sendable {
    public let url: URL
    /// The whole picture's, in pixels; nil when it isn't known.
    public let size: CGSize?
    public let frame: PictureArea

    public init(url: URL, size: CGSize?, frame: PictureArea) {
      self.url = url
      self.size = size
      self.frame = frame
    }
  }

  public struct Lesson: Equatable, Identifiable, Sendable {
    public let id: String
    public let title: String

    public init(id: String, title: String) {
      self.id = id
      self.title = title
    }
  }

  public let id: String
  public let slug: String
  public let title: String
  public let cover: Cover?
  /// What it's written in, which can be another language than the page's.
  public let language: String
  /// One as a rule: only what's learned in order has more.
  public let lessons: [Lesson]
  public let productID: String
  public let productName: String
  public let topicID: String?
  public let words: String

  public init(
    id: String, slug: String, title: String, cover: Cover?, language: String, lessons: [Lesson],
    productID: String, productName: String, topicID: String?, words: String
  ) {
    self.id = id
    self.slug = slug
    self.title = title
    self.cover = cover
    self.language = language
    self.lessons = lessons
    self.productID = productID
    self.productName = productName
    self.topicID = topicID
    self.words = words
  }

  public var isSeries: Bool { lessons.count > 1 }

  public var hasPhoto: Bool {
    if case .picture = cover { true } else { false }
  }
}

/// A lesson's address: its course on a company's page and its place there, from 1.
public struct CompanyLessonPlace: Hashable, Sendable {
  public let brandSlug: String
  public let courseSlug: String
  public let place: Int

  public init(brandSlug: String, courseSlug: String, place: Int = 1) {
    self.brandSlug = brandSlug
    self.courseSlug = courseSlug
    self.place = place
  }
}

public struct CompanyLesson: Equatable, Sendable {
  public struct Next: Equatable, Sendable {
    public let at: CompanyLessonPlace
    public let title: String

    public init(at: CompanyLessonPlace, title: String) {
      self.at = at
      self.title = title
    }
  }

  public let id: String
  public let title: String
  public let steps: [LessonStep]
  public let brand: Brand
  public let course: CompanyCourse
  public let next: Next?

  public init(
    id: String, title: String, steps: [LessonStep], brand: Brand, course: CompanyCourse,
    next: Next?
  ) {
    self.id = id
    self.title = title
    self.steps = steps
    self.brand = brand
    self.course = course
    self.next = next
  }
}

public enum CompanyCourseOpening: Equatable, Sendable {
  case failed
  case gone
  case lesson
  case loading
  case series(CompanyCourse)
}
