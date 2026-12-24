import Foundation
import OpenAPIRuntime
import ZoonkAPI

extension BaseMapStore {
  /// A map is the learners' own, which nobody signs in for.
  convenience init(client: SchoolsClient, cache: SchoolCache) {
    let maps = ZoonkAPI.Client(
      serverURL: client.baseURL.appending(path: "v1"), transport: client.transport)
    let api = BaseMapAPI { try await maps.getBaseMap($0) }

    self.init { id in
      cache.resource(audience: .everyone, maxAge: BaseMapAPI.maxAge) { _ in
        try await api.getBaseMap(id: id)
      }
    }
  }
}
