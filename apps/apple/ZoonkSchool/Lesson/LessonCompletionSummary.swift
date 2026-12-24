/// How a school's lesson ended: each answer is one mark, with no score and no prize.
struct LessonCompletionSummary: Hashable, Sendable {
  let right: Int
  /// To see again.
  let wrong: Int
  /// Read by the teacher.
  let waiting: Int
}
