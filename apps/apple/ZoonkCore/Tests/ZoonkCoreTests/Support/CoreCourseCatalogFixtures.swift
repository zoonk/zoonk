import Foundation

@testable import ZoonkCore

extension CourseSummary {
  static let testFixture = CourseSummary(
    description: "Understand the night sky.",
    id: "00000000-0000-7000-8000-000000000002",
    imageURL: URL(string: "https://cdn.zoonk.test/course.png"),
    languageFlag: nil,
    promise: "Read the night sky on your own.",
    subject: .science,
    targetLanguage: nil,
    title: "Astronomy")

  static let secondTestFixture = CourseSummary(
    description: "Learn how computers work.",
    id: "00000000-0000-7000-8000-000000000003",
    imageURL: nil,
    languageFlag: nil,
    promise: "Learn how computers work.",
    subject: .tech,
    targetLanguage: nil,
    title: "Computer Science")
}

extension Course {
  static let testFixture = Course(
    categories: [.science],
    description: "Understand the night sky.",
    editions: [
      CourseEdition(
        id: "00000000-0000-7000-8000-000000000002", language: "en", title: "Astronomy"),
      CourseEdition(
        id: "00000000-0000-7000-8000-000000000009", language: "pt", title: "Astronomia"),
    ],
    id: CourseSummary.testFixture.id,
    imageURL: CourseSummary.testFixture.imageURL,
    landingPage: CourseLandingPage(
      audience: ["Anyone who looks up at night"], outcomes: ["Find the planets"],
      valueProposition: "Find your way around the night sky."),
    language: "en",
    languageFlag: nil,
    levels: [.beginner],
    organization: CourseOrganization(slug: "zoonk"),
    quickTestMinutes: 2,
    slug: "astronomy",
    targetLanguage: nil,
    title: "Astronomy")
}

extension ExamPage {
  static let testFixture = ExamPage(
    board: "Testing Board",
    examDate: "2027-03-14",
    examDateExpected: false,
    noticeURL: URL(string: "https://exam.example/guide.pdf"),
    parts: [
      Part(
        choices: [], name: "General knowledge", questions: 20,
        subjects: [
          Subject(
            name: "Reading", onlyFor: [], questions: 10, topics: ["Main ideas", "Word meaning"]),
          Subject(name: "Logic", onlyFor: ["Accounting"], questions: 10, topics: ["Sets"]),
        ]),
      Part(
        choices: [
          Choice(
            fewest: 1, name: "Specialty",
            options: [
              Subject(name: "Accounting", onlyFor: [], questions: 40, topics: ["Balance sheets"]),
              Subject(name: "Law", onlyFor: [], questions: 40, topics: ["Contracts"]),
            ], take: 1)
        ], name: "Specific knowledge", questions: 40, subjects: []),
    ], pay: Pay(amount: 22921.71, currency: "BRL", per: .month))
}

extension Course {
  /// An exam's page: it has no chapters of its own.
  static let examTestFixture = Course(
    categories: [.exams],
    description: "The entrance exam, topic by topic.",
    editions: [],
    exam: .testFixture,
    isExam: true,
    id: "00000000-0000-7000-8000-000000000010",
    imageURL: nil,
    landingPage: nil,
    language: "en",
    languageFlag: nil,
    levels: [],
    organization: CourseOrganization(slug: "zoonk"),
    quickTestMinutes: 2,
    slug: "entrance-exam",
    targetLanguage: nil,
    title: "Entrance Exam")
}

extension CourseChapter {
  static let testFixture = CourseChapter(
    courseID: Course.testFixture.id,
    description: "Meet our cosmic neighborhood.",
    id: "00000000-0000-7000-8000-000000000004",
    lessons: [
      CourseOutlineLesson(id: "00000000-0000-7000-8000-000000000005", title: "The Sun")
    ],
    level: .beginner,
    objectives: ["Name the planets"],
    position: 0,
    slug: "solar-system",
    title: "The Solar System")

  static let resourceTestFixture = CourseChapter(
    courseID: Course.testFixture.id,
    description: "Meet our cosmic neighborhood.",
    id: "00000000-0000-7000-8000-000000000004",
    lessons: [],
    level: .beginner,
    objectives: ["Name the planets"],
    position: 0,
    slug: "solar-system",
    title: "The Solar System")
}

extension CatalogChapterKey {
  static let testFixture = CatalogChapterKey(
    chapterID: CourseChapter.testFixture.id,
    courseID: Course.testFixture.id)
}

extension CourseLesson {
  static let testFixture = CourseLesson(
    estimatedMinutes: 6,
    id: "00000000-0000-7000-8000-000000000005",
    position: 0,
    slug: "the-sun",
    title: "The Sun")
}

extension CatalogSearchResults {
  static let testFixture = CatalogSearchResults(
    chapters: [
      CatalogChapterSearchResult(
        courseID: Course.testFixture.id,
        courseTitle: Course.testFixture.title,
        description: CourseChapter.testFixture.description,
        id: CourseChapter.testFixture.id,
        title: CourseChapter.testFixture.title)
    ],
    courses: [
      CatalogCourseSearchResult(
        description: Course.testFixture.description,
        id: Course.testFixture.id,
        imageURL: Course.testFixture.imageURL,
        title: Course.testFixture.title)
    ])
}
