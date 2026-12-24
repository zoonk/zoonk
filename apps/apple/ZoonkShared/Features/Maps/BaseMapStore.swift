import Observation

/// The base maps' drawings, one cached request per map. A response that names a map (a lesson, a
/// block, a mock, a challenge, a question) waits for its drawing before it's shown, so a map figure
/// is laid out once, with its shapes or, when the drawing can't load, as its legend alone. The next
/// response naming it asks again.
@MainActor
@Observable
final class BaseMapStore {
  private let read: (_ id: String) -> Resource<BaseMapGeometry>
  @ObservationIgnored private var maps: [String: Resource<BaseMapGeometry>] = [:]

  /// `read` makes a map's request, once for each map.
  init(read: @escaping (_ id: String) -> Resource<BaseMapGeometry>) {
    self.read = read
  }

  func map(_ id: String) -> Resource<BaseMapGeometry> {
    if let resource = maps[id] {
      return resource
    }

    let resource = read(id)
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
