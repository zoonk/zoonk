/// The first segment of the web's path for the same screen, so a failure on both lands in one place.
enum FailureScreen: String, Sendable {
  case certificates, classes, help, lesson, messages, practice, read, subjects, talk, test, today,
    work
  case marks = "my-marks"
}
