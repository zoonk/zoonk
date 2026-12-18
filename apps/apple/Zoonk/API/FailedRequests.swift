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
  /// What the decoder said, without the answer's values, which can carry what a learner wrote.
  var reason: String?
}

/// The last failed request, kept for the report of the failure a learner is shown next
/// (`ShownFailures`): a screen knows that something failed, not which answer it was. Expected
/// failures are left out, as Android leaves them out of its reports: no connection, a session that
/// ended, something that's gone, and the API's admission refusals, which every screen that meets
/// them explains.
final class FailedRequests: Sendable {
  static let shared = FailedRequests()

  /// A screen shows a failure as its request ends, or once the reads it waits on with it end, and
  /// a read gives up after 30 seconds (`APIClientFactory.live`).
  static let window = Duration.seconds(30)

  private static let admission: Set = [
    "PLUS_REQUIRED", "SIGN_UP_REQUIRED", "SLOW_DOWN", "USAGE_LIMIT_REACHED",
  ]

  private let last = Mutex<(request: FailedRequest, at: ContinuousClock.Instant)?>(nil)

  func heard(_ request: FailedRequest, at instant: ContinuousClock.Instant = .now) {
    guard !Self.admission.contains(request.code ?? "") else {
      return
    }

    last.withLock { $0 = (request, instant) }
  }

  /// An answer the generated client couldn't read. A lost connection or a cancelled request isn't
  /// one.
  func heard(_ error: ClientError) {
    let underlying = error.underlyingError
    guard !(underlying is URLError), !(underlying is CancellationError) else {
      return
    }

    heard(
      FailedRequest(
        operation: error.operationID, cause: String(describing: type(of: underlying)),
        reason: (underlying as? DecodingError)?.reason))
  }

  /// The request heard within `window`, once, so a later failure doesn't name it again.
  func take(at instant: ContinuousClock.Instant = .now) -> FailedRequest? {
    last.withLock { last in
      defer { last = nil }
      guard let heard = last, instant - heard.at <= Self.window else {
        return nil
      }

      return heard.request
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
  /// As Android's decoder words it: what's wrong and where, such as `rebuild is missing at
  /// $.summary.goals[0]`.
  fileprivate var reason: String {
    switch self {
    case .keyNotFound(let key, let context):
      "\(key.stringValue) is missing at \(context.answerPath)"
    case .valueNotFound(_, let context), .typeMismatch(_, let context), .dataCorrupted(let context):
      "\(context.debugDescription) at \(context.answerPath)"
    @unknown default:
      String(describing: type(of: self))
    }
  }
}

extension DecodingError.Context {
  fileprivate var answerPath: String {
    "$" + codingPath.map { key in key.intValue.map { "[\($0)]" } ?? ".\(key.stringValue)" }.joined()
  }
}
