import SwiftUI

struct MissionsFace: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let done: Int
  let total: Int
  let size: CGFloat

  var body: some View {
    MissionsRing(done: done, total: total, lineWidth: size / 16) {
      BuddyCharacter(
        look: learner.summary.value?.buddy ?? BuddyLook(), expression: .happy, crop: .face)
    }
    .frame(width: size, height: size)
    .accessibilityHidden(true)
  }
}
