import UIKit

/// Each window replaces only its own pending place. An older reply can remove only the exact
/// snapshot it sent, even if a second player has since opened the lesson.
@MainActor
final class LessonPlaceSaves {
  private struct Pending: Codable, Equatable {
    let visit: UUID
    let date: Date
    let input: Components.Schemas.LessonPlaceInput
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

  /// `waits`: more places follow in a row, so the server gets only the latest every few seconds.
  func keep(_ place: LessonPlace, runId: String, waits: Bool = false) {
    guard cache.session.authenticatedSession == identity else { return }
    let next = Pending(visit: visit, date: .now, input: .init(place: place, runId: runId))
    pending = pending.filter { $0.visit != visit } + [next]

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

  func finished(runId: String) {
    pending.removeAll { $0.input.runId == runId }
  }

  func send() {
    later?.cancel()
    later = nil
    guard sending == nil, !pending.isEmpty else { return }
    var background = UIBackgroundTaskIdentifier.invalid
    func endBackground() {
      guard background != .invalid else { return }
      UIApplication.shared.endBackgroundTask(background)
      background = .invalid
    }
    // Leaving the app is when the latest place matters most to the learner's other devices.
    background = UIApplication.shared.beginBackgroundTask(
      withName: "Save place", expirationHandler: endBackground)
    sending = Task {
      defer {
        sending = nil
        endBackground()
      }
      var tried: [Pending] = []
      // A place kept while another was on its way goes next, unless it waits its turn.
      while let next = pending.first(where: {
        !tried.contains($0) && !(later != nil && $0.visit == visit)
      }) {
        tried.append(next)
        sentAt = .now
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
