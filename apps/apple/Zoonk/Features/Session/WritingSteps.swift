import SwiftUI

/// Main's `WritingSteps`: the next stop being written, under its title: its bar filling as the run
/// goes, the step it's on and about how long is left. `name`, when the stop calls what's written
/// something else than its run does, such as a practice's questions.
struct WritingSteps: View {
  let wait: GenerationWait
  var name: LocalizedStringResource?

  var body: some View {
    let title = name ?? wait.kind.name

    TimelineView(.periodic(from: .now, by: 1)) { context in
      let phases = wait.visiblePhases

      GenerationMeter(
        label: Text(title), share: wait.shownShare(at: context.date),
        weights: phases.map(\.seconds), states: phases.map(\.state),
        step: step(title), compact: true)
    }
    .frame(maxWidth: 320)
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .combine)
  }

  /// The step it's on, and "Done" once it's written, while Up next reads the stop again.
  private func step(_ title: LocalizedStringResource) -> Text {
    guard !wait.isDone else {
      return Text(
        "Done", tableName: "Plan", comment: "[completion-status] Spoken state of a lesson done")
    }

    return Text(wait.workingLabel ?? String(localized: title))
  }
}
