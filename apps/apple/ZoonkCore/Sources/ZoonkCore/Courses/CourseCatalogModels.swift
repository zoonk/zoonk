import Foundation

public enum CourseCategory: String, CaseIterable, Codable, Equatable, Sendable {
  case arts
  case business
  case communication
  case culture
  case economics
  case engineering
  case exams
  case geography
  case health
  case history
  case languages
  case law
  case math
  case science
  case society
  case tech
}

public enum CourseLevel: String, CaseIterable, Codable, Equatable, Sendable {
  case overview
  case beginner
  case intermediate
  case advanced
}

public struct CourseOrganization: Codable, Equatable, Sendable {
  public let slug: String

  public init(slug: String) {
    self.slug = slug
  }
}

public struct CourseSummary: Codable, Equatable, Identifiable, Sendable {
  public var audience: String? = nil
  /// Another listed course shares its title, written for the other audience.
  public var audienceTwin = false
  public let description: String?
  public let id: String
  public let imageURL: URL?
  public let languageFlag: String?
  /// The line the course's page leads with; the server falls back to the description.
  public let promise: String?
  public let subject: CourseCategory?
  public let targetLanguage: String?
  public let title: String

  public init(
    audience: String? = nil,
    audienceTwin: Bool = false,
    description: String?,
    id: String,
    imageURL: URL?,
    languageFlag: String?,
    promise: String?,
    subject: CourseCategory?,
    targetLanguage: String?,
    title: String
  ) {
    self.audience = audience
    self.audienceTwin = audienceTwin
    self.description = description
    self.id = id
    self.imageURL = imageURL
    self.languageFlag = languageFlag
    self.promise = promise
    self.subject = subject
    self.targetLanguage = targetLanguage
    self.title = title
  }
}

public struct CourseRelease: Codable, Equatable, Sendable {
  public let isPinned: Bool
  public let name: String

  public init(isPinned: Bool, name: String) {
    self.isPinned = isPinned
    self.name = name
  }
}

/// A learner's own private course has no organization and is only readable with their session.
public struct Course: Codable, Equatable, Identifiable, Sendable {
  /// Oldest first: the first is the course's subject.
  public let categories: [CourseCategory]
  public var audience: String? = nil
  /// Set only for a course written for a country other than its language's own.
  public var contentCountry: ContentCountry? = nil
  public let description: String?
  public var supportsEditions: Bool? = nil
  /// The course's published editions in every language, itself included.
  public let editions: [CourseEdition]
  /// What an exam's page shows of the exam; nil for every other course.
  public var exam: ExamPage? = nil
  /// An exam's course: its page gets the learner ready for that exam.
  public var isExam = false
  /// Set when it teaches to play an instrument, or to sing.
  public var instrument: CourseInstrument? = nil
  public let id: String
  public let imageURL: URL?
  /// The page's copy; nil until the course's details are written.
  public let landingPage: CourseLandingPage?
  public let language: String
  public let languageFlag: String?
  /// Every level the course covers, in order, including those with no chapter written yet; empty
  /// until any chapter is written.
  public let levels: [CourseLevel]
  /// The course the catalog lists in this one's place: starting this one starts that one.
  public var listedAsID: String? = nil
  public let organization: CourseOrganization?
  /// How long starting the course's "Not sure" quick test takes.
  public let quickTestMinutes: Int
  public let release: CourseRelease?
  public let slug: String
  public let targetLanguage: String?
  public let title: String
  /// The lesson its page offers to try: the first of its first lessons that opens with a question,
  /// nil when none does.
  public var tryLesson: CatalogTryLesson? = nil

  public init(
    categories: [CourseCategory],
    audience: String? = nil,
    contentCountry: ContentCountry? = nil,
    description: String?,
    supportsEditions: Bool? = nil,
    editions: [CourseEdition],
    exam: ExamPage? = nil,
    isExam: Bool = false,
    instrument: CourseInstrument? = nil,
    id: String,
    imageURL: URL?,
    landingPage: CourseLandingPage?,
    language: String,
    languageFlag: String?,
    levels: [CourseLevel],
    listedAsID: String? = nil,
    organization: CourseOrganization?,
    quickTestMinutes: Int,
    release: CourseRelease? = nil,
    slug: String,
    targetLanguage: String?,
    title: String,
    tryLesson: CatalogTryLesson? = nil
  ) {
    self.categories = categories
    self.audience = audience
    self.contentCountry = contentCountry
    self.description = description
    self.supportsEditions = supportsEditions
    self.editions = editions
    self.exam = exam
    self.isExam = isExam
    self.instrument = instrument
    self.id = id
    self.imageURL = imageURL
    self.landingPage = landingPage
    self.language = language
    self.languageFlag = languageFlag
    self.levels = levels
    self.listedAsID = listedAsID
    self.organization = organization
    self.quickTestMinutes = quickTestMinutes
    self.release = release
    self.slug = slug
    self.targetLanguage = targetLanguage
    self.title = title
    self.tryLesson = tryLesson
  }

  public var subject: CourseCategory? { categories.first }
}

/// How an instrument is played, which decides what its learner is asked.
public struct CourseInstrument: Codable, Equatable, Sendable {
  public let isSung: Bool

  public init(isSung: Bool) {
    self.isSung = isSung
  }
}

public struct CourseEdition: Codable, Equatable, Identifiable, Sendable {
  public let id: String
  public let language: String
  public let title: String

  public init(id: String, language: String, title: String) {
    self.id = id
    self.language = language
    self.title = title
  }
}

public struct CourseLandingPage: Codable, Equatable, Sendable {
  public let audience: [String]
  public let outcomes: [String]
  public let valueProposition: String

  public init(audience: [String], outcomes: [String], valueProposition: String) {
    self.audience = audience
    self.outcomes = outcomes
    self.valueProposition = valueProposition
  }
}

/// Chapters can be shared by several courses, so `courseID`, `level` and `position` describe the
/// course the chapter was listed or fetched in, not its only parent. `position` counts from 0 across
/// the course's whole outline.
public struct CourseChapter: Codable, Equatable, Identifiable, Sendable {
  public let courseID: String
  public let description: String
  public let id: String
  /// The chapter's lessons as its course's outline lists them; empty when read on its own.
  public let lessons: [CourseOutlineLesson]
  public let level: CourseLevel
  public let objectives: [String]
  public let position: Int
  public let slug: String
  public let title: String
  /// Read on its own, the lesson its page offers to try, as a course's `tryLesson`.
  public var tryLesson: CatalogTryLesson? = nil

  public init(
    courseID: String,
    description: String,
    id: String,
    lessons: [CourseOutlineLesson],
    level: CourseLevel,
    objectives: [String],
    position: Int,
    slug: String,
    title: String,
    tryLesson: CatalogTryLesson? = nil
  ) {
    self.courseID = courseID
    self.description = description
    self.id = id
    self.lessons = lessons
    self.level = level
    self.objectives = objectives
    self.position = position
    self.slug = slug
    self.title = title
    self.tryLesson = tryLesson
  }
}

public struct CourseOutlineLesson: Codable, Equatable, Identifiable, Sendable {
  public let id: String
  public let title: String

  public init(id: String, title: String) {
    self.id = id
    self.title = title
  }
}

/// Lessons can be shared by several chapters: `position` is the lesson's place in the one listed.
public struct CourseLesson: Codable, Equatable, Identifiable, Sendable {
  public let estimatedMinutes: Int
  public let id: String
  public let position: Int
  public let slug: String
  public let title: String?

  public init(
    estimatedMinutes: Int,
    id: String,
    position: Int,
    slug: String,
    title: String?
  ) {
    self.estimatedMinutes = estimatedMinutes
    self.id = id
    self.position = position
    self.slug = slug
    self.title = title
  }
}

/// A shared chapter shows a different position and course in each course.
public struct CatalogChapterKey: Hashable, Sendable {
  public let chapterID: String
  public let courseID: String

  public init(chapterID: String, courseID: String) {
    self.chapterID = chapterID
    self.courseID = courseID
  }
}

public struct CatalogLessonKey: Hashable, Sendable {
  public let courseID: String
  public let lessonID: String

  public init(courseID: String, lessonID: String) {
    self.courseID = courseID
    self.lessonID = lessonID
  }
}

public struct CatalogTryLesson: Codable, Equatable, Sendable {
  public let chapterTitle: String
  public let lessonId: String
  public let number: Int
  public let screen: CatalogLesson.Question

  public init(chapterTitle: String, lessonId: String, number: Int, screen: CatalogLesson.Question) {
    self.chapterTitle = chapterTitle
    self.lessonId = lessonId
    self.number = number
    self.screen = screen
  }
}

/// A Library lesson's public page: what it teaches and its first screen, the same for everyone.
public struct CatalogLesson: Decodable, Equatable, Sendable {
  public struct Option: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let text: String

    public init(id: String, text: String) {
      self.id = id
      self.text = text
    }
  }

  public struct Question: Codable, Equatable, Sendable {
    public let context: String?
    public let guess: Bool
    public let options: [Option]
    public let question: String

    public init(context: String?, guess: Bool, options: [Option], question: String) {
      self.context = context
      self.guess = guess
      self.options = options
      self.question = question
    }
  }

  public enum FirstScreen: Decodable, Equatable, Sendable {
    /// Its options come without the right one: the lesson checks the answer.
    case choice(Question)
    case start
    case text(String)

    private enum CodingKeys: String, CodingKey {
      case kind, text
    }

    public init(from decoder: any Decoder) throws {
      let container = try decoder.container(keyedBy: CodingKeys.self)

      switch try container.decode(String.self, forKey: .kind) {
      case "choice":
        self = .choice(try Question(from: decoder))
      case "text":
        self = .text(try container.decode(String.self, forKey: .text))
      default:
        self = .start
      }
    }
  }

  public let description: String
  /// Nil until the lesson is written.
  public let firstScreen: FirstScreen?
  public let id: String
  /// Nil until the lesson is written.
  public let summary: LessonSummary?
  public let title: String

  public init(
    description: String,
    firstScreen: FirstScreen?,
    id: String,
    summary: LessonSummary?,
    title: String
  ) {
    self.description = description
    self.firstScreen = firstScreen
    self.id = id
    self.summary = summary
    self.title = title
  }
}

public struct CourseCategoryCounts: Equatable, Sendable {
  public let counts: [CourseCategory: Int]

  public init(counts: [CourseCategory: Int]) {
    self.counts = counts
  }
}

public struct CourseCatalogPage: Codable, Equatable, Sendable {
  public let courses: [CourseSummary]
  public let hasMore: Bool
  public let nextCursor: String?

  public init(courses: [CourseSummary], hasMore: Bool, nextCursor: String?) {
    self.courses = courses
    self.hasMore = hasMore
    self.nextCursor = nextCursor
  }

  public var canLoadMore: Bool {
    hasMore && nextCursor != nil
  }
}

public struct CourseDetail: Codable, Equatable, Sendable {
  public let course: Course
  public let chapters: [CourseChapter]

  public init(course: Course, chapters: [CourseChapter]) {
    self.course = course
    self.chapters = chapters
  }
}

public struct ChapterDetail: Codable, Equatable, Sendable {
  public let chapter: CourseChapter?
  public let lessons: [CourseLesson]

  public init(chapter: CourseChapter?, lessons: [CourseLesson]) {
    self.chapter = chapter
    self.lessons = lessons
  }

}

public struct CatalogCourseSearchResult: Codable, Equatable, Identifiable, Sendable {
  public let description: String?
  public let id: String
  public let imageURL: URL?
  public let title: String

  public init(
    description: String?, id: String, imageURL: URL?, title: String
  ) {
    self.description = description
    self.id = id
    self.imageURL = imageURL
    self.title = title
  }
}

public struct CatalogChapterSearchResult: Codable, Equatable, Identifiable, Sendable {
  public let courseID: String
  public let courseTitle: String
  public let description: String
  public let id: String
  public let title: String

  public init(
    courseID: String, courseTitle: String, description: String, id: String, title: String
  ) {
    self.courseID = courseID
    self.courseTitle = courseTitle
    self.description = description
    self.id = id
    self.title = title
  }
}

public struct CatalogSearchResults: Codable, Equatable, Sendable {
  public struct Company: Codable, Equatable, Identifiable, Sendable {
    public var id: String { (productSlug == nil ? "brand-" : "product-") + itemID }
    public let itemID: String
    public let name: String
    public let slug: String
    public let productSlug: String?
    public let brandName: String?
    public init(
      id: String, name: String, slug: String, productSlug: String? = nil, brandName: String? = nil
    ) {
      self.itemID = id
      self.name = name
      self.slug = slug
      self.productSlug = productSlug
      self.brandName = brandName
    }
  }
  public let companies: [Company]
  public let chapters: [CatalogChapterSearchResult]
  public let courses: [CatalogCourseSearchResult]

  public init(
    chapters: [CatalogChapterSearchResult], courses: [CatalogCourseSearchResult],
    companies: [Company] = []
  ) {
    self.companies = companies
    self.chapters = chapters
    self.courses = courses
  }

  public var isEmpty: Bool {
    companies.isEmpty && chapters.isEmpty && courses.isEmpty
  }
}

public struct CourseCatalogQuery: Equatable, Sendable {
  public let category: CourseCategory?
  public let cursor: String?
  public let language: String

  public init(
    category: CourseCategory? = nil,
    cursor: String? = nil,
    language: String
  ) {
    self.category = category
    self.cursor = cursor
    self.language = language
  }
}

public struct CatalogSearchQuery: Equatable, Sendable {
  public let language: String
  public let query: String

  public init(language: String, query: String) {
    self.language = language
    self.query = query
  }
}

public func catalogText(_ value: String?) -> String? {
  let normalizedValue = value?.trimmingCharacters(in: .whitespacesAndNewlines)
  return normalizedValue?.isEmpty == false ? normalizedValue : nil
}

/// Which course a start in the app's language uses, as core's `resolveCourseStartLanguage` decides.
public enum CourseStartLanguage: Equatable, Sendable {
  case same
  /// The course's version in the app's language.
  case edition(CourseEdition)
  /// No version in the app's language: the plan is written in it from the course's subject.
  case learnerLanguage(String)
}

extension Course {
  public func startLanguage(in language: String) -> CourseStartLanguage {
    guard supportsEditions ?? (organization != nil), targetLanguage.map(baseLanguage) != language,
      baseLanguage(self.language) != language
    else {
      return .same
    }

    let matches = editions.filter { baseLanguage($0.language) == language }

    if let edition = matches.first, matches.count == 1 {
      return .edition(edition)
    }

    return .learnerLanguage(language)
  }

  public func edition(in language: String) -> CourseEdition? {
    guard baseLanguage(self.language) != language else {
      return nil
    }

    return editions.first { baseLanguage($0.language) == language }
  }
}
