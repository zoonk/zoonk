import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

@MainActor
final class SampleLessonsStoreTests: XCTestCase {
  func testAGoalsWaitOffersTheListTheServerLeftItsOwnCourseOutOf() async throws {
    let transport = SampleLessonsTransport()
    let store = SampleLessonsStore(
      api: SampleLessonsAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: transport)),
      cache: AppCache(session: .preview(account: .planTestAccount)))

    let waiting = store.lessons(goalID: Self.goalID)
    await waiting.load()
    await store.lessons(goalID: nil).load()

    XCTAssertEqual(store.shown(goalID: Self.goalID).map(\.course.title), ["Serbian", "Biology"])
    XCTAssertEqual(
      store.shown(goalID: nil).map(\.course.title), ["Serbian", "Byzantine history", "Biology"])
    let asked = await transport.paths
    XCTAssertTrue(
      asked.contains(
        "/ready-lessons?goalId=\(Self.goalID)&language=\(OnboardingAPI.language)"),
      "\(asked)")
  }

  func testTheChoiceLeavesOutALessonInTheLanguageTheGoalIsAbout() async {
    let store = SampleLessonsStore(
      api: SampleLessonsAPI(
        clients: APIClientFactory(baseURL: Self.baseURL, transport: SampleLessonsTransport())),
      cache: AppCache(session: .preview(account: .planTestAccount)))

    await store.lessons.load()

    XCTAssertEqual(
      store.shown(exceptLanguage: "sr").map(\.course.title), ["Byzantine history", "Biology"])
  }

  private static let baseURL = URL(string: "https://api.zoonk.test")!
  private static let goalID = "00000000-0000-4000-8000-0000000000a1"
}

private actor SampleLessonsTransport: ClientTransport {
  private(set) var paths: [String] = []

  func send(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    paths.append(request.path ?? "")

    let lessons =
      request.path?.contains("goalId=") == true
      ? [Self.serbian, Self.biology] : [Self.serbian, Self.byzantine, Self.biology]

    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
      HTTPBody(#"{"lessons":[\#(lessons.joined(separator: ","))],"nextCursor":null}"#)
    )
  }

  private static func lesson(_ number: Int, title: String, kind: String, language: String?)
    -> String
  {
    let target = language.map { #""\#($0)""# } ?? "null"
    return #"""
      {"course":{"id":"00000000-0000-4000-8000-00000000000\#(number)","languageFlag":null,"targetLanguage":\#(target),"title":"\#(title)"},"kind":"\#(kind)","lesson":{"id":"00000000-0000-4000-8000-00000000010\#(number)","title":"Lesson"}}
      """#
  }

  private static let serbian = lesson(1, title: "Serbian", kind: "language", language: "sr")
  private static let byzantine = lesson(2, title: "Byzantine history", kind: "exam", language: nil)
  private static let biology = lesson(3, title: "Biology", kind: "learn", language: nil)
}
