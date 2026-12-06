import SwiftUI

/// Main's `TodayRebuild`: new lessons the learner asked for, as one row in the offer's slot until
/// they're in: being written, or stopped with Try again. Plan says the same in the same words.
struct TodayRebuildRow: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @State private var retrying = false
  @State private var retried = false
  @State private var retryFailed = false

  let goalID: String
  let rebuild: ContentCountry.Rebuild

  private var failed: Bool { rebuild == .failed && !retried }

  var body: some View {
    // Try again sits under the words, as Plan's notice has it, so a narrow column never squeezes
    // them. It's a line of its own: beside three lines the mark sits on the title's, beside two on
    // the row's center.
    HStack(alignment: failed ? .firstTextBaseline : .center, spacing: 12) {
      Group {
        if failed {
          Image(systemName: "exclamationmark.triangle")
            .foregroundStyle(.warning)
        } else {
          ProgressView()
            .controlSize(.small)
        }
      }
      .markColumn()
      .layoutPart(.mark)
      .accessibilityHidden(true)

      VStack(alignment: .leading, spacing: 2) {
        Text(
          failed
            ? String(localized: "Your new plan couldn't be made", table: "Plan")
            : String(localized: "Getting your new plan ready", table: "Plan")
        )
        .layoutPart(.label)
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))

        Text(
          failed
            ? String(localized: "Your plan is as it was.", table: "Plan")
            : String(localized: "Keep studying this one until then.", table: "Plan")
        )
        .layoutPart(.note)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)

        if failed {
          BusyButton(isBusy: retrying, icon: .retry, action: retry) {
            Text("Try again", tableName: "Plan", comment: "Starts preparing the new plan again")
          }
          .buttonStyle(.outline)
          .controlSize(.small)
          .layoutPart(.note, words: false)
          .padding(.top, 8)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .layoutRow(.listGroup)
    .paddedAsDividedRow()
    .accessibilityElement(children: .contain)
    .onChange(of: rebuild) {
      if rebuild != .failed {
        retried = false
      }
    }
    .alert(
      Text("Couldn't save", tableName: "Plan", comment: "Title of an error saving the goal"),
      isPresented: $retryFailed
    ) {
    } message: {
      Text(
        "Check your connection and try again.", tableName: "Plan",
        comment: "Explains a failed save")
    }
  }

  private func retry() {
    retrying = true

    Task {
      let started = await learner.retryRebuild(goalID: goalID)
      retried = started
      retryFailed = !started
      retrying = false
    }
  }
}
