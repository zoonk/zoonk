import Foundation

/// Each window replaces only its own pending place. An older reply can remove only the exact
/// snapshot it sent, even if a second player has since opened the lesson.
@MainActor
final class LessonPlaceSaves {
  private struct Pending: Codable, Equatable {
    let visit: UUID
    let date: Date
    let input: Components.Schemas.LessonPlaceInput
  }

  private let visit = UUID()
  private let key: String
  private let defaults: UserDefaults
  private let cache: AppCache
  private let identity: AuthenticatedSession
  private let api: LessonPlayerAPI
  private let lessonId: String
  private(set) var sending: Task<Void, Never>?

  init?(
    lessonId: String, identity: AuthenticatedSession, cache: AppCache, api: LessonPlayerAPI,
    defaults: UserDefaults
  ) {
    guard let learnerId = cache.session.account?.user.id else { return nil }
    self.lessonId = lessonId
    self.identity = identity
    self.cache = cache
    self.api = api
    self.defaults = defaults
    key = "lesson.place.\(learnerId).\(lessonId)"
  }

  private var pending: [Pending] {
    get {
      guard let data = defaults.data(forKey: key),
        let saved = try? JSONDecoder().decode([Pending].self, from: data)
      else { return [] }
      return saved.filter { $0.date.timeIntervalSinceNow > -7 * 86400 }
    }
    set {
      if newValue.isEmpty {
        defaults.removeObject(forKey: key)
      } else if let data = try? JSONEncoder().encode(newValue) {
        defaults.set(data, forKey: key)
      }
    }
  }

  func restoring(_ server: LessonPlace?, order: [String]) -> LessonPlace? {
    let local = pending.compactMap { entry -> LessonPlace? in
      let place = entry.input.place
      guard place.view == .exercise, place.draft != nil else { return nil }
      guard let index = order.firstIndex(of: place.stepId) else { return nil }
      if let server {
        guard !server.atMap else { return nil }
        if server.round == place.round && server.stepId == place.stepId {
          guard server.view != .debrief,
            (server.draft?.revision ?? 0) < (place.draft?.revision ?? 0)
          else { return nil }
        } else if server.round == 1
          || (place.round != 1 && (order.firstIndex(of: server.stepId) ?? 0) > index)
        {
          return nil
        }
      }
      return place
    }.max { ($0.draft?.revision ?? 0) < ($1.draft?.revision ?? 0) }
    let latest = pending.map(\.input.place).filter { order.contains($0.stepId) }
      .max { ($0.retry?.revision ?? 0) < ($1.retry?.revision ?? 0) }
    var kept = local ?? server ?? (latest?.retry == nil ? nil : latest)
    kept?.retry = [server?.retry, latest?.retry].compactMap { $0 }.max { $0.revision < $1.revision }
    return kept
  }

  func keep(_ place: LessonPlace, runId: String) {
    guard cache.session.authenticatedSession == identity else { return }
    let next = Pending(visit: visit, date: .now, input: .init(place: place, runId: runId))
    pending = pending.filter { $0.visit != visit } + [next]
    send()
  }

  func finished(runId: String) {
    pending.removeAll { $0.input.runId == runId }
  }

  func send() {
    guard sending == nil, !pending.isEmpty else { return }
    sending = Task {
      defer { sending = nil }
      var tried: [Pending] = []
      while let next = pending.first(where: { !tried.contains($0) }) {
        tried.append(next)
        let result = await cache.mutate(invalidating: [.userProgress], wrote: { $0 }) { current in
          guard current == identity else { throw CancellationError() }
          return try await api.updatePlace(
            id: lessonId, input: next.input, token: current.bearerToken)
        }
        switch result {
        case .done: pending.removeAll { $0 == next }
        case .failed: continue
        case .obsolete: return
        }
      }
    }
  }
}
