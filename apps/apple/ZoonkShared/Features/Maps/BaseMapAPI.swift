import Foundation
import HTTPTypes
import OpenAPIRuntime
import Synchronization

/// The base maps' drawings, each kept on the device beside the tag that says whether it changed.
struct BaseMapAPI: Sendable {
  /// Each app asks with its own client. It sends the tag as it came: the generated client would
  /// percent-encode one given to it, and the server would never know it again.
  typealias Ask =
    @Sendable (_ id: String, _ etag: String?) async throws -> Operations.GetBaseMap.Output

  private let ask: Ask
  private let directory: URL

  init(directory: URL = BaseMapAPI.defaultDirectory, ask: @escaping Ask) {
    self.ask = ask
    self.directory = directory
  }

  /// Drawings change only with a release of the maps, and the route's ETag says when.
  static let maxAge = Duration.seconds(24 * 60 * 60)

  static var defaultDirectory: URL {
    URL.cachesDirectory.appending(path: "BaseMaps", directoryHint: .isDirectory)
  }

  /// Asks with the saved drawing's ETag, and falls back to the saved drawing when offline.
  func getBaseMap(id: String) async throws -> BaseMapGeometry {
    let saved = savedMap(id)

    do {
      switch try await ask(id, saved?.etag) {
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
