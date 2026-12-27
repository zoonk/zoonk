import UIKit

/// Each window replaces only its own pending place. An older reply can remove only the exact
/// snapshot it sent, even if a second player has since opened the lesson.
@MainActor
final class LessonPlaceSaves {
  private struct Pending: Codable, Equatable {
    struct Input: Codable, Equatable {
      let place: LessonPlace
      /// Nil until the lesson's start gives it one.
      var runId: String?
    }

    let visit: UUID
    let date: Date
    var input: Input
  }

  /// How long a place that can wait stays only on this device.
  private static let wait = Duration.seconds(10)

  private let visit = UUID()
  private let key: String
  private let defaults: UserDefaults
  private let cache: AppCache
  private let identity: AuthenticatedSession
  private let api: LessonPlayerAPI
  private let lessonId: String
  private(set) var sending: Task<Void, Never>?
  private var later: Task<Void, Never>?
  private var sentAt: ContinuousClock.Instant?

  init?(
    lessonId: String, identity: AuthenticatedSession, cache: AppCache, api: LessonPlayerAPI,
    defaults: UserDefaults, guestIds: [String] = []
  ) {
    guard let learnerId = cache.session.account?.user.id else { return nil }
    self.lessonId = lessonId
    self.identity = identity
    self.cache = cache
    self.api = api
    self.defaults = defaults
    key = "lesson.place.\(learnerId).\(lessonId)"
    takeIn(guestIds)
  }

  /// A guest's place without a run goes on as the account's they became.
  private func takeIn(_ guestIds: [String]) {
    for guestKey in guestIds.map({ "lesson.place.\($0).\(lessonId)" }) {
      let unstarted = read(guestKey).filter { $0.input.runId == nil }
      guard !unstarted.isEmpty else { continue }
      pending += unstarted
      defaults.removeObject(forKey: guestKey)
    }
  }

  private func read(_ key: String) -> [Pending] {
    guard let data = defaults.data(forKey: key),
      let saved = try? JSONDecoder().decode([Pending].self, from: data)
    else { return [] }
    return saved.filter { $0.date.timeIntervalSinceNow > -7 * 86400 }
  }

  private var pending: [Pending] {
    get { read(key) }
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
    // The server never heard of a place kept without a run, so all of it counts, not only its work.
    let unknown = pending.filter { $0.input.runId == nil && order.contains($0.input.place.stepId) }
      .map(\.input.place)
    var kept =
      (local ?? server).map { $0.adding(unknown, order: order) }
      ?? unknown.last.map { $0.adding(unknown.dropLast(), order: order) }
      ?? (latest?.retry == nil ? nil : latest)
    kept?.retry = [server?.retry, latest?.retry].compactMap { $0 }.max { $0.revision < $1.revision }
    return kept
  }

  /// `waits`: more places follow in a row, so the server gets only the latest every few seconds.
  /// Without a run it stays on the device until `start(runId:)`.
  func keep(_ place: LessonPlace, runId: String?, waits: Bool = false) {
    guard cache.session.authenticatedSession == identity else { return }
    let next = Pending(visit: visit, date: .now, input: .init(place: place, runId: runId))
    pending = pending.filter { $0.visit != visit } + [next]
    guard runId != nil else { return }

    if waits, let sentAt, sentAt.duration(to: .now) < Self.wait {
      later =
        later
        ?? Task {
          try? await Task.sleep(until: sentAt + Self.wait, clock: .continuous)
          if !Task.isCancelled { send() }
        }
    } else {
      send()
    }
  }

  /// Gives the places kept without a run the one the lesson's start gave. One on a screen the lesson
  /// no longer has would open its old version.
  func start(runId: String, order: [String]) {
    guard cache.session.authenticatedSession == identity else { return }
    pending = pending.compactMap { entry in
      guard entry.input.runId == nil else { return entry }
      guard order.contains(entry.input.place.stepId) else { return nil }
      var started = entry
      started.input.runId = runId
      return started
    }
    send()
  }

  func finished(runId: String) {
    pending.removeAll { $0.input.runId == runId }
  }

  func send() {
    later?.cancel()
    later = nil
    guard sending == nil, pending.contains(where: { $0.input.runId != nil }) else { return }
    // Leaving the app is when the latest place matters most to the learner's other devices.
    let time = BackgroundTime("Save place")
    sending = Task {
      defer {
        sending = nil
        time.end()
      }
      var tried: [Pending] = []
      // A place kept while another was on its way goes next, unless it waits its turn.
      while let next = pending.first(where: {
        $0.input.runId != nil && !tried.contains($0) && !(later != nil && $0.visit == visit)
      }), let runId = next.input.runId {
        tried.append(next)
        sentAt = .now
        let result = await cache.mutate(invalidating: [.userProgress], wrote: { $0 }) { current in
          guard current == identity else { throw CancellationError() }
          return try await api.updatePlace(
            id: lessonId, input: .init(place: next.input.place, runId: runId),
            token: current.bearerToken)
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
