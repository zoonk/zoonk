/// The first segment of the web's path for the same screen, so a failure on both lands in one place.
enum FailureScreen: String, Sendable {
  case attendance, certificates, children, classes, help, lesson, library, messages, people
  case practice, read, results, room, subjects, talk, test, tests, today, work
  case marks = "my-marks"
  /// One message, opened by its link.
  case message = "m"

  /// The app's first page, until a screen names itself.
  static let first = Self.today
}
