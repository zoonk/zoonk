import Foundation
import HTTPTypes
import OpenAPIRuntime

/// Sends the request on, to the next middleware or the server.
typealias NextMiddleware =
  @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)

/// Changes what a request sends.
protocol RequestMiddleware: ClientMiddleware {
  func outgoing(_ request: HTTPRequest, _ body: HTTPBody?) async throws -> (HTTPRequest, HTTPBody?)
}

extension RequestMiddleware {
  func intercept(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String,
    next: NextMiddleware
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let (request, body) = try await outgoing(request, body)
    return try await next(request, body, baseURL)
  }
}

/// Reads an answer before whoever asked does.
protocol AnswerMiddleware: ClientMiddleware {
  func incoming(_ response: HTTPResponse, _ body: HTTPBody?, to operationID: String) async throws
    -> (HTTPResponse, HTTPBody?)
}

extension AnswerMiddleware {
  func intercept(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String,
    next: NextMiddleware
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let (response, answer) = try await next(request, body, baseURL)
    return try await incoming(response, answer, to: operationID)
  }
}

/// Headers as they're written: the generated client would percent-encode some, such as an ETag's
/// quotes.
struct HeaderFieldsMiddleware: RequestMiddleware {
  let fields: HTTPFields

  func outgoing(_ request: HTTPRequest, _ body: HTTPBody?) -> (HTTPRequest, HTTPBody?) {
    var request = request

    for field in fields {
      request.headerFields[field.name] = field.value
    }

    return (request, body)
  }
}
