import SwiftUI

/// Main's `TodayRebuild`: new lessons the learner asked for, as one row in the offer's slot until
/// they're in: being written, or stopped with its way on (Try again, or an account for
/// a guest). Plan says the same in the same words.
struct TodayRebuildRow: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(TodayStore.self) private var today

  let goalID: String
  let rebuild: GoalRebuild
  let retry: VisitRequest<Bool>

  private var retryFailed: Binding<Bool> {
    Binding(
      get: { retry.outcome == false },
      set: { if !$0 { retry.outcome = nil } })
  }

  var body: some View {
    if let words = rebuild.words {
      // The way on sits under the words, as Plan's notice has it, so a narrow column never squeezes
      // them. It's a line of its own: beside three lines the mark sits on the title's, beside two on
      // the row's center.
      HStack(alignment: rebuild.isStopped ? .firstTextBaseline : .center, spacing: 12) {
        Group {
          if rebuild.isStopped {
            StoppedRebuildMark(rebuild: rebuild)
          } else {
            ProgressView()
              .controlSize(.small)
          }
        }
        .markColumn()
        .layoutPart(.mark)
        .accessibilityHidden(true)

        VStack(alignment: .leading, spacing: 2) {
          Text(words.title)
            .layoutPart(.label)
            .typeStyle(.rowTitle)
            .foregroundStyle(Color(.foreground))

          Text(words.body)
            .layoutPart(.note)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)

          if rebuild.isStopped {
            StoppedRebuildAction(
              rebuild: rebuild, isRetrying: retry.isRunning, retry: startAgain
            )
            .layoutPart(.note, words: false)
            .padding(.top, 8)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .layoutRow(.listGroup)
      .paddedAsDividedRow()
      .accessibilityElement(children: .contain)
      .announcesStatus(String(localized: words.title))
      .saveFailedAlert(isPresented: retryFailed)
    }
  }

  private func startAgain() {
    retry.run {
      guard await learner.retryRebuild(goalID: goalID) else { return false }
      await today.today.refresh()
      return nil
    }
  }
}
