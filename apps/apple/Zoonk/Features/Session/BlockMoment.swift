import Foundation

struct BlockMoment: Decodable, Hashable, Sendable {
  struct TestOutOffer: Decodable, Hashable, Sendable {
    let chapterId: String
  }

  /// The lesson-start cap holding the next stop.
  struct Held: Decodable, Hashable, Sendable {
    struct Limit: Decodable, Hashable, Sendable {
      let availableAt: Date?
      let period: String
      let tier: LearnerTier
    }

    let limit: Limit

    var helpLimit: HelpLimit {
      .reached(period: limit.period, tier: limit.tier, availableAt: limit.availableAt)
    }
  }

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
  let held: Held?
  let missions: [StudyMission]
  let netScore: Int?
  let reached: DayResult.Reached?
  let story: CompletionStory?
  /// After a run of easy lessons in a chapter, its test, offered once.
  let testOutOffer: TestOutOffer?
  let total: Int?

  func storyBeats(taskKind: StoryBeat.TaskKind = .practice) -> [StoryBeat] {
    if let story {
      return story.shownBeats
    }

    let done = StoryBeat.Done(
      id: "done:\(blockId)", brainPower: brainPower, correct: correct ?? 0, total: total ?? 0,
      netScore: netScore, seconds: nil, taskKind: taskKind)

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
