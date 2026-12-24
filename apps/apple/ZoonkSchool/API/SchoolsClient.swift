import Foundation
import HTTPTypes
import OpenAPIRuntime
import OpenAPIURLSession
import ZoonkSchoolsAPI

/// The schools' API: every operation is a `POST` by its own name, with the session in its own header.
struct SchoolsClient: Sendable {
  let baseURL: URL
  let transport: any ClientTransport

  static func live(baseURL: URL) -> SchoolsClient {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.httpCookieAcceptPolicy = .never
    configuration.httpShouldSetCookies = false
    configuration.timeoutIntervalForRequest = 30

    return SchoolsClient(
      baseURL: baseURL,
      transport: URLSessionTransport(
        configuration: .init(session: URLSession(configuration: configuration))))
  }

  /// A failure to send or to read is an `APIError`; a refusal is the operation's own answer.
  func perform<Output: Sendable>(
    token: String?, _ operation: (ZoonkSchoolsAPI.Client) async throws -> Output
  ) async throws -> Output {
    let client = ZoonkSchoolsAPI.Client(
      serverURL: baseURL.appending(path: "v1"),
      configuration: .init(dateTranscoder: .iso8601WithFractionalSeconds),
      transport: transport, middlewares: [SchoolSessionMiddleware(token: token)])

    do {
      return try await operation(client)
    } catch let error as ClientError {
      FailedRequests.shared.heard(error)
      throw apiError(from: error.underlyingError)
    }
  }
}

private struct SchoolSessionMiddleware: ClientMiddleware {
  private static let header = HTTPField.Name("x-zoonk-school-session")!

  let token: String?

  func intercept(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var request = request
    if let token { request.headerFields[Self.header] = token }
    return try await next(request, body, baseURL)
  }
}
