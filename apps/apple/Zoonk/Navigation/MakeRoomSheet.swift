import SwiftUI

/// A goal the free plan has no room for, a waiting one or a shared plan: pausing one of the learner's
/// goals makes the room, and `start` does both in the way the place it opens from needs.
struct MakeRoomSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @State private var pausingGoalID: String?
  private var failed: Bool { request.outcome ?? false }
  @State private var request = VisitRequest<Bool>()

  /// The goal there's no room for.
  let displayName: String
  /// Pauses the goal with this id and starts the one there's no room for; a throw says it didn't.
  let start: (String) async throws -> Void

  var body: some View {
    NavigationStack {
      ZoonkList {
        Section {
          Text(
            "That's as many goals as you can study at once. Pause one to start this one.",
            tableName: "Navigation",
            comment:
              "In the sheet that makes room for a goal waiting to start, above the learner's goals"
          )
          .foregroundStyle(.mutedForeground)
          .listRowSeparator(.hidden)

          ForEach(activeGoals) { goal in
            row(goal)
          }
        } footer: {
          SectionFooter {
            if failed {
              FailureLine(
                message: LocalizedStringResource(
                  "We couldn't start this goal. Try again.", table: "Navigation",
                  comment: "A goal waiting in the goal switcher didn't start"))
            }
          }
        }

        Section {
          Text(
            "Or subscribe to study more goals at once.", tableName: "Navigation",
            comment: "In the sheet that makes room for a goal waiting to start, above Subscribe"
          )
          .foregroundStyle(.mutedForeground)
          .listRowSeparator(.hidden)

          Button {
            router.present(.subscription)
          } label: {
            Text("Subscribe", tableName: "Navigation", comment: "Opens the subscription")
              .frame(maxWidth: .infinity)
          }
          .buttonStyle(.outline)
          .controlSize(.large)
          .disabled(pausingGoalID != nil)
          .listRowInsets(.vertical, 0)
          .listRowSeparator(.hidden)
        }
      }
      .navigationTitle(
        Text(
          "Make room for \(displayName)", tableName: "Navigation",
          comment:
            "Title of the sheet where a learner pauses a goal to start the waiting goal named here")
      )
      .toolbarTitleDisplayMode(.inline)
      .sheetClose(isDisabled: pausingGoalID != nil) { dismiss() }
    }
    .presentationDetents([.medium, .large])
    .interactiveDismissDisabled(pausingGoalID != nil)
    .onDisappear {
      request.leave()
      pausingGoalID = nil
    }
  }

  private var activeGoals: [LearnerGoal] {
    learner.summary.value?.followedGoals.filter { $0.status == .active } ?? []
  }

  private func row(_ goal: LearnerGoal) -> some View {
    AccessibilityStack(spacing: 12, stackedSpacing: 8) {
      ListRow(Text(goal.displayName)) {
        GoalMark(title: goal.displayName, flag: goal.languageFlag.flatMap(flagEmoji))
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      BusyButton(isBusy: pausingGoalID == goal.id) {
        pause(goal)
      } label: {
        Text(
          "Pause", tableName: "Navigation",
          comment: "Pauses the goal in its row to start the waiting goal")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
      .disabled(pausingGoalID != nil && pausingGoalID != goal.id)
    }
    .accessibilityElement(children: .combine)
  }

  private func pause(_ goal: LearnerGoal) {
    guard pausingGoalID == nil else {
      return
    }

    pausingGoalID = goal.id
    request.run { [start] in
      var outcome: Bool = false

      defer { if !Task.isCancelled { pausingGoalID = nil } }

      do {
        try await start(goal.id)
      } catch is CancellationError {
      } catch {
        outcome = true
      }

      return outcome
    }
  }
}

/// A goal the learner started while every slot was taken, waiting in the goal switcher: pausing a
/// goal starts it in the same request, so a start the server refuses pauses nothing.
struct WaitingGoalRoomSheet: View {
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding

  let waitingGoal: LearnerWaitingGoal

  var body: some View {
    MakeRoomSheet(displayName: waitingGoal.displayName) { pausing in
      let goalID = try await onboarding.startWaitingGoal(waitingGoal, pausing: pausing)
      try Task.checkCancellation()
      router.sheet = nil
      router.open(.goalSetup(goalId: goalID))
    }
  }
}
