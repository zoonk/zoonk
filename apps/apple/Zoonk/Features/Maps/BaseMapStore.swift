import Foundation
import HTTPTypes
import Observation
import Synchronization

/// The base maps' drawings, one cached request per map. A response that names a map (a lesson, a
/// block, a mock, a challenge, a question) waits for its drawing before it's shown
/// (`BaseMapMiddleware`), so a map figure is laid out once, with its shapes or, when the drawing
/// can't load, as its legend alone. The next response naming it asks again.
@MainActor
@Observable
final class BaseMapStore {
  /// Drawings change only with a release of the maps, and the route's ETag says when.
  private static let maxAge = Duration.seconds(24 * 60 * 60)

  private let cache: AppCache
  private let api: BaseMapAPI
  @ObservationIgnored private var maps: [String: Resource<BaseMapGeometry>] = [:]

  init(cache: AppCache, api: BaseMapAPI) {
    self.cache = cache
    self.api = api
  }

  func map(_ id: String) -> Resource<BaseMapGeometry> {
    if let resource = maps[id] {
      return resource
    }

    let resource: Resource<BaseMapGeometry> = cache.resource(
      audience: .everyone, maxAge: Self.maxAge
    ) { [api] _ in
      try await api.getBaseMap(id: id)
    }
    maps[id] = resource
    return resource
  }

  func load(_ ids: Set<String>) async {
    await withTaskGroup(of: Void.self) { group in
      for id in ids {
        let resource = map(id)
        group.addTask { await resource.load() }
      }
    }
  }
}

struct BaseMapAPI: Sendable {
  private let clients: APIClientFactory
  private let directory: URL

  init(clients: APIClientFactory, directory: URL = BaseMapAPI.defaultDirectory) {
    self.clients = clients
    self.directory = directory
  }

  static var defaultDirectory: URL {
    URL.cachesDirectory.appending(path: "BaseMaps", directoryHint: .isDirectory)
  }

  /// Asks with the saved drawing's ETag, and falls back to the saved drawing when offline.
  func getBaseMap(id: String) async throws -> BaseMapGeometry {
    let saved = savedMap(id)

    do {
      let output = try await clients.perform(
        token: nil, headers: saved?.etag.map { [.ifNoneMatch: $0] } ?? [:]
      ) {
        try await $0.getBaseMap(path: .init(baseMapId: id))
      }

      switch output {
      case .ok(let response):
        let geometry = try response.body.json
        save(SavedBaseMap(etag: response.headers.eTag, geometry: geometry), id: id)
        return geometry
      case .notModified:
        guard let saved else { throw APIError.unavailable }
        return saved.geometry
      case .notFound:
        throw APIError.notFound
      case .internalServerError, .undocumented:
        throw APIError.network
      }
    } catch APIError.network {
      guard let saved else { throw APIError.network }
      return saved.geometry
    }
  }

  private struct SavedBaseMap: Codable {
    let etag: String?
    let geometry: BaseMapGeometry
  }

  private func file(_ id: String) -> URL {
    directory.appending(path: "\(id).json")
  }

  private func savedMap(_ id: String) -> SavedBaseMap? {
    guard let data = try? Data(contentsOf: file(id)) else {
      return nil
    }

    return try? JSONDecoder().decode(SavedBaseMap.self, from: data)
  }

  private func save(_ map: SavedBaseMap, id: String) {
    guard let data = try? JSONEncoder().encode(map) else {
      return
    }

    try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    try? data.write(to: file(id), options: .atomic)
  }
}

/// The maps a response names go to the store, which is made after the clients that fetch them.
final class BaseMapRequests: Sendable {
  private let loader = Mutex<(@Sendable (Set<String>) async -> Void)?>(nil)

  func connect(_ load: @escaping @Sendable (Set<String>) async -> Void) {
    loader.withLock { $0 = load }
  }

  func load(_ ids: Set<String>) async {
    guard let load = loader.withLock({ $0 }) else { return }
    await load(ids)
  }

  /// Every `"baseMapId":"…"` in a JSON response: a map visual's or a `mapExplorer`'s.
  static func named(in data: Data) -> Set<String> {
    guard data.range(of: Data(#""baseMapId""#.utf8)) != nil else {
      return []
    }

    let text = String(decoding: data, as: UTF8.self)
    return Set(text.matches(of: #/"baseMapId"\s*:\s*"([a-z0-9-]+)"/#).map { String($0.output.1) })
  }
}
