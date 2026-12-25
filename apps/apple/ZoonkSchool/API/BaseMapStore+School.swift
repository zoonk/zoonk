import Foundation
import HTTPTypes
import OpenAPIRuntime
import ZoonkAPI

extension BaseMapStore {
  /// A map is the learners' own, which nobody signs in for.
  convenience init(client: SchoolsClient, cache: SchoolCache) {
    let api = BaseMapAPI { id, etag in
      try await ZoonkAPI.Client(
        serverURL: client.baseURL.appending(path: "v1"), transport: client.transport,
        middlewares: [SavedTag(etag: etag)]
      )
      .getBaseMap(path: .init(baseMapId: id))
    }

    self.init { id in
      cache.resource(audience: .everyone, maxAge: BaseMapAPI.maxAge) { _ in
        try await api.getBaseMap(id: id)
      }
    }
  }
}

private struct SavedTag: ClientMiddleware {
  let etag: String?

  func intercept(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String,
    next:
      @concurrent @Sendable (HTTPRequest, HTTPBody?, URL) async throws -> (HTTPResponse, HTTPBody?)
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var request = request
    request.headerFields[.ifNoneMatch] = etag
    return try await next(request, body, baseURL)
  }
}
