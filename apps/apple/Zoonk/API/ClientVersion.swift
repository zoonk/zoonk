import Foundation
import HTTPTypes
import OpenAPIRuntime

/// Release builds say which version asks, on every request to the API, and the API's answers say
/// when that version is no longer supported.
struct ClientVersion: Sendable {
  static let requestHeader = HTTPField.Name("Zoonk-Client")!
  static let updateHeader = HTTPField.Name("Zoonk-Update")!
  static let automatedTestHeader = HTTPField.Name("Zoonk-Automated-Test")!

  #if DEBUG
    static let live = ClientVersion(name: nil, update: .shared)
  #else
    static let live = ClientVersion(
      name: "ios/\(AppVersion.current)", isAutomatedTest: AppVersion.isReleaseTest, update: .shared)
  #endif

  let name: String?
  /// The API keeps the accounts a test makes out of stats, as it does for Android's robots and emulators.
  var isAutomatedTest = false
  let update: AppUpdate

  var headers: [(HTTPField.Name, String)] {
    (name.map { [(Self.requestHeader, $0)] } ?? [])
      + (isAutomatedTest ? [(Self.automatedTestHeader, "firebase-test-lab")] : [])
  }

  func heard(_ answer: String?) {
    update.heard(isRequired: answer == "required")
  }

  /// `data`'s request, when it goes to the API: files and audio load outside the generated client.
  func send<Body>(
    _ request: URLRequest, to apiURL: URL,
    with load: (URLRequest) async throws -> (Body, URLResponse)
  ) async throws -> (Body, URLResponse) {
    let request = naming(request, to: apiURL)
    let answer = try await load(request)
    heard(answer.1, of: request, to: apiURL)
    return answer
  }

  /// The request with this version's headers, when it goes to the API.
  func naming(_ request: URLRequest, to apiURL: URL) -> URLRequest {
    guard let url = request.url, Self.isAPI(url, of: apiURL) else {
      return request
    }

    var request = request
    for (header, value) in headers { request.setValue(value, forHTTPHeaderField: header.rawName) }
    return request
  }

  func heard(_ response: URLResponse, of request: URLRequest, to apiURL: URL) {
    if let url = request.url, Self.isAPI(url, of: apiURL),
      let response = response as? HTTPURLResponse
    {
      heard(response.value(forHTTPHeaderField: Self.updateHeader.rawName))
    }
  }

  static func isAPI(_ url: URL, of apiURL: URL) -> Bool {
    url.scheme == apiURL.scheme && url.host() == apiURL.host() && url.port == apiURL.port
      && url.path().hasPrefix("/v1/")
  }
}

/// Under every middleware, so an answer is heard whatever its status and before anything reads it.
struct ClientVersionTransport: ClientTransport {
  let transport: any ClientTransport
  let client: ClientVersion

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var request = request
    for (header, value) in client.headers { request.headerFields[header] = value }
    let answer = try await transport.send(
      request, body: body, baseURL: baseURL, operationID: operationID)
    client.heard(answer.0.headerFields[ClientVersion.updateHeader])
    return answer
  }
}
