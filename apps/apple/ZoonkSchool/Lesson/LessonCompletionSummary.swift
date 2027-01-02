/// How a school's lesson ended, and what comes after it.
struct LessonCompletionSummary: Hashable, Sendable {
  struct Next: Hashable, Sendable {
    let lesson: UnopenedLesson
    let title: String
    let picture: WirePicture?
  }

  let marks: StudyMarks
  /// How far the class is this week with this lesson counted, from 0 to 1. Nil with no goal.
  var classShare: Double?
  /// The subject's next lesson.
  var next: Next?
  /// After a course's last one.
  var certificate: EarnedCertificate?
}
