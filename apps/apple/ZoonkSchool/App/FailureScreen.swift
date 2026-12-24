/// The first segment of the web's path for the same screen, so a failure on both lands in one place.
enum FailureScreen: String, Sendable {
  case attendance, certificates, classes, lesson, messages, practice, read, room, subjects, talk
  case test, tests, today, work
  case marks = "my-marks"
}
