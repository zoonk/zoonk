import Foundation

struct DayResult: Decodable, Hashable, Sendable {
  struct MissionMoment: Decodable, Hashable, Sendable {
    let completed: [StudyMission.Kind]
    let missions: [StudyMission]
  }

  struct Reached: Decodable, Hashable, Sendable {
    struct Level: Decodable, Hashable, Sendable {
      let brainPower: Int
      let color: String
      let level: Int
    }

    /// The tenth of Energy reached going up (60, 80, 100).
    let energy: Int?
    let level: Level?
  }

  let ceremony: Milestone?
  /// Unshown, oldest first.
  let certificates: [CertificateFacts]
  /// The block a call finished, when it didn't complete a stage.
  var finishedBlock: StoryBeat.Block?
  let missionMoment: MissionMoment?
  /// The onboarding missions after the result, naming those it finished.
  var onboardingMissions: OnboardingMissions?
  let reached: Reached?
  var stageWon: StoryBeat.StageWon?

  init(
    ceremony: Milestone?, certificates: [CertificateFacts], missionMoment: MissionMoment?,
    onboardingMissions: OnboardingMissions? = nil, reached: Reached?
  ) {
    self.ceremony = ceremony
    self.certificates = certificates
    self.missionMoment = missionMoment
    self.onboardingMissions = onboardingMissions
    self.reached = reached
  }

  init?(_ completion: some Encodable) {
    guard let result = try? PracticeJSON.recode(completion, as: DayResult.self) else {
      return nil
    }

    self = result
  }
}
