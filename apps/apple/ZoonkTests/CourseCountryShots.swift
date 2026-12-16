import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of a course page written for a country, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/CourseCountryShots`.
/// With `TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1`, the light phone picture is also measured into the
/// folder's `measured/`, as `pnpm verify:alignment` reads a render.
@MainActor
final class CourseCountryShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

    for (name, scheme, size) in [
      ("course-country.light", ColorScheme.light, DynamicTypeSize.large),
      ("course-country.dark", .dark, .large),
      ("course-country.large-text", .light, .accessibility2),
    ] {
      try await write(scheme: scheme, size: size, to: folder.appending(path: "\(name).png"))
    }
  }

  private func write(scheme: ColorScheme, size: DynamicTypeSize, to file: URL) async throws {
    let shot = file.deletingPathExtension().lastPathComponent
    let session = SessionStore.preview()
    let dependencies = AppDependencies(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: NoServer()),
      session: session, imageLoader: .live(), subscriptionStore: .live())
    let course = try Self.ukCourse()
    let catalog = CourseCatalogStore(
      api: UKCourseCatalog(course: course), language: "en", cache: AppCache(session: session))
    let window = try show(
      NavigationStack {
        CourseView(
          course: CourseReference(
            CourseSummary(
              description: course.description, estimatedMinutes: 45, id: course.id,
              imageURL: nil, language: "en", languageFlag: nil, lessonCount: 3,
              organization: .testFixture, promise: "Plan your money in the UK.",
              slug: course.slug, subject: .business, targetLanguage: nil, title: course.title)))
      }
      .environment(catalog)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .environment(AppRouter())
      .appDependencies(dependencies)
      .zoonkStyles()
      .dynamicTypeSize(size)
      .preferredColorScheme(scheme))
    window.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
    try await waitForLayout(in: window)
    try await Task.sleep(for: .milliseconds(1500))

    let format = UIGraphicsImageRendererFormat()
    format.scale = 3
    let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    try XCTUnwrap(image.pngData()).write(to: file)

    if scheme == .light, size == .large {
      try measure(
        shot.replacingOccurrences(of: ".light", with: ""), in: file.deletingLastPathComponent())
    }

    window.isHidden = true
  }

  private func measure(_ shot: String, in folder: URL) throws {
    guard LayoutCapture.isOn else { return }

    let measured = folder.appending(path: "measured")
    try FileManager.default.createDirectory(at: measured, withIntermediateDirectories: true)
    var capture = LayoutCaptureWriter.capture(
      scenario: shot, screen: shot, picture: measured.appending(path: "\(shot)-phone-light.png"))
    XCTAssertNil(capture["error"], "\(shot): \(capture["error"] ?? "")")

    var picture = try XCTUnwrap(capture["picture"] as? [String: Any])
    picture["build"] = capture["build"]
    capture["picture"] = picture
    try JSONSerialization.data(withJSONObject: capture, options: [.sortedKeys, .prettyPrinted])
      .write(to: measured.appending(path: "\(shot)-phone-light.json"))
  }

  /// A course set in the United Kingdom, decoded the way the API sends it. Before this branch, core
  /// also sent the US variety its lessons were written in, which a build that reads it shows.
  private static func ukCourse() throws -> Course {
    var course = try XCTUnwrap(
      JSONSerialization.jsonObject(with: inUK(Course.testFixture)) as? [String: Any])
    course["title"] = "Personal Finance"
    course["description"] = "Budget, save and invest with the UK's own accounts and taxes."
    course["slug"] = "personal-finance-uk"
    course["categories"] = ["business"]
    course["imageURL"] = nil
    course["editions"] = [
      ["id": Course.testFixture.id, "language": "en", "title": "Personal Finance"]
    ]
    course["landingPage"] = [
      "audience": ["Anyone earning or saving in the UK"],
      "outcomes": ["Open an ISA", "Read your payslip"],
      "valueProposition": "Plan your money with ISAs, pensions and the tax you actually pay.",
    ]
    course["contentCountry"] = [
      "code": "GB", "name": "United Kingdom", "kind": "content", "editable": false,
      "source": "default", "rebuild": "none",
      "lessonVariety": ["language": "en", "region": "US"],
    ]
    return try JSONDecoder().decode(
      Course.self, from: JSONSerialization.data(withJSONObject: course))
  }

  /// The catalog fixtures with their astronomy chapter and lesson retold as UK personal finance.
  nonisolated static func inUK<Value: Codable>(_ value: Value) throws -> Data {
    var json = try XCTUnwrap(String(data: JSONEncoder().encode(value), encoding: .utf8))
    for (astronomy, finance) in [
      ("The Solar System", "Income Tax"), ("Meet our cosmic neighborhood.", "How PAYE works."),
      ("Name the planets", "Read your tax code"),
      ("A first look at our star.", "What each line means."),
      ("The Sun", "Read your payslip"), ("solar-system", "income-tax"), ("the-sun", "payslip"),
    ] {
      json = json.replacingOccurrences(of: astronomy, with: finance)
    }
    return Data(json.utf8)
  }

  nonisolated static func ukFixture<Value: Codable>(_ value: Value) throws -> Value {
    try JSONDecoder().decode(Value.self, from: inUK(value))
  }
}

private struct UKCourseCatalog: CourseCatalogAPIClient {
  let course: Course

  func countCourses(language: String) async throws -> CourseCategoryCounts {
    throw APIError.unavailable
  }

  func listCourses(query: CourseCatalogQuery) async throws -> CourseCatalogPage {
    throw APIError.unavailable
  }

  func getCourse(id: String) async throws -> Course { course }

  func getChapter(_ key: CatalogChapterKey) async throws -> CourseChapter {
    try CourseCountryShots.ukFixture(CourseChapter.testFixture)
  }

  func listCourseChapters(courseID: String) async throws -> [CourseChapter] {
    [try CourseCountryShots.ukFixture(CourseChapter.testFixture)]
  }

  func listChapterLessons(_ key: CatalogChapterKey) async throws -> [CourseLesson] {
    [try CourseCountryShots.ukFixture(CourseLesson.testFixture)]
  }

  func lessonStarted(lessonID: String, token: String) async throws -> Bool { false }

  func getLesson(_ key: CatalogLessonKey) async throws -> CatalogLesson { throw APIError.notFound }

  func searchCatalog(query: CatalogSearchQuery) async throws -> CatalogSearchResults {
    throw APIError.unavailable
  }
}

private struct NoServer: ClientTransport {
  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    throw APIError.network
  }
}
