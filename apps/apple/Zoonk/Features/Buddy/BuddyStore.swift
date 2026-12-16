import Foundation
import Observation

@MainActor
@Observable
final class BuddyStore {
  let status: Resource<BuddyStatus>
  let collection: Resource<BuddyCollection>
  /// The challenges won, newest first, a page at a time.
  let wins: Resource<ChallengeWinsPage>
  /// A goal's next page of conversations, while it loads or once it didn't.
  private(set) var nextConversations: [String: NextPageLoad] = [:]
  /// The next page of wins, while it loads or once it didn't.
  private(set) var nextWins: NextPageLoad?

  @ObservationIgnored private let api: any BuddyAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let saves: LearnerSaves
  @ObservationIgnored private var latestSave = 0
  @ObservationIgnored private var latestWear = 0
  @ObservationIgnored private var wearsSaving = 0
  /// The pair the server last took, which a failed wear puts back.
  @ObservationIgnored private var confirmedWear:
    (status: BuddyGlasses?, collection: BuddyCollection.WornPayload?) = (nil, nil)
  @ObservationIgnored private var conversationLists: [String: Resource<BuddyConversations>] = [:]

  init(api: any BuddyAPIClient, cache: AppCache) {
    self.api = api
    self.cache = cache
    saves = LearnerSaves(cache: cache)

    status = cache.resource(
      audience: .signedIn, domains: [.goals, .learningProfile, .userProgress, .userSession]
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.status(
        timeZone: TimeZone.current.identifier, token: session.bearerToken)
    }

    collection = cache.resource(
      audience: .signedIn,
      domains: [
        .buddyConversations, .goals, .learningProfile, .savedMindMaps, .userProgress, .userSession,
        .userSubscription,
      ]
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.collection(token: session.bearerToken)
    }

    wins = cache.resource(
      audience: .signedIn, domains: [.userProgress, .userSession], isEmpty: \.wins.isEmpty
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.wins(cursor: nil, token: session.bearerToken)
    }
  }

  /// The goal's conversations, the latest asked in first, with the one a visit opens.
  func conversations(goalId: String) -> Resource<BuddyConversations> {
    if let list = conversationLists[goalId] {
      return list
    }

    let api = api
    let list: Resource<BuddyConversations> = cache.resource(
      audience: .signedIn, domains: [.buddyConversations], isEmpty: \.conversations.isEmpty
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.conversations(goalId: goalId, cursor: nil, token: session.bearerToken)
    }

    conversationLists[goalId] = list
    return list
  }

  /// A conversation asked in since the first page moved to its top, so one already shown isn't
  /// added again.
  func loadMoreConversations(goalId: String) async {
    let list = conversations(goalId: goalId)

    guard case .loaded(let page) = list.state, let cursor = page.nextCursor,
      nextConversations[goalId] != .loading, let session = cache.session.authenticatedSession
    else {
      return
    }

    let revision = list.revision
    nextConversations[goalId] = .loading
    defer {
      if nextConversations[goalId] == .loading {
        nextConversations[goalId] = nil
      }
    }

    do {
      let next = try await api.conversations(
        goalId: goalId, cursor: cursor, token: session.bearerToken)

      guard list.revision == revision else {
        return
      }

      list.update { current in
        var shown = Set(current.conversations.map(\.id))
        var page = current
        page.conversations += next.conversations.filter { shown.insert($0.id).inserted }
        page.nextCursor = next.nextCursor
        return page
      }
    } catch APIError.unauthorized {
      await cache.session.expire(session)
    } catch {
      guard list.revision == revision, !(error is CancellationError) else {
        return
      }

      nextConversations[goalId] = .failed
    }
  }

  func deleteConversation(goalId: String, id: String, tutor: TutorStore) async -> MutationResult<
    Void
  > {
    await saves.save { [api, cache] in
      let result = await cache.mutate(invalidating: [.goals]) { session in
        try await api.deleteConversation(
          goalId: goalId, conversationId: id, token: session.bearerToken)
      }
      if case .done = result {
        tutor.forget(.plan(goalId: goalId, conversationId: id))
        let list = self.conversations(goalId: goalId)
        list.update { page in
          var page = page
          page.conversations.removeAll { $0.id == id }
          if page.currentId == id { page.currentId = nil }
          return page
        }
        list.invalidate()
      }
      return result
    }
  }

  /// Earlier wins, after the ones shown; one already listed isn't added again.
  func loadMoreWins() async {
    guard case .loaded(let page) = wins.state, let cursor = page.nextCursor, nextWins != .loading,
      let session = cache.session.authenticatedSession
    else {
      return
    }

    let revision = wins.revision
    nextWins = .loading
    defer {
      if nextWins == .loading {
        nextWins = nil
      }
    }

    do {
      let next = try await api.wins(cursor: cursor, token: session.bearerToken)

      guard wins.revision == revision else {
        return
      }

      wins.update { current in
        var shown = Set(current.wins.map(\.id))
        var page = current
        page.wins += next.wins.filter { shown.insert($0.id).inserted }
        page.nextCursor = next.nextCursor
        return page
      }
    } catch APIError.unauthorized {
      await cache.session.expire(session)
    } catch {
      guard wins.revision == revision, !(error is CancellationError) else {
        return
      }

      nextWins = .failed
    }
  }

  /// Saves even when the screen that asked goes away first. A failed save puts the buddy before
  /// back, and only the latest save can report a failure: false when it did.
  @discardableResult
  func save(_ choice: BuddyChoice) async -> Bool {
    guard choice.input != nil else { return false }
    latestSave += 1
    let request = latestSave
    let previous = status.value?.buddy
    status.update { status in
      var status = status
      status.buddy = .init(
        glasses: .init(rawValue: choice.glasses.rawValue) ?? .round,
        kind: .init(rawValue: choice.kind.rawValue) ?? .zu,
        name: choice.name,
        picked: true)
      return status
    }

    let result = await saves.save { [api, cache] in
      let result = await cache.mutate(invalidating: [.learningProfile]) { identity in
        try await api.save(choice, token: identity.bearerToken)
      }

      if request == self.latestSave, case .failed = result, let previous {
        self.status.update { status in
          var status = status
          status.buddy = previous
          return status
        }
      }

      return result
    }

    guard request == latestSave, case .failed = result else {
      return true
    }

    return false
  }

  /// The buddy has them on at once, here and in the collection. Wears save in the order tapped; when
  /// the latest fails, the buddy puts back the last pair the server took.
  func wear(_ glasses: BuddyGlasses) async -> MutationResult<Void> {
    latestWear += 1
    let request = latestWear

    if wearsSaving == 0 {
      confirmedWear = (status.value?.buddy.glasses, collection.value?.worn)
    }

    wearsSaving += 1
    defer { wearsSaving -= 1 }
    let pair = BuddyCollection.WornPayload(rawValue: glasses.rawValue)
    show(status: glasses, collection: pair)

    return await saves.save { [api, cache] in
      let result = await cache.mutate(invalidating: [.learningProfile]) { identity in
        try await api.wear(glasses, token: identity.bearerToken)
      }

      switch result {
      case .done:
        self.confirmedWear = (glasses, pair)
      case .failed where request == self.latestWear:
        self.show(status: self.confirmedWear.status, collection: self.confirmedWear.collection)
      case .failed, .obsolete:
        break
      }

      return result
    }
  }

  private func show(status worn: BuddyGlasses?, collection pair: BuddyCollection.WornPayload?) {
    if let worn {
      status.update { status in
        var status = status
        status.buddy.glasses = worn
        return status
      }
    }

    if let pair {
      collection.update { collection in
        var collection = collection
        collection.worn = pair
        return collection
      }
    }
  }

  /// Saves even when the screen that asked goes away first, which then gets `.obsolete`.
  func answer(_ insight: MemoryInsight) async -> MutationResult<MemoryInsight?> {
    await saves.save { [api, cache] in
      await cache.mutate(invalidating: [.goals, .learnerModel, .memory, .userSession]) { identity in
        try await api.answer(insightId: insight.id, token: identity.bearerToken)
      }
    }
  }
}

enum NextPageLoad: Equatable {
  case loading
  case failed
}
