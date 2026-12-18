import Foundation

struct SavedLessonsAPI: SavedLessonsAPIClient {
  let clients: APIClientFactory
  /// Saving a lesson is a Study tools step, which can finish the mission.
  var moments: MissionMomentInbox?

  func list(token: String, goalId: String) async throws -> [SavedLesson] {
    try await clients.perform(token: token) { client in
      switch try await client.listSavedLessons(path: .init(goalId: goalId)) {
      case .ok(let response):
        return try response.body.json.lessons.map { lesson in
          SavedLesson(
            lessonId: lesson.lessonId, title: lesson.title, chapterTitle: lesson.chapterTitle,
            available: lesson.available)
        }
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func save(token: String, goalId: String, lessonId: String, saved: Bool) async throws -> Bool {
    try await clients.perform(token: token) { client in
      let input = Components.Schemas.SaveLessonInput(lessonId: lessonId, saved: saved)

      switch try await client.saveLesson(
        path: .init(goalId: goalId), body: .json(input))
      {
      case .ok(let response):
        let state = try response.body.json
        await moments?.hear(state.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
        return state.saved
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }
}
