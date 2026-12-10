import SwiftUI

struct MissionsFace: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let missions: [StudyMission]
  let size: CGFloat

  var body: some View {
    MissionsRing(
      done: missions.count(where: \.isDone), total: missions.count, lineWidth: size / 10
    ) {
      BuddyCharacter(
        look: learner.summary.value?.buddy ?? BuddyLook(), expression: .happy, crop: .face)
    }
    .frame(width: size, height: size)
    .accessibilityHidden(true)
  }
}
