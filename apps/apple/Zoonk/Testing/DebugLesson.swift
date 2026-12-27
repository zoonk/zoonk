#if DEBUG
  import Foundation
  import HTTPTypes
  import OpenAPIRuntime

  /// `-ZOONK_DEBUG_LESSON <file.json>` plays a lesson from a file on the Mac, as the API sends
  /// `lesson`, with no server: its run starts, every answer is taken and it finishes. Add
  /// `-ZOONK_DEBUG_LESSON_SCREEN <n>` to open it at a screen, counted from 1, or one past the last
  /// for its map.
  @MainActor
  enum DebugLesson {
    private struct Lesson: Decodable {
      struct Step: Decodable {
        let id: String
      }

      let id: String
      let steps: [Step]
    }

    private static let sent: (json: Data, lesson: Lesson)? = debugLaunchValue("ZOONK_DEBUG_LESSON")
      .map { file in
        do {
          let json = try Data(contentsOf: URL(filePath: file))
          var fields = try JSONDecoder().decode([String: JSONValue].self, from: json)
          fields["scriptChoices"] = fields["scriptChoices"] ?? .array([])
          return (
            try JSONEncoder().encode(fields), try JSONDecoder().decode(Lesson.self, from: json)
          )
        } catch {
          preconditionFailure("The lesson didn't open: \(error)")
        }
      }

    static var link: String? { sent.map { "/learn/\($0.lesson.id)" } }

    static var configuration: UITestConfiguration? {
      sent.map { json, lesson in
        let clients = APIClientFactory(
          baseURL: AppConfiguration.current.apiBaseURL,
          transport: Transport(lesson: json, place: place(in: lesson)))
        let account = CurrentAccount(
          account: AccountAccess(
            deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
          user: AccountUser(
            email: "learner@example.com", id: "debug-lesson", image: nil, name: "Learner",
            username: "learner"))

        return UITestConfiguration(
          dependencies: AppDependencies(
            clients: clients, session: .preview(account: account), imageLoader: .live(),
            subscriptionStore: .live()))
      }
    }

    private static func place(in lesson: Lesson) -> String {
      guard let screen = debugLaunchValue("ZOONK_DEBUG_LESSON_SCREEN").flatMap(Int.init), screen > 1
      else { return "null" }
      let step = lesson.steps[min(screen, lesson.steps.count) - 1].id
      return
        #"{"atMap":\#(screen > lesson.steps.count),"examples":[],"guesses":[],"missing":[],"samples":[],"stepId":"\#(step)"}"#
    }

    private struct Transport: ClientTransport {
      let lesson: Data
      let place: String

      func send(
        _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
      ) async throws -> (HTTPResponse, HTTPBody?) {
        let (status, json): (HTTPResponse.Status, String) =
          switch operationID {
          case "getLibraryLesson":
            (
              .ok,
              #"{"status":"ready","lesson":\#(String(decoding: lesson, as: UTF8.self)),"place":\#(place),"goalConnection":null,"guestRuns":[],"resume":[],"saved":false,"tutorSuggestions":[]}"#
            )
          case "createLibraryLessonStart":
            (
              .created,
              #"{"answers":[],"hyperdrive":{"knownStepIds":[],"streak":0},"optionalStepIds":[],"place":\#(place),"replay":false,"saved":false,"sessionId":null,"runId":"run","startedAt":"2026-12-27T09:00:00.000Z"}"#
            )
          case "createStepCheck":
            (
              .ok,
              #"{"checked":true,"correctAnswer":null,"corrections":[],"expected":null,"feedback":null,"isCorrect":true,"keyPoints":null,"savedMistake":false,"score":null,"spelling":null}"#
            )
          case "createLibraryLessonCompletion":
            (
              .ok,
              #"{"brainPower":62,"ceremony":null,"certificates":[],"correctCount":1,"energyDelta":0.5,"finishedChapter":null,"incorrectCount":0,"isFirstCompletion":true,"onboardingMissions":null,"planReveal":null,"reached":{"energy":null,"level":null},"seconds":240,"studyBlock":null,"totalBrainPower":3501}"#
            )
          case "updateLibraryLessonPlace": (.ok, #"{"status":"updated"}"#)
          default: throw URLError(.notConnectedToInternet)
          }

        return (
          HTTPResponse(status: status, headerFields: [.contentType: "application/json"]),
          HTTPBody(json)
        )
      }
    }
  }
#endif
