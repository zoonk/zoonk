import Foundation

typealias LessonPlayerState = LessonPlayerEngine<LessonCompletionSummary>

struct LessonCompletionSummary: Hashable, Sendable {
  let brainPower: Int
  let totalBrainPower: Double
  let correctCount: Int
  let incorrectCount: Int
  let energyDelta: Double
  let isFirstCompletion: Bool
  let day: DayResult?
  /// When the lesson was one of the session's blocks.
  let block: BlockMoment?
  let finishedChapter: Components.Schemas.FinishedChapter?
  /// Set when this was the goal's first lesson, started before the learner saw their plan.
  var planReveal: PlanRevealLead?
  /// After a run of easy lessons: a check that can skip what the learner already knows.
  var placementOffer: LevelCheckOffer?
  var story: CompletionStory?
  /// The onboarding missions after the lesson, naming those it finished.
  var onboardingMissions: OnboardingMissions?
}

extension PlayableLesson {
  var openingMap: LessonSummary? {
    guard let summary,
      summary.ideas.allSatisfy({
        !($0.about ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      })
    else { return nil }

    return summary
  }
}
