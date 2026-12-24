import Foundation
import HTTPTypes
import OpenAPIRuntime
import OpenAPIURLSession
import ZoonkSchoolsAPI

/// The schools' door: every request of the app goes through `ask` or `change`, as whoever its session
/// is for. A screen names the operation and takes its `ok` answer; anything else is thrown.
///
/// - `APIError` for what every screen shows alike: no signal, gone, not theirs, the session over.
/// - `SchoolRefusal` for what the school's side turned down, for the screen to say why.
/// - `HeldForOffice` for a change that waits for the office.
struct SchoolsClient: Sendable {
  let baseURL: URL
  let transport: any ClientTransport
  let secondStep: SecondStep
  var baseMaps = BaseMapRequests()

  static func live(baseURL: URL, secondStep: SecondStep) -> SchoolsClient {
    SchoolsClient(
      baseURL: baseURL,
      transport: PatientTransport(quick: transport(seconds: 30), patient: transport(seconds: 120)),
      secondStep: secondStep)
  }

  private static func transport(seconds: TimeInterval) -> any ClientTransport {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.httpCookieAcceptPolicy = .never
    configuration.httpShouldSetCookies = false
    configuration.timeoutIntervalForRequest = seconds

    return URLSessionTransport(
      configuration: .init(session: URLSession(configuration: configuration)))
  }

  /// One that needs its person to prove it's them asks for that by itself, then goes again.
  @MainActor
  func ask<Value: Sendable>(
    _ session: AuthenticatedSession?,
    _ operation: (ZoonkSchoolsAPI.Client) async throws -> Value
  ) async throws -> Value {
    do {
      return try await secondStep.around { try await send(as: session, operation) }
    } catch let refusal as SchoolRefusal where refusal.isUnfit {
      throw APIError.unavailable
    }
  }

  /// A change carries `key` in its `Idempotency-Key`, so however often it's sent it's saved once. One
  /// that waits on the device keeps its key and is sent with that one again.
  @MainActor
  func change<Value: Sendable>(
    _ session: AuthenticatedSession, key: UUID = UUID(),
    _ operation: (ZoonkSchoolsAPI.Client, _ key: String) async throws -> Value
  ) async throws -> Value {
    try await ask(session) { try await operation($0, key.uuidString.lowercased()) }
  }

  /// A file somebody handed in or sent, for whoever may see it now. It's only ever in memory.
  @MainActor
  func file(_ path: String, _ session: AuthenticatedSession) async throws -> Data {
    let request = HTTPRequest(method: .get, scheme: nil, authority: nil, path: "/schools/\(path)")

    do {
      let (response, body) = try await SchoolDoorMiddleware(session: session).intercept(
        request, body: nil, baseURL: baseURL.appending(path: "v1"), operationID: "file"
      ) { [transport] in
        try await transport.send($0, body: $1, baseURL: $2, operationID: "file")
      }

      switch response.status.code {
      case 200: return try await Data(collecting: body ?? HTTPBody(), upTo: 20_000_000)
      case 401: throw APIError.unauthorized
      case 404: throw APIError.notFound
      default: throw APIError.unavailable
      }
    } catch {
      throw apiError(from: error)
    }
  }

  /// One that waited on the device, sent with nobody asked to prove it's them. Here one that doesn't fit
  /// what the operation takes is a refusal too, since sending it again can't help.
  @MainActor
  func sendLate<Value: Sendable>(
    _ session: AuthenticatedSession, key: UUID,
    _ operation: (ZoonkSchoolsAPI.Client, _ key: String) async throws -> Value
  ) async throws -> Value {
    try await send(as: session) { try await operation($0, key.uuidString.lowercased()) }
  }

  @MainActor
  private func send<Value: Sendable>(
    as session: AuthenticatedSession?,
    _ operation: (ZoonkSchoolsAPI.Client) async throws -> Value
  ) async throws -> Value {
    let client = ZoonkSchoolsAPI.Client(
      serverURL: baseURL.appending(path: "v1"),
      configuration: .init(dateTranscoder: .iso8601WithFractionalSeconds),
      transport: transport,
      middlewares: [
        SchoolAnswerMiddleware(isSignedIn: session != nil), LostConnectionMiddleware(),
        SchoolDoorMiddleware(session: session), BaseMapMiddleware(requests: baseMaps),
      ])

    do {
      return try await operation(client)
    } catch let error as ClientError {
      switch error.underlyingError {
      case let refusal as SchoolRefusal: throw refusal
      case let held as HeldForOffice: throw held
      case let known as APIError: throw known
      default:
        FailedRequests.shared.heard(error)
        throw apiError(from: error.underlyingError)
      }
    }
  }
}

/// Waits longer for what a model answers, or what carries a file, than for anything else.
private struct PatientTransport: ClientTransport {
  private static let slow: Set<String> = [
    "askWhyWrong", "checkLessonAnswer", "readPhotoText", "sendPieceOfVoice", "sendWorkFile",
  ]

  let quick: any ClientTransport
  let patient: any ClientTransport

  func send(_ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String)
    async throws -> (HTTPResponse, HTTPBody?)
  {
    try await (Self.slow.contains(operationID) ? patient : quick)
      .send(request, body: body, baseURL: baseURL, operationID: operationID)
  }
}

private struct SchoolDoorMiddleware: ClientMiddleware {
  private static let messageLink = HTTPField.Name("x-zoonk-message-link")!
  private static let schoolSession = HTTPField.Name("x-zoonk-school-session")!

  let session: AuthenticatedSession?

  func intercept(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var request = request
    request.headerFields[.acceptLanguage] = Bundle.main.preferredLocalizations.first ?? "en"

    // Two at once is nobody.
    switch session?.door {
    case .account: request.headerFields[.authorization] = session.map { "Bearer \($0.bearerToken)" }
    case .message: request.headerFields[Self.messageLink] = session?.bearerToken
    case .school: request.headerFields[Self.schoolSession] = session?.bearerToken
    case nil: break
    }

    return try await next(request, body, baseURL)
  }
}

/// Every operation is a `POST`, which the system never sends again by itself when the connection it
/// kept open turns out to be gone, as after a while in a pocket. A read and a change with a key are
/// safe to send twice.
private struct LostConnectionMiddleware: ClientMiddleware {
  private static let key = HTTPField.Name("Idempotency-Key")!
  /// How the contract names what only reads.
  private static let reads = ["count", "find", "list", "open", "search", "see", "who"]

  func intercept(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    do {
      return try await next(request, body, baseURL)
    } catch let error as URLError where error.code == .networkConnectionLost {
      guard
        request.headerFields[Self.key] != nil || Self.reads.contains(where: operationID.hasPrefix),
        body.map({ $0.iterationBehavior == .multiple }) ?? true
      else {
        throw error
      }

      return try await next(request, body, baseURL)
    }
  }
}

/// Reads what isn't a plain yes once, for every operation.
private struct SchoolAnswerMiddleware: ClientMiddleware {
  let isSignedIn: Bool

  func intercept(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let (response, answer) = try await next(request, body, baseURL)

    switch response.status.code {
    case 202: throw HeldForOffice()
    case ..<400: return (response, answer)
    case 401 where isSignedIn: throw APIError.unauthorized
    case 404: throw APIError.notFound
    default: break
    }

    var refusal: SchoolRefusal?

    if let answer, let data = try? await Data(collecting: answer, upTo: 1_000_000) {
      refusal = try? JSONDecoder().decode(SchoolRefusal.self, from: data)
    }

    if let refusal, !refusal.isUnfit, response.status.code < 500 { throw refusal }

    FailedRequests.shared.heard(
      FailedRequest(operation: operationID, status: response.status.code, code: refusal?.code))
    if let refusal, refusal.isUnfit { throw refusal }
    throw APIError.unavailable
  }
}
