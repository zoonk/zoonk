import Foundation
import Observation

typealias ReadyLesson = Components.Schemas.ReadyLesson

/// One list of ready lessons: everyone's, or a goal's wait's, which leaves the goal's own course
/// out, narrowed to course titles matching `search`.
struct ReadyLessonsQuery: Hashable, Sendable {
  var goalID: String?
  var search = ""
}

struct ReadyLessonsPage: Equatable, Sendable {
  var lessons: [ReadyLesson]
  var nextCursor: String?

  mutating func append(_ page: Self) {
    var shown = Set(lessons.map(\.lesson.id))
    lessons.append(contentsOf: page.lessons.filter { shown.insert($0.lesson.id).inserted })
    nextCursor = page.nextCursor
  }
}

struct ReadyLessonsAPI: Sendable {
  let clients: APIClientFactory

  func page(_ query: ReadyLessonsQuery, cursor: String?, token: String?) async throws
    -> ReadyLessonsPage
  {
    let search = query.search.trimmingCharacters(in: .whitespacesAndNewlines)
    let output = try await clients.perform(token: token) {
      try await $0.listReadyLessons(
        query: .init(
          cursor: cursor, goalId: query.goalID, language: OnboardingAPI.language,
          query: search.isEmpty ? nil : search))
    }

    switch output {
    case .ok(let response):
      let read = try response.body.json
      return ReadyLessonsPage(lessons: read.lessons, nextCursor: read.nextCursor)
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound:
      throw APIError.notFound
    case .badRequest, .internalServerError, .undocumented:
      throw APIError.unavailable
    }
  }
}

/// Main's ready lessons: first lessons anyone can play at once, in the app's language, a page at a
/// time. Everyone's list is the same for everyone and kept as main's catalog cache keeps it; a
/// goal's wait reads its own, which leaves the goal's own course out.
@MainActor
@Observable
final class ReadyLessonsStore {
  private(set) var loadMoreFailures: [ReadyLessonsQuery: APIError] = [:]

  @ObservationIgnored private let api: ReadyLessonsAPI
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private var lists: [ReadyLessonsQuery: Resource<ReadyLessonsPage>] = [:]

  init(api: ReadyLessonsAPI, cache: AppCache) {
    self.api = api
    self.cache = cache
  }

  func lessons(_ query: ReadyLessonsQuery) -> Resource<ReadyLessonsPage> {
    if let list = lists[query] {
      return list
    }

    let api = api
    let list: Resource<ReadyLessonsPage> =
      if query.goalID == nil {
        cache.resource(audience: .everyone, maxAge: .seconds(60 * 60), isEmpty: \.lessons.isEmpty) {
          _ in
          try await api.page(query, cursor: nil, token: nil)
        }
      } else {
        cache.resource(audience: .signedIn, domains: [.goals], isEmpty: \.lessons.isEmpty) {
          session in
          guard let session else {
            return nil
          }

          return try await api.page(query, cursor: nil, token: session.bearerToken)
        }
      }

    lists[query] = list
    return list
  }

  func loadMore(_ query: ReadyLessonsQuery) async {
    let resource = lessons(query)

    guard case .loaded(let page) = resource.state, let cursor = page.nextCursor else {
      return
    }

    let session = cache.session.authenticatedSession
    if query.goalID != nil, session == nil {
      return
    }

    let revision = resource.revision
    loadMoreFailures[query] = nil

    do {
      let next = try await api.page(
        query, cursor: cursor, token: query.goalID == nil ? nil : session?.bearerToken)

      guard resource.revision == revision else {
        return
      }

      resource.update { current in
        var updated = current
        updated.append(next)
        return updated
      }
    } catch APIError.unauthorized {
      if let session {
        await cache.session.expire(session)
      }
    } catch {
      guard resource.revision == revision, !(error is CancellationError) else {
        return
      }

      loadMoreFailures[query] = error as? APIError ?? .unavailable
    }
  }
}
