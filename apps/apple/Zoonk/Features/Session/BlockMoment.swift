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

  func storyBeats(taskKind: StoryBeat.TaskKind = .practice) -> [StoryBeat] {
    toldBeats(taskKind: taskKind).telling(onboardingMissions)
  }

  private func toldBeats(taskKind: StoryBeat.TaskKind) -> [StoryBeat] {
    if let story {
      return story.shownBeats
    }

    let done = StoryBeat.Done(
      id: "done:\(blockId)", brainPower: brainPower, correct: correct ?? 0, total: total ?? 0,
      netScore: netScore, taskKind: taskKind)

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
      reached: reached)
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

func beltName(_ color: String) -> String? {
  switch color {
  case "white": String(localized: "White belt", table: "Session", comment: "A belt")
  case "yellow": String(localized: "Yellow belt", table: "Session", comment: "A belt")
  case "orange": String(localized: "Orange belt", table: "Session", comment: "A belt")
  case "green": String(localized: "Green belt", table: "Session", comment: "A belt")
  case "blue": String(localized: "Blue belt", table: "Session", comment: "A belt")
  case "purple": String(localized: "Purple belt", table: "Session", comment: "A belt")
  case "brown": String(localized: "Brown belt", table: "Session", comment: "A belt")
  case "red": String(localized: "Red belt", table: "Session", comment: "A belt")
  case "gray": String(localized: "Gray belt", table: "Session", comment: "A belt")
  case "black": String(localized: "Black belt", table: "Session", comment: "A belt")
  default: nil
  }
}
