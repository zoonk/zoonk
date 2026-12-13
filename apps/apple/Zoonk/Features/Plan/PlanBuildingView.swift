import SwiftUI

/// "Try again" starts the run again only from the learner's tap.
struct PlanBuildingView: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var store
  @State private var wait = GenerationWait(kind: .curriculum).started
  @State private var generationID: String?
  @State private var failure: GenerationFailure?
  @State private var attempt = 0
  @State private var isRestarting = false

  let goal: LearnerGoal
  let onReady: () async -> Void

  var body: some View {
    ZoonkList {
      if failure == nil {
        StepHeader(
          title: Text(
            "\(goal.displayName)\u{00A0}· Building your plan", tableName: "Plan",
            comment: "Eyebrow of the Plan while the goal's plan is being built"))
      }

      Section {
        GenerationTimeline(
          wait: wait, failure: failure, isActing: isRestarting,
          act: {
            if failure == .connection {
              attempt += 1
            } else {
              Task { await restart() }
            }
          })
      }
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)

      if failure == .notStarted {
        Section {
          Button {
            router.open(.goalSetup(goalId: goal.id))
          } label: {
            Text(
              "Continue setup", tableName: "Plan",
              comment: "Opens the goal's setup where the learner left it")
          }
        }
      }
    }
    .announcesStatus(failure == nil ? wait.workingLabel : nil)
    .task(id: attempt) {
      await follow()
    }
  }

  private func follow() async {
    guard let session = store.cache.session.authenticatedSession else {
      return
    }

    let token = session.bearerToken
    let goalId = goal.id

    failure = nil
    do {
      if generationID == nil {
        generationID = try await store.api.goalGenerationId(token: token, goalId: goalId)
      }
      guard let id = generationID else {
        failure = .notStarted
        return
      }
      for try await event in store.api.generationEvents(id: id, token: token) {
        wait.apply(event)
        if wait.isDone {
          await onReady()
          await learner.summary.refresh()
          return
        }
      }
    } catch is CancellationError {
      return
    } catch is GenerationStopped {
      failure = .generation
    } catch {
      failure = .connection
    }

    guard !Task.isCancelled else { return }
    await onReady()
    if !Task.isCancelled && failure == nil { failure = .generation }
  }

  private func restart() async {
    guard let session = store.cache.session.authenticatedSession else {
      return
    }

    isRestarting = true
    defer { isRestarting = false }

    if let id = try? await store.api.restartGeneration(token: session.bearerToken, goalId: goal.id)
    {
      wait = GenerationWait(kind: .curriculum).started
      generationID = id
      attempt += 1
    } else {
      await onReady()
    }
  }
}
