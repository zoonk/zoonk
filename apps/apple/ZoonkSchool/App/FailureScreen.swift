/// The first segment of the web's path for the same screen, so a failure on both lands in one place.
enum FailureScreen: String, Sendable {
  case attendance, classes, lesson, messages, room, subjects, tests, today
}
