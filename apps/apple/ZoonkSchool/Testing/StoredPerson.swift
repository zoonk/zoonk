#if DEBUG
  import CryptoKit
  import Foundation
  import HTTPTypes
  import OpenAPIRuntime
  import SwiftUI
  import ZoonkSchoolsAPI

  /// Somebody signed in to a seeded school with the API's own answers to them, so a UI test starts as
  /// any of the three and no server is asked. `ZOONK_STORED_PERSON` holds it as JSON.
  struct StoredPerson: Decodable {
    struct Answer: Decodable {
      let operation: String
      /// The part of what's sent that this answers, such as one class's id. Without it, whatever is.
      var sent: JSONValue?
      /// Whose, when more than one person is in the story.
      var token: String?
      /// 0 is no signal.
      var status = 200
      var body: JSONValue?

      private enum Keys: CodingKey { case operation, sent, status, body, token }

      init(from decoder: any Decoder) throws {
        let values = try decoder.container(keyedBy: Keys.self)
        operation = try values.decode(String.self, forKey: .operation)
        sent = try values.decodeIfPresent(JSONValue.self, forKey: .sent)
        token = try values.decodeIfPresent(String.self, forKey: .token)
        status = try values.decodeIfPresent(Int.self, forKey: .status) ?? 200
        body = try values.decodeIfPresent(JSONValue.self, forKey: .body)
      }
    }

    private struct Known: Decodable {
      let data: ZoonkSchoolsAPI.Components.Schemas.WhoAmIOutput
    }

    private struct Lesson: Decodable {
      let assignmentId: String
      let lessonId: String
      let version: Int
    }

    /// Nil starts with nobody signed in.
    let door: AuthenticatedSession.Door?
    /// When the answers were recorded, which the app's day stands still at.
    private let now: Date?
    /// The lesson that's open as the app starts.
    private let lesson: Lesson?
    /// The first that fits answers.
    let answers: [Answer]

    static let launched: StoredPerson? = debugLaunchValue("ZOONK_STORED_PERSON").map {
      do {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return try decoder.decode(StoredPerson.self, from: Data($0.utf8))
      } catch {
        fatalError("ZOONK_STORED_PERSON isn't a person and their answers: \(error)")
      }
    }

    var openLesson: SchoolLesson? {
      lesson.map {
        SchoolLesson(
          given: GivenLesson(
            assignmentID: $0.assignmentId, lessonID: $0.lessonId, version: $0.version))
      }
    }

    /// Kept in the real Keychain with `ZOONK_KEEPS_PEOPLE`, to open the app again as them.
    @MainActor
    func dependencies() -> SchoolDependencies {
      let client = SchoolsClient(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: StoredTransport(stored: self),
        secondStep: SecondStep())
      let keeps = debugLaunchValue("ZOONK_KEEPS_PEOPLE") != nil
      let people: any PeopleHereStoring = keeps ? KeychainPeople() : PeopleHereInMemory()

      if (try? people.read())?.current == nil, let person {
        try? people.write(
          PeopleHere(people: [person], currentID: person.id, schoolID: person.who.schools.first?.id)
        )
      }

      return SchoolDependencies(
        client: client, people: people,
        files: keeps ? SealedFolder.live : SealedFolder.empty(), clock: SchoolClock(stoppedAt: now),
        fetch: { _ in throw URLError(.notConnectedToInternet) })
    }

    private var person: PersonHere? {
      guard let door,
        let body = answers.first(where: {
          $0.operation == "whoAmI" && $0.status == 200 && $0.token == nil
        })?.body,
        let known = try? JSONDecoder().decode(Known.self, from: JSONEncoder().encode(body))
      else {
        return nil
      }

      return PersonHere(id: UUID(), token: "stored", door: door, who: SchoolPerson(known.data))
    }
  }

  private struct StoredTransport: ClientTransport {
    let stored: StoredPerson

    func send(_ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String)
      async throws -> (HTTPResponse, HTTPBody?)
    {
      var sent: JSONValue?

      if let body {
        sent = try? JSONDecoder().decode(
          JSONValue.self, from: try await Data(collecting: body, upTo: .max))
      }

      let headers = request.headerFields
      let asker = HTTPField.Name("x-zoonk-school-session").flatMap { headers[$0] }

      guard
        let answer = stored.answers.first(where: {
          $0.operation == operationID && ($0.token == nil || $0.token == asker)
            && ($0.sent.map { sent?.holds($0) == true } ?? true)
        })
      else {
        return (HTTPResponse(status: .notFound), nil)
      }

      guard answer.status > 0 else { throw URLError(.notConnectedToInternet) }

      return (
        HTTPResponse(
          status: .init(code: answer.status), headerFields: [.contentType: "application/json"]),
        try answer.body.map { HTTPBody(try JSONEncoder().encode($0)) }
      )
    }
  }

  extension SealedFolder {
    /// Another run of the app finds nothing in it.
    fileprivate static func empty() -> SealedFolder {
      SealedFolder(
        folder: .temporaryDirectory.appending(path: UUID().uuidString), keys: ThisRunsKey())
    }
  }

  private struct ThisRunsKey: SealKeyStoring {
    private let key = SymmetricKey(size: .bits256)
    func open() -> SymmetricKey { key }
  }

  extension JSONValue {
    /// Whether every field of `part` is here with the same value.
    fileprivate func holds(_ part: JSONValue) -> Bool {
      guard case .object(let wanted) = part, case .object(let mine) = self else {
        return self == part
      }

      return wanted.allSatisfy { key, value in mine[key]?.holds(value) == true }
    }
  }
#endif
