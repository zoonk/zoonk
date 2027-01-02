import Foundation
import HTTPTypes
import ZoonkAPI

extension BaseMapStore {
  /// A map is the learners' own, which nobody signs in for.
  convenience init(client: SchoolsClient, cache: SchoolCache) {
    let api = BaseMapAPI { id, etag in
      try await ZoonkAPI.Client(
        serverURL: client.baseURL.appending(path: "v1"), transport: client.transport,
        middlewares: [HeaderFieldsMiddleware(fields: etag.map { [.ifNoneMatch: $0] } ?? [:])]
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
