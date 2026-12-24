import SwiftUI

/// The study buddy the lesson's Ask opens, as its app knows it.
struct LessonBuddy: Equatable {
  var look = BuddyLook()
  var name: String
  /// False until the app has read the learner's own buddy: an offer then says "your buddy".
  var isKnown = true
  /// False for someone whose first question would ask them to sign up instead.
  var answers = true

  var knownName: String? { isKnown ? name : nil }
}

extension EnvironmentValues {
  @Entry var lessonBuddy: LessonBuddy?
}

struct LessonBuddyFace: View {
  @Environment(\.lessonBuddy) private var buddy

  var cue: ActCue<BuddyAct>?

  var body: some View {
    CharacterFace(look: buddy?.look ?? BuddyLook(), cue: cue)
  }
}

/// A character's face at the size of the words beside it.
struct CharacterFace: View {
  let look: BuddyLook
  var cue: ActCue<BuddyAct>?

  var body: some View {
    Image(systemName: "circle.fill")
      .imageScale(.large)
      .hidden()
      .overlay {
        BuddyCharacter(look: look, expression: .happy, crop: .face, cue: cue)
      }
      .accessibilityHidden(true)
  }
}
