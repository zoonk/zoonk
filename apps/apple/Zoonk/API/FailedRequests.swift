import Foundation
import HTTPTypes
import OpenAPIRuntime
import Synchronization

struct FailedRequest: Equatable, Sendable {
  /// The contract's `operationId`.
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

/// Passes the refusal's body on, for the feature to read its code.
struct RefusalMiddleware: ClientMiddleware {
  let failures: FailedRequests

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
      return (response, responseBody)
    }

    var refusal = FailedRequest(operation: operationID, status: response.status.code)
    defer { failures.heard(refusal) }

    guard let responseBody else {
      return (response, nil)
    }

    let data = try await Data(collecting: responseBody, upTo: .max)
    let answer = try? JSONDecoder().decode(Components.Schemas._Error.self, from: data)
    refusal.code = answer?.error.code

    return (response, HTTPBody(data))
  }
}

extension DecodingError {
  /// Never the value the decoder met, which can carry what a learner wrote.
  fileprivate var reason: String {
    switch self {
    case .keyNotFound(let key, let context):
      "\(key.stringValue) is missing at \(context.answerPath)"
    case .valueNotFound(let type, let context):
      "\(type) is null at \(context.answerPath)"
    case .typeMismatch(let type, let context):
      "not a \(type) at \(context.answerPath)"
    case .dataCorrupted(let context):
      "an unreadable value at \(context.answerPath)"
    @unknown default:
      String(describing: type(of: self))
    }
  }
}

extension DecodingError.Context {
  /// As Android's decoder writes it: `$.summary.goals[0]`.
  fileprivate var answerPath: String {
    "$" + codingPath.map { key in key.intValue.map { "[\($0)]" } ?? ".\(key.stringValue)" }.joined()
  }
}
