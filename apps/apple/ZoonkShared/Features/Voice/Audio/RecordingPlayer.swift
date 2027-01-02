import SwiftUI

struct RecordingButton<Title: View>: View {
  let loading: Bool
  let playing: Bool
  let retries: Bool
  /// A tap while it plays pauses it instead of ending it.
  var pauses = false
  var style: ZoonkButtonStyle = .mainAction
  let action: () -> Void
  @ViewBuilder let label: () -> Title

  var body: some View {
    Button(action: action) {
      Label {
        label()
      } icon: {
        if loading {
          ProgressView()
            .controlSize(.small)
        } else if retries {
          Image(systemName: "arrow.counterclockwise")
        } else {
          Image(systemName: pauses ? "pause.fill" : playing ? "stop.fill" : "play.fill")
        }
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(style.icon)
    .controlSize(.large)
  }
}

struct RecordingTimeline: View {
  let seconds: Int?
  let share: Double

  var body: some View {
    return HStack(spacing: 12) {
      Meter(
        value: share,
        fill: Color(.foreground), height: 4)

      // The length's room is kept while it isn't known, so the line doesn't move when it is.
      Text(verbatim: PlanDate.clock(seconds: seconds ?? 0))
        .typeStyle(.data)
        .monospacedDigit()
        .foregroundStyle(.mutedForeground)
        .opacity(seconds == nil ? 0 : 1)
    }
    .accessibilityHidden(true)
  }
}
