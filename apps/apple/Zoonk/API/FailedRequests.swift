import Foundation
import HTTPTypes
import OpenAPIRuntime
import Synchronization

/// A request that failed in a way no screen expects: the API refused it, such as with a 400 or a
/// 500, or answered in a way this app couldn't read.
struct FailedRequest: Equatable, Sendable {
  /// The contract's `operationId`, such as `updateCurrentUserLearningProfile`.
  let operation: String
  var status: Int?
  /// The API's error code, such as `VALIDATION_ERROR`, when it sent one.
  var code: String?
  /// Why an answer couldn't be read, such as `DecodingError`.
  var cause: String?
  /// What in the answer couldn't be read, and where.
  var reason: String?

  /// One line, such as `getCurrentUserSummary 500 INTERNAL_ERROR`.
  var summary: String {
    let parts = [operation, status.map(String.init), code, cause, reason]
    return parts.compactMap(\.self).joined(separator: " ")
  }
}

/// The requests that failed just before a learner is shown a failure, kept for its report
/// (`ShownFailures`): a screen knows that something failed, not which answer it was. Expected
/// failures are left out, as Android leaves them out of its reports: no connection, a session that
/// ended, something that's gone, and the API's admission refusals, which every screen that meets
/// them explains.
final class FailedRequests: Sendable {
  static let shared = FailedRequests()

  /// A screen shows a failure as its request ends, or once the reads it waits on with it end. A
  /// request older than that belongs to something else.
  static let window = Duration.seconds(5)

  private static let admission: Set = [
    "PLUS_REQUIRED", "SIGN_UP_REQUIRED", "SLOW_DOWN", "USAGE_LIMIT_REACHED",
  ]

  private let heard = Mutex<[(request: FailedRequest, at: ContinuousClock.Instant)]>([])

  /// One operation is one request: a refusal the client then couldn't read, or a retry, adds to
  /// what was heard of it.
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

  /// An answer the generated client couldn't read. A lost connection or a cancelled request isn't
  /// one.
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

  /// The requests heard within `window`, oldest first, once, so a later failure doesn't name them
  /// again.
  func take(at instant: ContinuousClock.Instant = .now) -> [FailedRequest] {
    heard.withLock { heard in
      defer { heard = [] }
      return heard.filter { instant - $0.at <= Self.window }.map(\.request)
    }
  }
}

/// Hears each unexpected refusal with the API's error code, and passes its body on for the feature
/// to read.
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
  /// What's wrong and where, such as `rebuild is missing at $.summary.goals[0]`, never the value
  /// the decoder met, which can carry what a learner wrote.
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
