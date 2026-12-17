import Foundation
import Observation

typealias SampleLesson = Components.Schemas.SampleLesson

struct SampleLessonsAPI: Sendable {
  let clients: APIClientFactory

  func lessons(language: String) async throws -> [SampleLesson] {
    let output = try await clients.perform(token: nil) {
      try await $0.listSampleLessons(query: .init(language: language))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.lessons
    case .badRequest, .internalServerError, .undocumented:
      throw APIError.unavailable
    }
  }
}

/// Main's lessons to try: up to three first lessons anyone can play, the same for everyone in the
/// app's language. Read once and kept, as main's catalog cache keeps them.
@MainActor
@Observable
final class SampleLessonsStore {
  let lessons: Resource<[SampleLesson]>

  init(api: SampleLessonsAPI, cache: AppCache) {
    lessons = cache.resource(audience: .everyone, maxAge: .seconds(60 * 60)) { _ in
      try await api.lessons(language: OnboardingAPI.language)
    }
  }

  /// In a wait, the goal's own course is left out: its lesson 1 is the one coming.
  func lessons(except goal: WaitingGoal?) -> [SampleLesson] {
    let all = lessons.value ?? []

    guard let goal else {
      return all
    }

    return all.filter { lesson in
      lesson.course.id != goal.primaryCourseID
        && (lesson.course.targetLanguage == nil
          || lesson.course.targetLanguage != goal.targetLanguage)
    }
  }
}

/// What a wait knows of the goal it waits for, to leave its course out of the lessons to try.
struct WaitingGoal: Equatable {
  let primaryCourseID: String?
  let targetLanguage: String?
}

extension GoalOnboarding {
  var waitingGoal: WaitingGoal {
    WaitingGoal(primaryCourseID: goal.primaryCourseId, targetLanguage: goal.targetLanguage)
  }
}
