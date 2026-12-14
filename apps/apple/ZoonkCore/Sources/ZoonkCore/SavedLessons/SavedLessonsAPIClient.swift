import Foundation

public protocol SavedLessonsAPIClient: Sendable {
  /// Newest save first.
  func list(token: String, goalId: String) async throws -> [SavedLesson]
  /// Desired state: saving twice keeps one save, and its first time. Answers whether it's saved now.
  func save(token: String, goalId: String, lessonId: String, saved: Bool) async throws -> Bool
}
