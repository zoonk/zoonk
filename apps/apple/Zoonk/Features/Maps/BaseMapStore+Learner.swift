import Foundation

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
    self.init(directory: directory) { input in
      try await clients.perform(token: nil) { try await $0.getBaseMap(input) }
    }
  }
}
