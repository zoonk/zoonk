import SwiftUI

struct BuddyFace: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let kind: BuddyKind
  var glasses: BuddyGlasses = .round
  var cue: ActCue<BuddyAct>?

  private var look: BuddyLook {
    var look = learner.summary.value?.buddy ?? BuddyLook()
    look.kind = kind
    look.glasses = glasses
    return look
  }

  var body: some View {
    CharacterFace(look: look, cue: cue)
  }
}
