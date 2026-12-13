import SwiftUI

var makeRoomTitle: Text {
  Text(
    "Make room", tableName: "PlanLink",
    comment: "Opens the sheet that pauses a goal to make room for a shared plan")
}

var goalSlotsTitle: LocalizedStringResource {
  LocalizedStringResource(
    "Your goals", table: "PlanLink", comment: "Over the goals that fill every slot")
}

func goalSlotCount(used: Int, limit: Int) -> LocalizedStringResource {
  LocalizedStringResource(
    "\(used) of \(limit)", table: "PlanLink",
    comment: "How many goals the learner follows of how many they can, as in “3 of 3”")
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
  let pausesSeparately: Bool
  let pauseGoal: (String) async throws -> Void

  var body: some View {
    NavigationStack {
      Group {
        switch (settings.allowance.freshState, learner.summary.freshState) {
        case (.loaded(let allowance), .loaded(let summary)):
          let slots = allowance.activeGoals
          ZoonkList {
            if let limit = slots.limit, slots.used > limit {
              overLimit(used: slots.used, limit: limit)
            }

            if slots.isReached, pausesSeparately || slots.used == slots.limit {
              pauseSections(goals: summary.activeFollowedGoals, needsOne: slots.used == slots.limit)
            }
          }
        case (.failed, _), (_, .failed):
          PageLoadFailure {
            Text(
              "Your goals didn't load. Try again", tableName: "Navigation",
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

  private func overLimit(used: Int, limit: Int) -> some View {
    Section {
      LabeledContent {
        Text(goalSlotCount(used: used, limit: limit)).typeStyle(.data)
      } label: {
        Text(goalSlotsTitle)
      }

      LabeledContent {
        Text(verbatim: "× " + (used - limit + 1).formatted(.number.locale(.appLanguage)))
          .typeStyle(.data)
      } label: {
        Text("Pause goal", tableName: "Plan")
      }

      if !pausesSeparately {
        SubscribeGate(title: nil) {
          Button {
            router.sheet = nil
            router.showRoot(of: .plan)
          } label: {
            Text(
              "See plan", tableName: "Onboarding",
              comment: "Opens the Plan, whose menu pauses a goal and keeps its progress")
          }
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
        }
      }
    }
  }

  @ViewBuilder
  private func pauseSections(goals: [LearnerGoal], needsOne: Bool) -> some View {
    Section {
      if needsOne {
        Text(
          "That's as many goals as you can study at once. Pause one to start this one.",
          tableName: "Navigation",
          comment:
            "In the sheet that makes room for a goal waiting to start, above the learner's goals"
        )
        .foregroundStyle(.mutedForeground)
        .listRowSeparator(.hidden)
      }

      ForEach(goals) { goal in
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

/// A goal the learner started while every slot was taken, waiting in the goal switcher: pausing a
/// goal starts it in the same request, so a start the server refuses pauses nothing.
struct WaitingGoalRoomSheet: View {
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding

  let waitingGoal: LearnerWaitingGoal

  var body: some View {
    MakeRoomSheet(displayName: waitingGoal.displayName, pausesSeparately: false) { pausing in
      let goalID = try await onboarding.startWaitingGoal(waitingGoal, pausing: pausing)
      try Task.checkCancellation()
      router.sheet = nil
      router.open(.goalSetup(goalId: goalID))
    }
  }
}

struct SharedPlanRoomSheet: View {
  @Environment(PlanStore.self) private var plans

  let displayName: String

  var body: some View {
    MakeRoomSheet(displayName: displayName, pausesSeparately: true) { pausing in
      guard case .done(.saved) = await plans.setStatus(.paused, goalId: pausing) else {
        throw MakeRoomFailure()
      }
    }
  }
}

private struct MakeRoomFailure: Error {}
