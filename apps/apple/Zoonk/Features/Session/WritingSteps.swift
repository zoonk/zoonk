import SwiftUI

/// Main's `WritingSteps`: the next stop being written, as one line under its title: a dot for each
/// of the run's real steps and the name of the one it's on.
struct WritingSteps: View {
  let wait: GenerationWait

  var body: some View {
    let phases = wait.visiblePhases
    let step = wait.workingLabel ?? String(localized: wait.kind.name)

    HStack(spacing: 16) {
      HStack(spacing: 10) {
        ForEach(phases) { phase in
          StepDot(state: phase.state)
        }
      }
      .padding(.horizontal, 2)
      .accessibilityHidden(true)

      Text(verbatim: step)
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .frame(minHeight: 24)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(wait.kind.name))
    .accessibilityValue(Text(verbatim: step))
  }
}

/// Main's step dot: done and working filled, the working one ringed; one still to come is a track.
private struct StepDot: View {
  let state: GenerationWait.PhaseState

  var body: some View {
    Circle()
      .fill(state == .waiting ? Color.surface3 : Color.success)
      .frame(width: 8, height: 8)
      .overlay {
        if state == .working {
          Circle()
            .strokeBorder(Color.success, lineWidth: 2)
            .frame(width: 16, height: 16)
        }
      }
  }
}
