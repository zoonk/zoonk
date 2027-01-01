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

  /// What its first lesson opens with: what people make in it, or who teaches it.
  public struct Opening: Equatable, Sendable {
    public let picture: Picture
    public let video: ProductVideo?

    public init(picture: Picture, video: ProductVideo?) {
      self.picture = picture
      self.video = video
    }
  }

  public struct Lesson: Equatable, Identifiable, Sendable {
    public let id: String
    /// Its address within its course.
    public let slug: String
    public let title: String

    public init(id: String, slug: String, title: String) {
      self.id = id
      self.slug = slug
      self.title = title
    }
  }

  public struct Chapter: Equatable, Identifiable, Sendable {
    public let id: String
    public let title: String
    public let lessons: [Lesson]

    public init(id: String, title: String, lessons: [Lesson]) {
      self.id = id
      self.title = title
      self.lessons = lessons
    }
  }

  public let id: String
  public let slug: String
  public let title: String
  /// What someone has by the end of a course; nil for a lesson by itself.
  public let line: String?
  /// What someone needs before a course.
  public let needs: String?
  /// About how long all of it takes, doing each step.
  public let minutes: Int
  /// Nil when its first lesson opens on words or code.
  public let opening: Opening?
  public let cover: Cover?
  /// What it's written in, which can be another language than the page's.
  public let language: String
  /// In order. A lesson by itself is a course of one.
  public let chapters: [Chapter]
  public let productID: String
  public let productName: String
  public let topicID: String?

  public init(
    id: String, slug: String, title: String, line: String?, needs: String? = nil,
    minutes: Int = 1, opening: Opening? = nil, cover: Cover?, language: String,
    chapters: [Chapter], productID: String, productName: String, topicID: String?
  ) {
    self.id = id
    self.slug = slug
    self.title = title
    self.line = line
    self.needs = needs
    self.minutes = minutes
    self.opening = opening
    self.cover = cover
    self.language = language
    self.chapters = chapters
    self.productID = productID
    self.productName = productName
    self.topicID = topicID
  }

  public var lessons: [Lesson] { chapters.flatMap(\.lessons) }

  /// A course has a page of its own; a lesson by itself plays at once.
  public var isCourse: Bool { lessons.count > 1 }

  public var hasPhoto: Bool {
    if case .picture = cover { true } else { false }
  }

  /// A longer one is for the course's own page.
  private static let shortNeed = 32

  /// Someone tells by it whether the course is for them, such as "No code needed".
  public var shortNeed: String? {
    needs.flatMap { $0.count <= Self.shortNeed ? $0 : nil }
  }

  /// The lesson before one, itself and two after it: enough to say where in the course it is.
  public func lessons(around lessonID: String) -> ArraySlice<Lesson> {
    let lessons = lessons
    guard let place = lessons.firstIndex(where: { $0.id == lessonID }) else { return [] }
    return lessons[max(0, place - 1)..<min(lessons.count, place + 3)]
  }
}

/// A lesson's address on a company's page.
public struct CompanyLessonPlace: Hashable, Sendable {
  public let brandSlug: String
  public let courseSlug: String
  /// Within its course; nil for a lesson by itself.
  public let lessonSlug: String?

  public init(brandSlug: String, courseSlug: String, lessonSlug: String? = nil) {
    self.brandSlug = brandSlug
    self.courseSlug = courseSlug
    self.lessonSlug = lessonSlug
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
  case course(CompanyCourse)
  case failed
  case gone
  case lesson
  case loading
}

/// How far someone is in a course, as this device knows it: nobody needs an account to come back.
public struct CompanyCourseProgress: Equatable, Sendable {
  /// How much of each chapter is finished, from 0 to 1.
  public let shares: [Double]
  /// Nil once every lesson is finished.
  public let next: CompanyCourse.Lesson?

  public var isStarted: Bool { shares.contains { $0 > 0 } }

  init(_ course: CompanyCourse, isFinished: (String) -> Bool) {
    shares = course.chapters.map { chapter in
      Double(chapter.lessons.count { isFinished($0.id) }) / Double(max(chapter.lessons.count, 1))
    }
    next = course.lessons.first { !isFinished($0.id) }
  }
}

/// What each lesson of a company's page says, by its id: far more than its titles, so it's read once
/// someone starts to search.
public struct CompanyLessonWords: Equatable, Sendable {
  /// What one says, as a search compares it.
  public struct Said: Equatable, Sendable {
    struct Line: Equatable, Sendable {
      let text: String
      let words: [String]

      init(_ text: String) {
        // A table's row has a run of spaces between its cells.
        self.text = text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
        words = BrandFinder.words(text)
      }
    }

    static let nothing = Said()

    let lines: [Line]
    let words: [String]
    /// What only its code has, which finds it after every lesson that says the same in words.
    let code: [String]

    /// `words` and `code` come as a search compares them, a space apart.
    public init(lines: [String] = [], words: String = "", code: String = "") {
      self.lines = lines.map(Line.init)
      self.words = words.split(separator: " ").map(String.init)
      self.code = code.split(separator: " ").map(String.init)
    }
  }

  let said: [String: Said]

  public init(_ said: [String: Said] = [:]) { self.said = said }
}
