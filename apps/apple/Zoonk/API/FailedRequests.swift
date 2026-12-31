import Foundation
import HTTPTypes
import OpenAPIRuntime
import Synchronization

struct FailedRequest: Equatable, Sendable {
  /// The contract's `operationId`, or the sign-in provider that failed on the device.
  let operation: String
  var status: Int?
  var code: String?
  var cause: String?
  var reason: String?

  var summary: String {
    let parts = [operation, status.map(String.init), code, cause, reason]
    return parts.compactMap(\.self).joined(separator: " ")
  }
}

/// A screen's failure state doesn't carry its error, so a shown failure's report takes the requests
/// that failed just before it. Android's reports leave out what every screen explains: no
/// connection, a session that ended, something that's gone, and the API's admission refusals.
final class FailedRequests: Sendable {
  static let shared = FailedRequests()

  /// A screen shows a failure as its request ends, or once the reads it waits on with it end.
  static let window = Duration.seconds(5)

  private static let admission: Set = [
    "PLUS_REQUIRED", "SIGN_UP_REQUIRED", "SLOW_DOWN", "USAGE_LIMIT_REACHED",
  ]

  private let heard = Mutex<[(request: FailedRequest, at: ContinuousClock.Instant)]>([])

  /// A refusal the client then couldn't read, or a retry, is still one request.
  func heard(_ request: FailedRequest, at instant: ContinuousClock.Instant = .now) {
    guard !Self.admission.contains(request.code ?? "") else {
      return
    }

    heard.withLock { heard in
      heard.removeAll { instant - $0.at > Self.window }
      let earlier = heard.firstIndex { $0.request.operation == request.operation }
      let known = earlier.map { heard.remove(at: $0).request }
      heard.append(
        (
          FailedRequest(
            operation: request.operation, status: request.status ?? known?.status,
            code: request.code ?? known?.code, cause: request.cause ?? known?.cause,
            reason: request.reason ?? known?.reason),
          instant
        ))
    }
  }

  func heard(_ error: ClientError) {
    let underlying = error.underlyingError
    let status = error.response?.status
    guard !(underlying is URLError), !(underlying is CancellationError),
      status != .unauthorized, status != .notFound
    else {
      return
    }

    heard(
      FailedRequest(
        operation: error.operationID,
        status: status.map(\.code).flatMap { $0 >= 400 ? $0 : nil },
        cause: String(describing: type(of: underlying)),
        reason: (underlying as? DecodingError)?.reason))
  }

  /// Once, so a later failure doesn't name them again.
  func take(at instant: ContinuousClock.Instant = .now) -> [FailedRequest] {
    heard.withLock { heard in
      defer { heard = [] }
      return heard.filter { instant - $0.at <= Self.window }.map(\.request)
    }
  }
}

enum SignInProvider: String {
  case apple = "Sign in with Apple"
  case google = "Sign in with Google"
  case passkey = "Passkey"
}

extension FailedRequests {
  /// A provider's sign-in that failed before any request: its error's domain and code, never its
  /// message, which can name the account.
  func heard(_ provider: SignInProvider, _ error: any Error, reason: String? = nil) {
    let error = error as NSError
    heard(
      FailedRequest(
        operation: provider.rawValue, code: String(error.code), cause: error.domain, reason: reason
      ))
  }
}

/// Passes the refusal's body on, for the feature to read its code.
struct RefusalMiddleware: ClientMiddleware {
  let failures: FailedRequests
  var onRefusal: (@Sendable (Int, Components.Schemas._Error?) throws -> Void)?

  func intercept(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let (response, responseBody) = try await next(request, body, baseURL)

    guard response.status.code >= 400, response.status != .unauthorized,
      response.status != .notFound
    else {
      if response.status.code >= 400 { try onRefusal?(response.status.code, nil) }
      return (response, responseBody)
    }

    var refusal = FailedRequest(operation: operationID, status: response.status.code)
    defer { failures.heard(refusal) }

    guard let responseBody else {
      try onRefusal?(response.status.code, nil)
      return (response, nil)
    }

    let data = try await Data(collecting: responseBody, upTo: .max)
    let answer = try? JSONDecoder().decode(Components.Schemas._Error.self, from: data)
    refusal.code = answer?.error.code
    try onRefusal?(response.status.code, answer)

    return (response, HTTPBody(data))
  }
}

extension DecodingError {
  /// Only the field the contract names: a path can hold an answer's own keys, and a message its
  /// values, which can carry what a learner wrote.
  fileprivate var reason: String? {
    guard case .keyNotFound(let key, _) = self else {
      return nil
    }

    return "missing \(key.stringValue)"
  }
}
