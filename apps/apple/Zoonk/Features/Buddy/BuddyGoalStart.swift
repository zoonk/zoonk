import SwiftUI

/// The lessons to try sit under the hello, as main's do. "Build my plan" is the learner's own press,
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

        BuddyTryLessons()
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .listRowEdges()
      .scenePadding(.vertical)
    }
    .scrollDismissesKeyboard(.interactively)
    .bottomSafeAreaBar {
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

/// Main's `SampleLessons` under the buddy's hello: "Try a lesson" and its rows.
private struct BuddyTryLessons: View {
  @Environment(SampleLessonsStore.self) private var store

  var body: some View {
    let lessons = store.lessons(except: nil)

    VStack(alignment: .leading, spacing: 8) {
      if !lessons.isEmpty {
        Text(TryLessonWords.title)
          .typeStyle(.sectionTitle)
          .accessibilityAddTraits(.isHeader)

        VStack(spacing: 0) {
          ForEach(Array(lessons.enumerated()), id: \.element.lesson.id) { index, lesson in
            if index > 0 {
              Divider()
            }

            SampleLessonRows(lessons: [lesson], tried: .entry)
              .padding(.vertical, 10)
          }
        }
      }
    }
    .padding(.top, 8)
    .loadsSampleLessons()
  }
}
