import SwiftUI

/// Main's `WritingSteps`: the next stop being written, under its title: the step it's on. Its mark's
/// ring (`StopTileMark`'s `writing`) shows how far it got and about how long is left.
struct WritingSteps: View {
  let wait: GenerationWait
  let name: LocalizedStringResource

  var body: some View {
    step
      .shimmering(!wait.isDone)
      .typeStyle(.note)
      .multilineTextAlignment(.center)
      .frame(maxWidth: .infinity)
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
