/// How a school's lesson ended, and what comes after it.
struct LessonCompletionSummary: Hashable, Sendable {
  struct Next: Hashable, Sendable {
    let lesson: UnopenedLesson
    let title: String
    let picture: WirePicture?
  }

  let marks: StudyMarks
  /// The subject's next lesson.
  var next: Next?
  /// After a course's last one.
  var certificate: EarnedCertificate?
}
