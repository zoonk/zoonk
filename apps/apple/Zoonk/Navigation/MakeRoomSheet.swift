import SwiftUI

var makeRoomTitle: Text {
  Text(
    "Make room", tableName: "PlanLink",
    comment: "Opens the sheet that pauses a goal to make room for a shared plan")
}

/// Main's `MakeRoomLine`: why a new goal doesn't fit and how many goals to pause.
private struct MakeRoomLine: View {
  let slots: PlanAllowance.Cap

  var body: some View {
    if let limit = slots.limit, slots.needsSeveralPauses {
      Text(
        "You can study up to \(text(limit)) goals at once. Pause \(text(slots.pausesNeeded)) to start this one.",
        tableName: "Navigation",
        comment:
          "To a learner who studies more goals than the limit and wants to start one more. The first number is the most goals at once, such as 3; the second counts how many goals to pause first, always 2 or more, and never names one goal. “Start” is to begin studying the goal, not to create it"
      )
    } else {
      Text(
        "That’s as many goals as you can study at once. Pause one to start this one.",
        tableName: "Navigation",
        comment:
          "In the sheet that makes room for a goal waiting to start, above the learner's goals")
    }
  }

  private func text(_ number: Int) -> String {
    number.formatted(.number.locale(.appLanguage))
  }
}

struct MakeRoomSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SettingsStore.self) private var settings
  @State private var pausingGoalID: String?
  private var failed: Bool { request.outcome ?? false }
  @State private var request = VisitRequest<Bool>()

  /// The goal there's no room for.
  let displayName: String
  let pauseGoal: (String) async throws -> Void

  var body: some View {
    NavigationStack {
      Group {
        switch (settings.allowance.freshState, learner.summary.freshState) {
        case (.loaded(let allowance), .loaded(let summary)):
          let slots = allowance.activeGoals
          ZoonkList {
            if slots.isReached {
              pauseSections(goals: summary.activeFollowedGoals, slots: slots)
            }
          }
        case (.failed, _), (_, .failed):
          PageLoadFailure {
            Text(
              "Your goals didn’t load. Try again", tableName: "Navigation",
              comment:
                "Spoken label of the toolbar button shown when the learner's goals didn't load")
          } retry: {
            if case .failed = settings.allowance.freshState {
              await settings.allowance.refresh()
            }
            if case .failed = learner.summary.freshState {
              await learner.summary.refresh()
            }
          }
        default:
          ProgressView()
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
    .loads(settings.allowance, learner.summary, refreshable: false)
    .onChange(of: hasRoom, initial: true) {
      if hasRoom { dismiss() }
    }
    .presentationDetents([.medium, .large])
    .interactiveDismissDisabled(pausingGoalID != nil)
    .onDisappear {
      request.leave()
      pausingGoalID = nil
    }
  }

  private var hasRoom: Bool {
    pausingGoalID == nil && settings.allowance.freshValue?.activeGoals.isReached == false
  }

  @ViewBuilder
  private func pauseSections(goals: [LearnerGoal], slots: PlanAllowance.Cap) -> some View {
    Section {
      MakeRoomLine(slots: slots)
        .foregroundStyle(.mutedForeground)
        .listRowSeparator(.hidden)

      ForEach(goals) { goal in
        row(goal)
      }
    } footer: {
      SectionFooter {
        if failed {
          FailureLine(
            message: LocalizedStringResource(
              "We couldn’t start this goal. Try again.", table: "Navigation",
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
      .rowInsets(.all, 0)
      .listRowSeparator(.hidden)
    }
  }

  private func row(_ goal: LearnerGoal) -> some View {
    AccessibilityStack(spacing: 12, stackedSpacing: 8) {
      ListRow(Text(goal.displayName)) {
        GoalMark(
          title: goal.displayName, flag: goal.languageFlag.flatMap(flagEmoji),
          company: goal.company?.brand)
      }
      .accessibilityLabel(Text(verbatim: goal.spokenName))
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
    request.run { [pauseGoal] in
      var outcome: Bool = false

      defer { if !Task.isCancelled { pausingGoalID = nil } }

      do {
        try await pauseGoal(goal.id)
      } catch is CancellationError {
      } catch {
        outcome = true
      }

      return outcome
    }
  }
}

/// A goal the learner started while every slot was taken, waiting in the goal switcher: the pause
/// that makes room starts it in the same request, so a start the server refuses pauses nothing.
struct WaitingGoalRoomSheet: View {
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(PlanStore.self) private var plans
  @Environment(SettingsStore.self) private var settings

  let waitingGoal: LearnerWaitingGoal

  var body: some View {
    MakeRoomSheet(displayName: waitingGoal.displayName) { pausing in
      if settings.allowance.value?.activeGoals.needsSeveralPauses == true {
        return try await plans.pauseToMakeRoom(pausing)
      }

      let goals = try await onboarding.startWaitingGoal(waitingGoal, pausing: pausing)
      try Task.checkCancellation()
      router.sheet = nil
      router.open(.goalSetup(goalId: goals.first))
      router.celebrate(goals.missions)
    }
  }
}

struct SharedPlanRoomSheet: View {
  @Environment(PlanStore.self) private var plans

  let displayName: String

  var body: some View {
    MakeRoomSheet(displayName: displayName) { pausing in
      try await plans.pauseToMakeRoom(pausing)
    }
  }
}

private struct MakeRoomFailure: Error {}

extension PlanStore {
  fileprivate func pauseToMakeRoom(_ goalID: String) async throws {
    guard case .done(.saved) = await setStatus(.paused, goalId: goalID) else {
      throw MakeRoomFailure()
    }
  }
}
