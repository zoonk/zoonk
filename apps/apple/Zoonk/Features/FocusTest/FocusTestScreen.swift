import SwiftUI

/// The Focus test on a plan that's already there: from the plan's row, Today's suggestion, the
/// reveal's links and the tutor's offer. Every way in opens the same test. A goal that isn't an exam
/// has none, so it chooses its focus on the plan.
struct FocusTestScreen: View {
  let goalId: String?
  /// The learner chose to start where the test was suggested, so it opens on its first question.
  var startsTest = false

  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router
  @Environment(PlanStore.self) private var plans
  @Environment(SessionStore.self) private var session
  @State private var choosesFocus = false

  var body: some View {
    FocusGoal(goalId: goalId) { goal in
      test(for: goal)
    }
  }

  private func test(for goal: LearnerGoal) -> some View {
    let goalId = goal.id
    let plan = plans.plan(goalId: goalId)
    // A goal still being set up has no plan page to choose a focus on yet.
    let canChangeFocus = !goal.isSettingUp && plan.value != nil

    return NavigationStack {
      Group {
        if goal.kind != .exam {
          PageLoading()
            .task {
              router.present(.chooseFocus(goalId: goalId))
            }
        } else {
          FocusTestFlow(
            goalID: goalId, subject: goal.displayName, host: .plan,
            changeFocus: canChangeFocus ? { choosesFocus = true } : nil,
            isChoosingFocus: choosesFocus, startsTest: startsTest
          ) {
            dismiss()
          }
          // A new session opens the test again from its own read, so another session's question,
          // wait and saves never stay on screen.
          .id(session.authenticatedSession)
        }
      }
      .testTask(name: Text(FocusTestCopy.name)) { dismiss() }
    }
    .loads(plan, refreshable: false)
    .presentsSheet(isPresented: $choosesFocus) {
      if let read = plan.value {
        PlanFocusSheet(goal: goal, plan: read.plan, store: plans, showsTest: false)
          .zoonkSheet()
      }
    }
  }
}

struct FocusGoal<Content: View>: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(LearnerSummaryStore.self) private var learner

  let goalId: String?
  @ViewBuilder let content: (LearnerGoal) -> Content

  var body: some View {
    let summary = learner.summary
    let target = goalId ?? summary.value?.activeGoalID

    Group {
      if let goal = summary.value?.followedGoals.first(where: { $0.id == target }) {
        content(goal).id(goal.id)
      } else if case .failed(let error) = summary.state {
        PracticeLoadFailureView(error: error, reports: nil) { Task { await summary.refresh() } }
      } else if summary.state.hasContent {
        Color.clear.task { dismiss() }
      } else {
        PageLoading()
      }
    }
    .loads(summary, refreshable: false)
  }
}
