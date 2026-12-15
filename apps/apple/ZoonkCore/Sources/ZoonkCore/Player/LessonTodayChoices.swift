import Foundation

/// Kept for the rest of the learner's day on this device, across lessons, until they take it back.
public struct LessonTodayChoices: Sendable {
  public enum Choice: String, Sendable {
    case cantListen = "zoonk:cant-listen-on"
    case cantTalk = "zoonk:cant-talk-on"
    case cantWrite = "zoonk:cant-write-on"
  }

  public let today: @Sendable () -> String
  public let read: @Sendable (Choice) -> String?
  public let write: @Sendable (Choice, String?) -> Void

  public init(
    today: @escaping @Sendable () -> String,
    read: @escaping @Sendable (Choice) -> String?,
    write: @escaping @Sendable (Choice, String?) -> Void
  ) {
    self.today = today
    self.read = read
    self.write = write
  }

  public func isChosenToday(_ choice: Choice) -> Bool {
    read(choice) == today()
  }

  public func setChosenToday(_ choice: Choice, _ chosen: Bool) {
    write(choice, chosen ? today() : nil)
  }

  /// The learner's own calendar day, as main keys it: ISO 8601 alone would read it in GMT.
  public static func day(of date: Date, in timeZone: TimeZone) -> String {
    date.formatted(Date.ISO8601FormatStyle(timeZone: timeZone).year().month().day())
  }
}

extension LessonStep {
  public var exampleLineSlot: ExplanationContent.ExampleLineSlot? {
    if case .explanation(let content) = content {
      return content.exampleLineSlot
    }

    return nil
  }
}
