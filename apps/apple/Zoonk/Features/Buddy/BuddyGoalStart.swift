import SwiftUI

/// The lessons to try sit under the hello, as main's do. "Build my plan" is the learner's own press,
/// so goal setup opens already reading their words.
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
