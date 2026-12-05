import Foundation

struct DayResult: Decodable, Hashable, Sendable {
  struct MissionMoment: Decodable, Hashable, Sendable {
    struct FullMeal: Decodable, Hashable, Sendable {
      let bonus: Int
      let paid: Bool
    }

    let completed: [StudyMission.Kind]
    let fullMeal: FullMeal
    let missions: [StudyMission]
  }

  struct Reached: Decodable, Hashable, Sendable {
    struct Level: Decodable, Hashable, Sendable {
      /// The learner's Brain Power at the crossing, the day's bonus included.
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
  let missionMoment: MissionMoment?
  let reached: Reached?

  init(
    ceremony: Milestone?, certificates: [CertificateFacts], missionMoment: MissionMoment?,
    reached: Reached?
  ) {
    self.ceremony = ceremony
    self.certificates = certificates
    self.missionMoment = missionMoment
    self.reached = reached
  }

  init?(_ completion: some Encodable) {
    guard let result = try? StudyJSON.recode(completion, as: DayResult.self) else {
      return nil
    }

    self = result
  }
}
