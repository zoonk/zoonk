import SwiftUI

/// Main's `WritingSteps`: the next stop being written, under its title: the step it's on over about
/// how long is left. Its mark's ring (`StopTileMark`'s `writing`) shows how far it got.
struct WritingSteps: View {
  let wait: GenerationWait
  let name: LocalizedStringResource

  var body: some View {
    TimelineView(.periodic(from: .now, by: 1)) { context in
      let share = wait.shownShare(at: context.date)

      WaitLine(
        step: step, time: waitTimeLeft(weights: wait.visiblePhases.map(\.seconds), share: share),
        isWorking: !wait.isDone, alignment: .center)
    }
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .combine)
  }

  /// The step it's on, and "Done" once it's written, while Up next reads the stop again.
  private var step: Text {
    guard !wait.isDone else {
      return Text(
        "Done", tableName: "Plan", comment: "[completion-status] Spoken state of a lesson done")
    }

    return Text(wait.workingLabel ?? String(localized: name))
  }
}
