import SwiftUI

/// Main's `AboutYouIntro`: before the About you questions, how many there are, what they're about
/// and why. "Later, in Settings" puts them off; Settings keeps them.
struct AboutYouIntro: View {
  /// About you questions left for the learner's language.
  let count: Int
  let steps: [Components.Schemas.PathOnboardingStep]
  let isBusy: Bool
  let onLater: () -> Void
  let onAnswer: () -> Void

  var body: some View {
    QuestionForm {
      StepHeader(
        title: Text("About you", tableName: "AboutYou", comment: "Title of the About you page"),
        says: Text(
          "Tell me about yourself so I can use examples you’ll recognize.",
          tableName: "Onboarding",
          comment: "The buddy, before the About you questions: why they're asked"))

      Section {
        VStack(alignment: .leading, spacing: 4) {
          BigQuantity(count.formatted(), style: .letterReadout)

          Group {
            if count == 1 {
              Text(
                "optional question", tableName: "Onboarding",
                comment: "Under the number of About you questions when there's one")
            } else {
              Text(
                "optional questions", tableName: "Onboarding",
                comment: "Under the number of About you questions, such as 10")
            }
          }
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
        }
        .accessibilityElement(children: .combine)
      }
      .listRowSeparator(.hidden)

      Section {
        ForEach(Topic.allCases.filter { $0.covers(steps) }, id: \.self) { topic in
          ListRow(topic.title) {
            RowSymbol(topic.symbol)
          }
        }
      }
    } buttons: {
      StepButtons(
        canSkip: !isBusy,
        continueLabel: Text(
          "Answer now", tableName: "Onboarding",
          comment: "Starts the About you questions during onboarding"),
        skipLabel: Text(
          "Later, in Settings", tableName: "Onboarding",
          comment: "Puts the About you questions off; Settings keeps them"),
        onContinue: onAnswer, onSkip: onLater)
    }
  }

  private enum Topic: CaseIterable {
    case work, enjoy, learning

    var title: Text {
      switch self {
      case .work:
        Text(
          "Work and studies", tableName: "Onboarding",
          comment: "What some About you questions are about")
      case .enjoy:
        Text(
          "What you enjoy", tableName: "Onboarding",
          comment: "What some About you questions are about: shows, music, games, books")
      case .learning:
        Text(
          "What helps you learn", tableName: "Onboarding",
          comment: "What some About you questions are about: conditions and support")
      }
    }

    var symbol: String {
      switch self {
      case .work: "briefcase"
      case .enjoy: "headphones"
      case .learning: "figure.roll"
      }
    }

    func covers(_ steps: [Components.Schemas.PathOnboardingStep]) -> Bool {
      steps.contains { step in
        switch (self, step) {
        case (.work, .work), (.work, .tools), (.work, .studies): true
        case (.enjoy, .watch), (.enjoy, .listen), (.enjoy, .play), (.enjoy, .read),
          (.enjoy, .activities):
          true
        case (.learning, .conditions), (.learning, .learningSupport): true
        default: false
        }
      }
    }
  }
}
