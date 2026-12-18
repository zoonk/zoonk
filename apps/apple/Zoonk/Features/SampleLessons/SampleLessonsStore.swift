import Foundation
import Observation

typealias SampleLesson = Components.Schemas.ReadyLesson

struct SampleLessonsAPI: Sendable {
  /// The screens still show a short list; the ready-lessons sheet with search replaces it.
  static let shown = 3

  let clients: APIClientFactory

  func lessons(language: String) async throws -> [SampleLesson] {
    let output = try await clients.perform(token: nil) {
      try await $0.listReadyLessons(query: .init(language: language))
    }

    switch output {
    case .ok(let response):
      return try Array(response.body.json.lessons.prefix(Self.shown))
    case .badRequest, .unauthorized, .notFound, .internalServerError, .undocumented:
      throw APIError.unavailable
    }
  }

  func lessons(goalID: String, language: String, token: String) async throws -> [SampleLesson] {
    let output = try await clients.perform(token: token) {
      try await $0.listReadyLessons(query: .init(goalId: goalID, language: language))
    }

    switch output {
    case .ok(let response):
      return try Array(response.body.json.lessons.prefix(Self.shown))
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound:
      throw APIError.notFound
    case .badRequest, .internalServerError, .undocumented:
      throw APIError.unavailable
    }
  }
}

/// Main's lessons to try: up to three first lessons anyone can play, the same for everyone in the
/// app's language. Read once and kept, as main's catalog cache keeps them. A goal's wait reads its
/// own list, which the server leaves the goal's own course out of.
@MainActor
@Observable
final class SampleLessonsStore {
  let lessons: Resource<[SampleLesson]>

  @ObservationIgnored private let api: SampleLessonsAPI
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private var goalLessons: [String: Resource<[SampleLesson]>] = [:]

  init(api: SampleLessonsAPI, cache: AppCache) {
    self.api = api
    self.cache = cache
    lessons = cache.resource(audience: .everyone, maxAge: .seconds(60 * 60)) { _ in
      try await api.lessons(language: OnboardingAPI.language)
    }
  }

  /// A goal's wait shows its own list; a screen with no goal, everyone's.
  func lessons(goalID: String?) -> Resource<[SampleLesson]> {
    guard let goalID else {
      return lessons
    }

    if let read = goalLessons[goalID] {
      return read
    }

    let api = api
    let read: Resource<[SampleLesson]> = cache.resource(audience: .signedIn, domains: [.goals]) {
      session in
      guard let session else {
        return nil
      }

      return try await api.lessons(
        goalID: goalID, language: OnboardingAPI.language, token: session.bearerToken)
    }

    goalLessons[goalID] = read
    return read
  }

  func shown(goalID: String?) -> [SampleLesson] {
    lessons(goalID: goalID).value ?? []
  }

  /// Main's choice, before the goal exists: a lesson in the language the goal is about is the one
  /// it's coming for.
  func shown(exceptLanguage language: String?) -> [SampleLesson] {
    let all = lessons.value ?? []

    guard let language else {
      return all
    }

    return all.filter { $0.course.targetLanguage != language }
  }
}
