import Foundation
import HTTPTypes

extension BaseMapStore {
  convenience init(cache: AppCache, api: BaseMapAPI) {
    self.init { id in
      cache.resource(audience: .everyone, maxAge: BaseMapAPI.maxAge) { _ in
        try await api.getBaseMap(id: id)
      }
    }
  }
}

extension BaseMapAPI {
  init(clients: APIClientFactory, directory: URL = BaseMapAPI.defaultDirectory) {
    self.init(directory: directory) { id, etag in
      try await clients.perform(
        token: nil, headers: etag.map { [.ifNoneMatch: $0] } ?? [:]
      ) {
        try await $0.getBaseMap(path: .init(baseMapId: id))
      }
    }
  }
}
