#if DEBUG
  import Foundation
  import HTTPTypes
  import OpenAPIRuntime
  import SwiftUI

  /// A seeded school's lesson with the API's own answers to it, so the app plays one with no server.
  /// `ZOONK_STORED_LESSON` holds it, as a UI test launches the app.
  struct StoredLesson: Decodable {
    struct Place: Decodable {
      let assignmentId: String
      let lessonId: String
      let version: Int
    }

    let given: Place
    /// Each operation's answer, by its name; a check's by its screen.
    let answers: [String: JSONValue]
    let checks: [String: JSONValue]

    static var isAsked: Bool { json != nil }

    static func load() -> StoredLesson? {
      json.flatMap { try? JSONDecoder().decode(StoredLesson.self, from: Data($0.utf8)) }
    }

    private static let json = debugLaunchValue("ZOONK_STORED_LESSON")
  }

  struct StoredLessonScreen: View {
    var body: some View {
      if let stored = StoredLesson.load() {
        SchoolLessonScreen(
          given: GivenLesson(
            assignmentID: stored.given.assignmentId, lessonID: stored.given.lessonId,
            version: stored.given.version),
          client: SchoolsClient(
            baseURL: URL(string: "https://api.zoonk.test")!,
            transport: StoredLessonTransport(stored: stored)),
          cache: SchoolCache(session: SchoolSessionStore(token: "stored")))
      }
    }
  }

  private struct StoredLessonTransport: ClientTransport {
    private struct Check: Decodable { let stepId: String }

    let stored: StoredLesson

    func send(_ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String)
      async throws -> (HTTPResponse, HTTPBody?)
    {
      let answer: JSONValue?

      if operationID == "checkLessonAnswer", let body {
        let sent = try await Data(collecting: body, upTo: .max)
        answer = stored.checks[try JSONDecoder().decode(Check.self, from: sent).stepId]
      } else {
        answer = stored.answers[operationID]
      }

      guard let answer else { return (HTTPResponse(status: .notFound), nil) }

      return (
        HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
        HTTPBody(try JSONEncoder().encode(answer))
      )
    }
  }
#endif
