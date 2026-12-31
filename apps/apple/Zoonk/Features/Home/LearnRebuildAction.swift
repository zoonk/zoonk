import SwiftUI

struct LearnRebuildAction: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(LearnStore.self) private var home

  let goalID: String
  let rebuild: GoalRebuild
  let retry: VisitRequest<Bool>

  private var retryFailed: Binding<Bool> {
    Binding(
      get: { retry.outcome == false },
      set: { if !$0 { retry.outcome = nil } })
  }

  var body: some View {
    StoppedRebuildAction(
      rebuild: rebuild, isRetrying: retry.isRunning, retry: startAgain
    )
    .saveFailedAlert(isPresented: retryFailed)
  }

  private func startAgain() {
    retry.run {
      guard await learner.retryRebuild(goalID: goalID) else { return false }
      await home.learn.refresh()
      return nil
    }
  }
}
