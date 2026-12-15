import Foundation

/// Core's `StudyDayProgress`: where today's session stands after a block, decided once for every
/// client.
public struct DayProgress: Decodable, Hashable, Sendable {
  public enum Lead: String, Decodable, Sendable {
    case done
    case left
    /// The day holds time for lessons not on the queue yet, so it has no honest total.
    case open
    case complete
  }

  /// Static: what the completion read, never counted down here.
  public struct CatchUp: Decodable, Hashable, Sendable {
    public let doneToday: Int
    public let lessonsLeft: Int

    public init(doneToday: Int, lessonsLeft: Int) {
      self.doneToday = doneToday
      self.lessonsLeft = lessonsLeft
    }
  }

  public let catchUp: CatchUp?
  public let lead: Lead
  public let lessonsComing: Bool
  public let percent: Int?

  public init(catchUp: CatchUp?, lead: Lead, lessonsComing: Bool, percent: Int?) {
    self.catchUp = catchUp
    self.lead = lead
    self.lessonsComing = lessonsComing
    self.percent = percent
  }
}

public struct SessionBar: Decodable, Hashable, Sendable {
  public let completed: Int
  public let total: Int

  public init(completed: Int, total: Int) {
    self.completed = completed
    self.total = total
  }
}
