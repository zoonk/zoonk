/// `checked` is read-only, with the expected end state next to the learner's. `explore` is a template
/// on an explanation screen: nothing is asked or graded.
public enum ActivityPhase: Hashable, Sendable {
  case answering
  case checked(isCorrect: Bool)
  case explore
}
