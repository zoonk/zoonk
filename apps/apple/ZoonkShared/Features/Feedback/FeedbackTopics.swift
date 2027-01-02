import SwiftUI

/// Main's `FeedbackTopics`: what a Help message is, picked before it's written. The picked one is
/// filled.
struct FeedbackTopics: View {
  @Binding var topic: FeedbackTopic?

  var body: some View {
    FlowLayout(spacing: 8) {
      ForEach(FeedbackTopic.allCases, id: \.self) { item in
        let isPicked = topic == item
        let button = Button {
          topic = item
        } label: {
          Label {
            item.label
          } icon: {
            Image(systemName: item.symbolName)
          }
        }

        Group {
          if isPicked {
            button.buttonStyle(.mainAction)
          } else {
            button.buttonStyle(.outline)
          }
        }
        .choiceTraits(.one, isPicked: isPicked)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "What’s your message about?", tableName: "Feedback",
        comment: "Names the Question, Problem and Idea choices on the Help page."))
  }
}

extension FeedbackTopic {
  var label: Text {
    switch self {
    case .question:
      Text(
        "Question", tableName: "Feedback",
        comment: "[feedback-topic] A kind of message on the Help page: a question about Zoonk.")
    case .problem:
      Text(
        "Problem", tableName: "Feedback",
        comment:
          "[feedback-topic] A kind of message on the Help page: something in Zoonk that went wrong."
      )
    case .idea:
      Text(
        "Idea", tableName: "Feedback",
        comment: "A kind of message on the Help page: an idea for Zoonk.")
    }
  }

  var prompt: Text {
    switch self {
    case .question:
      Text(
        "How can we help you?", tableName: "Feedback")
    case .problem:
      Text("What went wrong, and what were you doing?", tableName: "Feedback")
    case .idea:
      Text("What would make Zoonk better for you?", tableName: "Feedback")
    }
  }

  fileprivate var symbolName: String {
    switch self {
    case .question: "bubble.left"
    case .problem: "ladybug"
    case .idea: "lightbulb"
    }
  }
}
