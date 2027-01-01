import Foundation

/// Where someone left each lesson of companies' pages. Only the device knows, with an account or
/// without one.
@MainActor
public final class LeftCompanyLessons {
  struct Place: Codable, Equatable {
    let stepID: String
    /// The pick of each guess checked before then, which is empty for one left out.
    let guesses: [String: String]
  }

  private struct Left: Codable {
    let at: Date
    let place: Place
  }

  private static let key = "brands.leftLessons"
  /// Long enough to come back to a course, and not to what someone forgot they started.
  private static let kept: TimeInterval = 30 * 24 * 60 * 60

  private let defaults: UserDefaults
  private let now: () -> Date

  public init(defaults: UserDefaults, now: @escaping () -> Date = { .now }) {
    self.defaults = defaults
    self.now = now
  }

  func place(in lessonID: String) -> Place? { lessons[lessonID]?.place }

  func keep(_ place: Place, in lessonID: String) {
    lessons[lessonID] = Left(at: now(), place: place)
  }

  func forget(_ lessonID: String) { lessons[lessonID] = nil }

  private var lessons: [String: Left] {
    get {
      let read = defaults.data(forKey: Self.key).flatMap {
        try? JSONDecoder().decode([String: Left].self, from: $0)
      }
      return (read ?? [:]).filter { now().timeIntervalSince($0.value.at) < Self.kept }
    }
    set { defaults.set(try? JSONEncoder().encode(newValue), forKey: Self.key) }
  }
}
