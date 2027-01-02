import SwiftUI

extension View {
  /// The ask-the-buddy button after a task's main action: main's 44pt outline square, as tall as the
  /// action beside it, at every size.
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
    let ask = Text(
      "Ask \(name)", tableName: "Tutor", comment: "[buddy] Opens the chat with the learner's buddy")
    let title =
      offers
      ? Text(
        "Ask \(name). \(name) can explain this another way.",
        tableName: "Tutor",
        comment:
          "Accessible name of the button that opens the learner's buddy, once they look stuck on a lesson screen. The argument is the buddy's name."
      ) : ask

    Button(action: action) {
      Label {
        title
      } icon: {
        // The buddy's face with no name beside it reads as a picture of somebody, not as a way to ask.
        Image(systemName: "questionmark.bubble")
      }
    }
    .buttonTone(offers ? .soft : .neutral)
    .accessibilityLabel(spoken ?? title)
    .accessibilityInputLabels([ask, spoken ?? title])
  }
}
