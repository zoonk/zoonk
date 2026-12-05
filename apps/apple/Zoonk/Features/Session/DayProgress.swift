import Foundation

/// Core's `StudyDayProgress`: where today's session stands after a block, decided once for every
/// client.
struct DayProgress: Decodable, Hashable, Sendable {
  enum Lead: String, Decodable, Sendable {
    case done
    case left
    /// The day holds time for lessons not on the queue yet, so it has no honest total.
    case open
    case complete
  }

  /// Static: what the completion read, never counted down here.
  struct CatchUp: Decodable, Hashable, Sendable {
    let doneToday: Int
    let lessonsLeft: Int
  }

  let catchUp: CatchUp?
  let lead: Lead
  let lessonsComing: Bool
  let percent: Int?
}

struct SessionBar: Decodable, Hashable, Sendable {
  let completed: Int
  let total: Int
}
