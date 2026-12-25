import Foundation

struct BlockMoment: Decodable, Hashable, Sendable {
  let blockId: String
  let brainPower: Int
  let ceremony: Milestone?
  let certificates: [CertificateFacts]
  let completedMissions: [StudyMission.Kind]
  let correct: Int?
  let finishedChapter: Components.Schemas.FinishedChapter?
  let goalId: String?
  /// Nil for a goal that isn't active.
  let goalNext: GoalNext?
  /// The lesson-start cap holding the next stop.
  let held: HeldStart?
  let missions: [StudyMission]
  let netScore: Int?
  let reached: DayResult.Reached?
  let story: CompletionStory?
  let total: Int?
  /// The onboarding missions after the task, naming those it finished: one screen each in its
  /// story.
  var onboardingMissions: OnboardingMissions? = nil

  func storyBeats() -> [StoryBeat] {
    if let story {
      return story.shownBeats.telling(onboardingMissions)
    }

    let done = StoryBeat.Done(
      id: "done:\(blockId)", brainPower: brainPower, correct: correct ?? 0, total: total ?? 0,
      netScore: netScore, taskKind: .practice)

    return [.done(done)]
      + StoryBeat.earned(
        from: day, chapter: finishedChapter.map { ($0.chapterId, $0.title) }, id: blockId)
  }

  var day: DayResult {
    DayResult(
      ceremony: ceremony,
      certificates: certificates,
      missionMoment: completedMissions.isEmpty
        ? nil
        : DayResult.MissionMoment(
          completed: completedMissions, missions: missions),
      onboardingMissions: onboardingMissions, reached: reached)
  }
}

/// `key` is the belt color, the glasses, the stage, or `trapHunter:<boss>` for a badge.
struct Milestone: Decodable, Hashable, Identifiable, Sendable {
  let id: String
  let key: String
  let kind: String
}

extension Milestone {
  init(_ milestone: Components.Schemas.Milestone) {
    self.init(id: milestone.id, key: milestone.key, kind: milestone.kind.rawValue)
  }
}
