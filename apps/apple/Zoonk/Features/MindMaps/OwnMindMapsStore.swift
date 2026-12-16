import Foundation
import Observation

/// What the learner asked a map of. Its key makes the ask once: sent again after a lost answer, the
/// server answers with the same map and counts nothing more.
struct MindMapAsk: Equatable, Sendable {
  let clientKey: String
  let words: String?
  let sourceIds: [String]

  init(words: String?, sourceIds: [String], clientKey: String = UUID().uuidString.lowercased()) {
    self.clientKey = clientKey
    self.words = words
    self.sourceIds = sourceIds
  }
}

/// The learner's own maps, public maps' pages and maps shared by link. Nothing is made on a
/// screen's load: only a learner's tap asks for a map.
@MainActor
@Observable
final class OwnMindMapsStore {
  @ObservationIgnored private let api: any OwnMindMapsAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let poll: Duration
  @ObservationIgnored private let saves: LearnerSaves
  @ObservationIgnored private var listResource: Resource<OwnMindMapList>?
  @ObservationIgnored private var maps: [String: Resource<OwnMindMap>] = [:]
  @ObservationIgnored private var publicMaps: [String: Resource<PublicMindMap>] = [:]
  @ObservationIgnored private var sharedMaps: [String: Resource<SharedMindMap>] = [:]
  @ObservationIgnored private var librarySaves: [String: Resource<LibraryMindMapSave>] = [:]
  /// A request's answer, shown at its address before the address is read.
  @ObservationIgnored private var answered: [String: OwnMindMap] = [:]

  init(api: any OwnMindMapsAPIClient, cache: AppCache, poll: Duration = .seconds(3)) {
    self.api = api
    self.cache = cache
    self.poll = poll
    saves = LearnerSaves(cache: cache)
  }

  var list: Resource<OwnMindMapList> {
    if let listResource {
      return listResource
    }

    let api = api
    let resource: Resource<OwnMindMapList> = cache.resource(
      audience: .signedIn, domains: [.ownMindMaps], isEmpty: \.mindMaps.isEmpty
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.list(token: session.bearerToken)
    }

    listResource = resource
    return resource
  }

  func map(id: String) -> Resource<OwnMindMap> {
    if let map = maps[id] {
      return map
    }

    let api = api
    let map: Resource<OwnMindMap> = cache.resource(audience: .signedIn, domains: [.ownMindMaps]) {
      [weak self] session in
      guard let session else {
        return nil
      }

      if let answer = self?.answered.removeValue(forKey: id) {
        return answer
      }

      return try await api.map(token: session.bearerToken, id: id)
    }

    maps[id] = map
    return map
  }

  func publicMap(slug: String) -> Resource<PublicMindMap> {
    if let map = publicMaps[slug] {
      return map
    }

    let api = api
    let map: Resource<PublicMindMap> = cache.resource(audience: .everyone) { session in
      try await api.publicMap(token: session?.bearerToken, slug: slug)
    }

    publicMaps[slug] = map
    return map
  }

  func sharedMap(code: String) -> Resource<SharedMindMap> {
    if let map = sharedMaps[code] {
      return map
    }

    let api = api
    // Read again on each visit: sharing can stop at any time.
    let map: Resource<SharedMindMap> = cache.resource(audience: .everyone, maxAge: .zero) { _ in
      try await api.sharedMap(code: code)
    }

    sharedMaps[code] = map
    return map
  }

  func sharedPicture(code: String) -> URL {
    api.sharedPicture(code: code)
  }

  /// Whether the learner keeps this public map, asked for that map alone once its page shows.
  func librarySave(slug: String) -> Resource<LibraryMindMapSave> {
    if let save = librarySaves[slug] {
      return save
    }

    let api = api
    let save: Resource<LibraryMindMapSave> = cache.resource(
      audience: .signedIn, domains: [.ownMindMaps]
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.librarySave(token: session.bearerToken, slug: slug)
    }

    librarySaves[slug] = save
    return save
  }

  /// One tap's ask. The answer shows at the map's address at once, so a map already made opens
  /// without a wait.
  func make(_ ask: MindMapAsk) async -> MutationResult<MindMapMakeAnswer> {
    let api = api
    let result = await cache.mutate(
      invalidating: [.ownMindMaps, .allowance],
      wrote: \.isMade
    ) { identity in
      try await api.make(
        token: identity.bearerToken, clientKey: ask.clientKey, words: ask.words,
        sourceIds: ask.sourceIds)
    }

    if case .done(.made(let map)) = result {
      show(map)
    }

    return result
  }

  /// A failed map's Try again: the learner's own request sent again, its files included. The answer
  /// shows at the map's address at once.
  func retry(id: String, clientKey: String) async -> MutationResult<MindMapMakeAnswer> {
    let api = api
    let result = await cache.mutate(
      invalidating: [.ownMindMaps, .allowance],
      wrote: \.isMade
    ) { identity in
      try await api.retry(token: identity.bearerToken, id: id, clientKey: clientKey)
    }

    if case .done(.made(let map)) = result {
      show(map)
    }

    return result
  }

  /// Reads the map every few seconds while it's read or drawn, as the API asks; ends when it
  /// isn't, or when the screen goes. A read that doesn't come through keeps what's shown and tries
  /// again on the next beat.
  func follow(id: String) async {
    let map = map(id: id)

    while map.value?.status.isOnItsWay == true {
      do {
        try await Task.sleep(for: poll)
      } catch {
        return
      }

      map.invalidate()
      await map.refresh()
    }

    // The list shows it finished.
    listResource?.invalidate()
  }

  /// One follower for the list while any of its maps is on its way; it ends once none is, or when
  /// the page goes.
  func followList() async {
    while list.value?.mindMaps.contains(where: \.status.isOnItsWay) == true {
      do {
        try await Task.sleep(for: poll)
      } catch {
        return
      }

      list.invalidate()
      await list.refresh()
    }
  }

  func delete(id: String) async -> Bool {
    let result = await saves.save { [self] in
      let result = await cache.mutate(invalidating: [.ownMindMaps]) { [api] identity in
        try await api.delete(token: identity.bearerToken, id: id)
      }

      if case .done = result {
        listResource?.update { OwnMindMapList(mindMaps: $0.mindMaps.filter { $0.id != id }) }

        for save in librarySaves.values where save.value?.mindMapID == id {
          save.update { _ in LibraryMindMapSave(mindMapID: nil) }
        }
      }

      return result
    }

    guard case .done = result else {
      return false
    }

    return true
  }

  /// The address to share: a public map's page at once, a private map's link made once and kept
  /// until sharing stops.
  func share(id: String) async -> MindMapShare? {
    let result = await saves.save { [self] in
      let result = await cache.mutate { [api] identity in
        try await api.share(token: identity.bearerToken, id: id)
      }

      if case .done(let share) = result {
        showSharing(share.shareCode, id: id)
      }

      return result
    }

    guard case .done(let share) = result else {
      return nil
    }

    return share
  }

  func stopSharing(id: String) async -> Bool {
    let result = await saves.save { [self] in
      let result = await cache.mutate { [api] identity in
        try await api.stopSharing(token: identity.bearerToken, id: id)
      }

      if case .done = result {
        showSharing(nil, id: id)
      }

      return result
    }

    guard case .done = result else {
      return false
    }

    return true
  }

  /// Keeps a public map in the learner's list; saving it again changes nothing.
  func save(slug: String) async -> Bool {
    let result = await saves.save { [self] in
      let result = await cache.mutate(invalidating: [.ownMindMaps]) { [api] identity in
        try await api.save(token: identity.bearerToken, slug: slug)
      }

      if case .done(let map) = result {
        librarySave(slug: slug).update { _ in LibraryMindMapSave(mindMapID: map.id) }
      }

      return result
    }

    guard case .done = result else {
      return false
    }

    return true
  }

  private func show(_ map: OwnMindMap) {
    let resource = self.map(id: map.id)

    if resource.value != nil {
      resource.update { _ in map }
    } else {
      answered[map.id] = map
    }
  }

  private func showSharing(_ code: String?, id: String) {
    maps[id]?.update { $0.sharing(code) }
    listResource?.update { list in
      OwnMindMapList(mindMaps: list.mindMaps.map { $0.id == id ? $0.sharing(code) : $0 })
    }
  }
}
