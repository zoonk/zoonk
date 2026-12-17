import SwiftUI

/// "Try again" starts the run again only from the learner's tap. A goal still in setup whose run
/// can't be found goes on from its setup, never from an error: setup is where its build starts.
struct PlanBuildingView: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var store

  let goal: LearnerGoal
  var inSetup = false
  let onReady: () async -> Void

  var body: some View {
    GenerationFollower(
      generationID: nil, kind: .curriculum,
      readGenerationID: { [store, goalId = goal.id] in
        guard let token = store.cache.session.authenticatedSession?.bearerToken else { return nil }
        return try? await store.api.goalGenerationId(token: token, goalId: goalId)
      },
      restart: { [store, goalId = goal.id] in
        guard let token = store.cache.session.authenticatedSession?.bearerToken else { return nil }
        return try await store.api.restartGeneration(token: token, goalId: goalId)
      },
      readResult: {
        await onReady()
        await learner.summary.refresh()
        return true
      },
      content: { run in
        content(run)
      }
    )
  }

  @ViewBuilder
  private func content(_ run: FollowedRun) -> some View {
    if inSetup, run.failure == .notStarted {
      ZoonkList {
        StepHeader(title: Text(verbatim: goal.displayName))
      }
      .bottomBar {
        Button(action: continueSetup) {
          Text(Self.continueSetup)
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    } else {
      building(run)
    }
  }

  private func building(_ run: FollowedRun) -> some View {
    ZoonkList {
      if run.failure == nil {
        StepHeader(
          title: Text(
            "\(goal.displayName)\u{00A0}· Building your plan", tableName: "Plan",
            comment: "Eyebrow of the Plan while the goal's plan is being built"))
      }

      Section {
        GenerationTimeline(
          wait: run.wait, failure: run.failure, isActing: run.isRestarting, act: run.retry)
      }
      .listRowSeparator(.hidden)

      if run.failure == .notStarted {
        Section {
          Button(action: continueSetup) {
            Text(Self.continueSetup)
              .frame(maxWidth: .infinity, alignment: .leading)
              .contentShape(.rect)
          }
        }
      }
    }
  }

  private func continueSetup() {
    router.open(.goalSetup(goalId: goal.id))
  }

  private static let continueSetup = LocalizedStringResource(
    "Continue setup", table: "Plan", comment: "Opens the goal's setup where the learner left it")
}
