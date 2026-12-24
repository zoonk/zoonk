import SwiftUI

extension View {
  /// The ask-the-buddy button after a task's main action: main's 44pt outline square with the
  /// buddy's face, as tall as the action beside it, at every size.
  func tutorAskIcon() -> some View {
    labelStyle(.iconOnly)
      .buttonStyle(.outline.icon)
      .controlSize(.large)
      .barAsk()
  }
}

struct TutorAskControl: View {
  @Environment(\.lessonBuddy) private var buddy

  var spoken: Text?
  var offers = false
  let action: () -> Void

  var body: some View {
    let name = buddy?.name ?? ""
    let ask = Text("Ask \(name)", tableName: "Tutor")
    let title =
      offers
      ? Text(
        "Ask \(name). \(name) can explain this another way.",
        tableName: "Tutor",
        comment:
          "Accessible name of the button that opens the learner's buddy, after two misses on the same idea. The argument is the buddy's name."
      ) : ask

    Button(action: action) {
      Label {
        title
      } icon: {
        LessonBuddyFace(cue: offers ? ActCue(id: 1, act: .glance) : nil)
      }
    }
    .accessibilityLabel(spoken ?? title)
    .accessibilityInputLabels([ask, spoken ?? title])
  }
}
