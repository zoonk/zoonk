import SwiftUI

/// "Try a lesson" sits under the hello, as on the start page. "Build my plan" is the learner's own press,
/// so goal setup opens already reading their words.
struct BuddyGoalStart<Header: View>: View {
  @Environment(\.tutorPlaces) private var places
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(LearnerSummaryStore.self) private var learner

  let name: String
  @Binding var goal: String
  @ViewBuilder var header: Header

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 20) {
        header

        // The hello says the buddy is an AI, since it opens the conversation.
        Text(
          "Hi! I’m \(name), your AI study buddy. Tell me what you want to learn, and I’ll build your plan.",
          tableName: "Buddy",
          comment: "The buddy's hello before the learner has a goal; the argument is its name"
        )
        .typeStyle(.message)

        TryLessonCard()
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .listRowEdges()
      .scenePadding(.vertical)
    }
    .scrollDismissesKeyboard(.interactively)
    .bottomSafeAreaBar(holdsField: true) {
      // Main's `GoalBox`, as on every screen where a goal is typed. A long paste or a lone link
      // goes to Start with the words, whole.
      let label = Text(
        "I want to", tableName: "Onboarding",
        comment: "The goal box's label, before the learner's words")
      MaterialBox(
        words: $goal, composer: nil, lead: label,
        prompt: Text(GoalEntrySections.placeholder), label: label,
        carries: { router.carriesPaste($0, words: goal, onboarding: onboarding) },
        onSubmit: start
      ) {
        GoalEntrySubmit(words: goal, onSubmit: send)
          .controlSize(.large)
      }
      .listRowEdges()
      .padding(.vertical, 8)
    }
  }

  private func start() {
    router.submitGoal(goal, composer: nil, learner: learner, onboarding: onboarding, send: send)
  }

  private func send(_ goal: String) {
    places.open(.sendGoal(goal))
  }
}
