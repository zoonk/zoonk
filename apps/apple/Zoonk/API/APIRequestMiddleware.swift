import Foundation
import HTTPTypes
import OpenAPIRuntime

extension HeaderFieldsMiddleware {
  static func learner(token: String?) -> Self {
    // The language the app shows, so the API answers in it, not the device's first language,
    // which the app may not have. Where a request has no IP country (local runs), the API reads
    // the country from the region.
    let region = Locale.current.region.map { "-\($0.identifier)" } ?? ""
    var fields: HTTPFields = [.acceptLanguage: currentCourseCatalogLanguage() + region]
    fields[.authorization] = token.map { "Bearer \($0)" }
    return Self(fields: fields)
  }
}

/// Hears a response's `Date`, the server's clock as it answered, as this device's clock minus it.
struct ServerClockMiddleware: AnswerMiddleware {
  let heard: @Sendable (TimeInterval) -> Void

  func incoming(_ response: HTTPResponse, _ body: HTTPBody?, to _: String) -> (
    HTTPResponse, HTTPBody?
  ) {
    if let value = response.headerFields[.date], let serverNow = try? Date(value, strategy: .http) {
      heard(Date.now.timeIntervalSince(serverNow))
    }

    return (response, body)
  }
}

/// Generated clients omit a nil optional property (apple/swift-openapi-generator#419), so a PATCH
/// couldn't clear a field. A dotted key (`shape.area`) reaches into a nested object.
struct ExplicitNullMiddleware: RequestMiddleware {
  let keys: [String]

  func outgoing(_ request: HTTPRequest, _ body: HTTPBody?) async throws -> (HTTPRequest, HTTPBody?)
  {
    guard let body else {
      return (request, nil)
    }

    let data = try await Data(collecting: body, upTo: 1_048_576)
    var object = try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]

    for key in keys {
      object = Self.settingNull(at: key.split(separator: ".").map(String.init), in: object)
    }

    return request.sending(try JSONSerialization.data(withJSONObject: object))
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

/// For a body the generated types can't encode, such as a nested `null`.
struct JSONBodyMiddleware: RequestMiddleware {
  let body: Data

  func outgoing(_ request: HTTPRequest, _: HTTPBody?) -> (HTTPRequest, HTTPBody?) {
    request.sending(body)
  }
}

extension HTTPRequest {
  /// The generated client already set its own body's length, which would cut a longer body short.
  fileprivate func sending(_ body: Data) -> (HTTPRequest, HTTPBody?) {
    var request = self
    request.headerFields[.contentLength] = String(body.count)
    return (request, HTTPBody(body))
  }
}
