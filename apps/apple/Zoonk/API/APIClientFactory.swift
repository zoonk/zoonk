import Foundation
import HTTPTypes
import OpenAPIRuntime
import OpenAPIURLSession

struct APIClientFactory {
  let serverURL: URL
  let baseMaps = BaseMapRequests()
  private let streamingTransport: any ClientTransport
  private let transport: any ClientTransport

  init(
    baseURL: URL,
    transport: any ClientTransport,
    streamingTransport: (any ClientTransport)? = nil
  ) {
    self.serverURL = baseURL.appending(path: "v1")
    self.transport = transport
    self.streamingTransport = streamingTransport ?? transport
  }

  /// Cookie-free: the Keychain bearer token is the only credential. Streams get their own session
  /// without the one-minute response cap, since a generation's events can run for minutes.
  /// Everything else is read whole, so it's buffered: the streaming mode suspends a task holding
  /// 32 KB unread, and such a task can stall until it times out (zoonk/zoonk#2654).
  static func live(baseURL: URL) -> APIClientFactory {
    let configuration = sessionConfiguration()
    configuration.timeoutIntervalForRequest = 30
    configuration.timeoutIntervalForResource = 60
    let streamingConfiguration = sessionConfiguration()
    streamingConfiguration.timeoutIntervalForRequest = 120

    return APIClientFactory(
      baseURL: baseURL,
      transport: URLSessionTransport(
        configuration: .init(
          session: URLSession(configuration: configuration), httpBodyProcessingMode: .buffered)),
      streamingTransport: URLSessionTransport(
        configuration: .init(session: URLSession(configuration: streamingConfiguration))))
  }

  /// `sendingNull` keys go out as explicit `null`s; `body` replaces the generated client's body;
  /// `headers` go out as written.
  func makeClient(
    token: String? = nil, sendingNull keys: [String] = [], body: Data? = nil,
    headers: HTTPFields = [:]
  ) -> Client {
    makeClient(
      token: token, transport: transport, sendingNull: keys, body: body,
      extra: headers.isEmpty ? [] : [HeaderFieldsMiddleware(fields: headers)])
  }

  /// Also for a write slower than the one-minute cap, such as grading an essay. `serverClock` hears
  /// this device's clock minus the server's, from the response's `Date`.
  func makeStreamingClient(
    token: String? = nil, serverClock: (@Sendable (TimeInterval) -> Void)? = nil
  ) -> Client {
    makeClient(
      token: token, transport: streamingTransport,
      extra: serverClock.map { [ServerClockMiddleware(heard: $0)] } ?? [])
  }

  private func makeClient(
    token: String?, transport: any ClientTransport, sendingNull keys: [String] = [],
    body: Data? = nil, extra: [any ClientMiddleware] = []
  ) -> Client {
    Client(
      serverURL: serverURL,
      configuration: .init(dateTranscoder: .iso8601WithFractionalSeconds),
      transport: transport,
      middlewares: [APIRequestMiddleware(token: token), BaseMapMiddleware(requests: baseMaps)]
        + (keys.isEmpty ? [] : [ExplicitNullMiddleware(keys: keys)])
        + (body.map { [JSONBodyMiddleware(body: $0)] } ?? []) + extra)
  }

  private static func sessionConfiguration() -> URLSessionConfiguration {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.httpCookieAcceptPolicy = .never
    configuration.httpShouldSetCookies = false
    return configuration
  }
}
