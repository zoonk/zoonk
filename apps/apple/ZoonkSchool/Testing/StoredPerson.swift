#if DEBUG
  import CryptoKit
  import Foundation
  import HTTPTypes
  import OpenAPIRuntime
  import SwiftUI
  import Synchronization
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
      /// Given only once this other operation was asked, such as a message read again after its
      /// answer.
      var after: String?
      /// How long it takes to come, for a slow line.
      var seconds: Double?
      /// 0 is no signal.
      var status = 200
      var body: JSONValue?
      /// A file instead, and what it is.
      var base64: Data?
      var type: String?

      private enum Keys: CodingKey {
        case operation, sent, token, after, seconds, status, body, base64, type
      }

      init(from decoder: any Decoder) throws {
        let values = try decoder.container(keyedBy: Keys.self)
        operation = try values.decode(String.self, forKey: .operation)
        sent = try values.decodeIfPresent(JSONValue.self, forKey: .sent)
        token = try values.decodeIfPresent(String.self, forKey: .token)
        after = try values.decodeIfPresent(String.self, forKey: .after)
        seconds = try values.decodeIfPresent(Double.self, forKey: .seconds)
        status = try values.decodeIfPresent(Int.self, forKey: .status) ?? 200
        body = try values.decodeIfPresent(JSONValue.self, forKey: .body)
        base64 = try values.decodeIfPresent(Data.self, forKey: .base64)
        type = try values.decodeIfPresent(String.self, forKey: .type)
      }
    }

    private struct Known: Decodable {
      let data: ZoonkSchoolsAPI.Components.Schemas.WhoAmIOutput
    }

    private struct Lesson: Decodable {
      let assignmentId: String
    }

    /// Nil starts with nobody signed in.
    let door: AuthenticatedSession.Door?
    /// When the answers were recorded, which the app's day stands still at.
    private let now: Date?
    /// What it is once the app was left and opened again, such as the next morning.
    private let later: Date?
    /// The lesson that's open as the app starts.
    private let lesson: Lesson?
    /// The address that opened the app, such as a message's.
    let link: URL?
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

    var openLesson: SchoolLesson? { lesson.map { SchoolLesson(assignmentID: $0.assignmentId) } }

    /// Kept in the real Keychain with `ZOONK_KEEPS_PEOPLE`, to open the app again as them. `new` first
    /// clears what an earlier run left, as if the app had just been installed.
    @MainActor
    func dependencies() -> SchoolDependencies {
      let client = SchoolsClient(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: StoredTransport(stored: self))
      let keeping = debugLaunchValue("ZOONK_KEEPS_PEOPLE")
      if keeping == "new" { try? FileManager.default.removeItem(at: .applicationSupportDirectory) }
      let keeps = keeping != nil
      let people: any PeopleHereStoring = keeps ? KeychainPeople() : PeopleHereInMemory()

      if (try? people.read())?.current == nil, let person {
        try? people.write(
          PeopleHere(people: [person], currentID: person.id, schoolID: person.who.schools.first?.id)
        )
      }

      let clock = SchoolClock(stoppedAt: now)

      if let later {
        Task {
          let left = NotificationCenter.default.notifications(
            named: UIApplication.didEnterBackgroundNotification)
          for await _ in left { clock.now = later }
        }
      }

      return SchoolDependencies(
        client: client, people: people,
        files: keeps ? SealedFolder.live : SealedFolder.empty(), clock: clock,
        fetch: Self.picture)
    }

    /// A lesson's picture is one of the app's own, by its name. Nothing else is there.
    @Sendable private static func picture(_ request: URLRequest) async throws -> (Data, URLResponse)
    {
      guard let url = request.url, url.host() == "pictures.zoonk.test",
        let file = Bundle.main.url(
          forResource: url.deletingPathExtension().lastPathComponent, withExtension: "webp"),
        let found = HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: nil)
      else {
        throw URLError(.notConnectedToInternet)
      }

      return (try Data(contentsOf: file), found)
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

  private final class StoredTransport: ClientTransport {
    let stored: StoredPerson
    private let asked = Mutex<Set<String>>([])

    init(stored: StoredPerson) {
      self.stored = stored
    }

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
      let before = asked.withLock { known in
        defer { known.insert(operationID) }
        return known
      }

      guard
        let answer = stored.answers.first(where: {
          $0.operation == operationID && ($0.token == nil || $0.token == asker)
            && ($0.sent.map { sent?.holds($0) == true } ?? true)
            && ($0.after.map(before.contains) ?? true)
        })
      else {
        return (HTTPResponse(status: .notFound), nil)
      }

      if let seconds = answer.seconds { try await Task.sleep(for: .seconds(seconds)) }
      guard answer.status > 0 else { throw URLError(.notConnectedToInternet) }

      return (
        HTTPResponse(
          status: .init(code: answer.status),
          headerFields: [.contentType: answer.type ?? "application/json"]),
        try answer.base64.map { HTTPBody($0) }
          ?? answer.body.map { HTTPBody(try JSONEncoder().encode($0)) }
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
