import Foundation
import HTTPTypes
import OpenAPIRuntime

struct APIRequestMiddleware: ClientMiddleware {
  static let clientFeatures = HTTPField.Name("Zoonk-Client-Features")!

  let token: String?

  func intercept(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var request = request
    // The language the app shows, so the API answers in it, not the device's first language,
    // which the app may not have. Where a request has no IP country (local runs), the API reads
    // the country from the region.
    let region = Locale.current.region.map { "-\($0.identifier)" } ?? ""
    request.headerFields[.acceptLanguage] = currentCourseCatalogLanguage() + region

    request.headerFields[Self.clientFeatures] = "map-review"

    if let token {
      request.headerFields[.authorization] = "Bearer \(token)"
    }

    return try await next(request, body, baseURL)
  }
}

/// A response that names base maps arrives with their drawings loaded or failed, so what it shows
/// is laid out once (`BaseMapStore`).
struct BaseMapMiddleware: ClientMiddleware {
  let requests: BaseMapRequests

  func intercept(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let (response, responseBody) = try await next(request, body, baseURL)

    guard operationID != "getBaseMap", response.status == .ok, let responseBody,
      response.headerFields[.contentType]?.hasPrefix("application/json") == true
    else {
      return (response, responseBody)
    }

    let data = try await Data(collecting: responseBody, upTo: .max)
    let ids = BaseMapRequests.named(in: data)

    if !ids.isEmpty {
      await requests.load(ids)
    }

    return (response, HTTPBody(data))
  }
}

/// Hears a response's `Date`, the server's clock as it answered, as this device's clock minus it.
struct ServerClockMiddleware: ClientMiddleware {
  let heard: @Sendable (TimeInterval) -> Void

  func intercept(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let (response, responseBody) = try await next(request, body, baseURL)

    if let value = response.headerFields[.date], let serverNow = try? Date(value, strategy: .http) {
      heard(Date.now.timeIntervalSince(serverNow))
    }

    return (response, responseBody)
  }
}

/// Generated clients omit a nil optional property (apple/swift-openapi-generator#419), so a PATCH
/// couldn't clear a field. A dotted key (`shape.area`) reaches into a nested object.
struct ExplicitNullMiddleware: ClientMiddleware {
  let keys: [String]

  func intercept(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard let body else {
      return try await next(request, body, baseURL)
    }

    let data = try await Data(collecting: body, upTo: 1_048_576)
    var object = try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]

    for key in keys {
      object = Self.settingNull(at: key.split(separator: ".").map(String.init), in: object)
    }

    let (request, newBody) = request.sending(try JSONSerialization.data(withJSONObject: object))
    return try await next(request, newBody, baseURL)
  }

  private static func settingNull(at path: [String], in object: [String: Any]) -> [String: Any] {
    guard let key = path.first else {
      return object
    }

    var object = object

    if path.count == 1 {
      if object[key] == nil {
        object[key] = NSNull()
      }
    } else if let nested = object[key] as? [String: Any] {
      object[key] = settingNull(at: Array(path.dropFirst()), in: nested)
    }

    return object
  }
}

/// For a header the generated client would percent-encode, such as an ETag's quotes.
struct HeaderFieldsMiddleware: ClientMiddleware {
  let fields: HTTPFields

  func intercept(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var request = request

    for field in fields {
      request.headerFields[field.name] = field.value
    }

    return try await next(request, body, baseURL)
  }
}

/// For a body the generated types can't encode, such as a nested `null`.
struct JSONBodyMiddleware: ClientMiddleware {
  let body: Data

  func intercept(
    _ request: HTTPRequest,
    body _: HTTPBody?,
    baseURL: URL,
    operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let (request, body) = request.sending(body)
    return try await next(request, body, baseURL)
  }
}

extension HTTPRequest {
  /// The generated client already set its own body's length, which would cut a longer body short.
  fileprivate func sending(_ body: Data) -> (HTTPRequest, HTTPBody) {
    var request = self
    request.headerFields[.contentLength] = String(body.count)
    return (request, HTTPBody(body))
  }
}
