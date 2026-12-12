import SwiftUI

/// An example fills the field for the learner to edit first. "Build my plan" is the learner's own
/// press, so goal setup opens already reading their words.
struct BuddyGoalStart<Header: View>: View {
  @Environment(\.tutorPlaces) private var places
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(\.stacksContent) private var isStacked

  let name: String
  @Binding var goal: String
  @ViewBuilder var header: Header

  @State private var isFocused = false

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 20) {
        header

        // The hello says the buddy is an AI, since it opens the conversation.
        Text(
          "Hi! I'm \(name), your AI study buddy. Tell me what you want to learn, and I'll build your plan.",
          tableName: "Buddy",
          comment: "The buddy's hello before the learner has a goal; the argument is its name"
        )
        .typeStyle(.message)

        TapChips {
          ForEach(examples, id: \.self) { example in
            Button {
              goal = example
            } label: {
              Text(example)
                .multilineTextAlignment(.leading)
            }
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(
          Text("Examples", tableName: "Buddy", comment: "Example goals filled in with one tap"))
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .listRowEdges()
      .scenePadding(.vertical)
    }
    .scrollDismissesKeyboard(.interactively)
    .safeAreaBar(edge: .bottom) {
      // The typed words share the button's line, and stay level with it as the field grows.
      AccessibilityStack(alignment: .lastTextBaseline, spacing: 8, stackedSpacing: 0) {
        // A long paste or a lone link goes to Start with the words, whole.
        MaterialWords(
          text: $goal, isFocused: $isFocused,
          prompt: Text(
            "What you want to learn", tableName: "Buddy", comment: "Placeholder of the goal field"
          ),
          label: Text("Your goal", tableName: "Buddy", comment: "The goal field for VoiceOver"),
          maxLines: isStacked ? 1 : 4,
          paste: { router.carriesPaste($0, words: goal, onboarding: onboarding) },
          onSubmit: start)

        Button(action: start) {
          Text(
            "Build my plan", tableName: "Onboarding",
            comment: "Sends the typed goal to start building a plan")
        }
        .buttonStyle(.mainAction)
        .buttonSizing(isStacked ? .flexible : .automatic)
      }
      .padding(.horizontal, 12)
      .padding(.vertical, 8)
      .inputPanel(isFocused: isFocused)
      .listRowEdges()
      .padding(.vertical, 8)
    }
  }

  private var trimmedGoal: String {
    goal.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  /// Pressed with nothing typed, it puts the caret in the words, as main's does.
  private func start() {
    guard GoalEntrySubmission.isEnabled(words: goal, canSubmitEmpty: false) else {
      isFocused = true
      return
    }

    places.open(.sendGoal(trimmedGoal))
  }

  private var examples: [String] {
    let language =
      Locale(identifier: Bundle.main.preferredLocalizations.first ?? "en")
      .language.languageCode?.identifier ?? "en"
    let spoken = language == "en" ? "es" : "en"
    let spokenName =
      Locale(identifier: language).localizedString(forLanguageCode: spoken) ?? spoken

    let exam =
      switch language {
      case "pt":
        String(
          localized: "Pass the ENEM", table: "Buddy",
          comment: "An example goal: Brazil's national exam")
      case "de":
        String(
          localized: "Pass the Abitur", table: "Buddy",
          comment: "An example goal: Germany's school-leaving exam")
      case "fr":
        String(
          localized: "Pass the bac", table: "Buddy",
          comment: "An example goal: France's school-leaving exam")
      case "es":
        String(
          localized: "Pass the EXANI-II", table: "Buddy",
          comment: "An example goal: Mexico's university admission exam")
      case "it":
        String(
          localized: "Pass the maturità", table: "Buddy",
          comment: "An example goal: Italy's school-leaving exam")
      case "ja":
        String(
          localized: "Do well on the Common Test", table: "Buddy",
          comment: "An example goal: Japan's Common Test for University Admissions")
      case "ko":
        String(
          localized: "Do well on the CSAT", table: "Buddy",
          comment: "An example goal: South Korea's college entrance exam (수능)")
      case "pl":
        String(
          localized: "Pass the matura", table: "Buddy",
          comment: "An example goal: Poland's school-leaving exam")
      case "tr":
        String(
          localized: "Do well on the YKS", table: "Buddy",
          comment: "An example goal: Turkey's university entrance exam")
      default:
        String(
          localized: "Pass the SAT", table: "Buddy",
          comment: "[sat-goal] An example goal: the US college entrance exam")
      }

    return [
      exam,
      String(
        localized: "Speak \(spokenName) for a job interview", table: "Buddy",
        comment: "An example goal; the argument is a language"),
      String(localized: "Understand quantum physics", table: "Buddy", comment: "An example goal"),
    ]
  }
}
