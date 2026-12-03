import SwiftUI

/// Main's `StopsLine`: the day as a line of stops. Done ones are blue checks, the next one is large
/// with its kind's mark, and later ones are small outlines. `arrives` plays the one beat, once: the
/// stop just finished gets its check and the track fills to the next.
struct StopsLine: View {
  struct Stop: Hashable {
    let done: Bool
    let kind: LearnKind
  }

  /// How the next stop stands: ready to start, still being written, failed to open, closed by a
  /// limit, or a stop of another day (`later`), drawn in neutral.
  enum NextState {
    case ready, waiting, failed, locked, later
  }

  let stops: [Stop]
  /// The index of the stop the screen is about.
  let next: Int
  var state = NextState.ready
  /// Says the same to VoiceOver ("2 of 5 done today").
  let label: Text
  var arrives = false

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.celebrates) private var celebrates
  @State private var filled = false

  /// With more stops than a phone's width holds as marks, the small ones are dots.
  private var isDense: Bool { stops.count > 7 }

  private var plays: Bool { arrives && celebrates && !reduceMotion }

  var body: some View {
    HStack(spacing: 0) {
      ForEach(Array(stops.enumerated()), id: \.offset) { index, stop in
        if index > 0 {
          track(done: stops[index - 1].done, fills: plays && index == next)
        }

        if index == next {
          NextStopMark(kind: stop.kind, state: state)
        } else {
          small(stop)
        }
      }
    }
    // Room for the next stop's halo, which reaches past its mark.
    .padding(.horizontal, 8)
    .frame(maxWidth: .infinity)
    .layoutBlock(.graphic)
    .task {
      guard plays, !filled else { return }

      withAnimation(.easeOut(duration: .fill).delay(.beat)) {
        filled = true
      }
    }
    .accessibilityElement()
    .accessibilityLabel(label)
    .accessibilityAddTraits(.isImage)
  }

  private func track(done: Bool, fills: Bool) -> some View {
    Rectangle()
      .fill(.surface3)
      .overlay(alignment: .leading) {
        if done {
          Rectangle()
            .fill(.success)
            .scaleEffect(x: fills && !filled ? 0.001 : 1, anchor: .leading)
        }
      }
      .frame(minWidth: isDense ? 4 : 8, maxWidth: .infinity)
      .frame(height: 2)
  }

  @ViewBuilder
  private func small(_ stop: Stop) -> some View {
    if isDense {
      Circle()
        .fill(stop.done ? Color.success : .clear)
        .overlay {
          if !stop.done {
            Circle().strokeBorder(Color.border)
          }
        }
        .frame(width: 10, height: 10)
    } else if stop.done {
      Image(systemName: "checkmark")
        .font(.system(size: 12, weight: .bold))
        .foregroundStyle(Color(.systemBackground))
        .frame(width: 28, height: 28)
        .background(.success, in: .circle)
    } else {
      Image(systemName: stop.kind.systemImage)
        .font(.system(size: 12, weight: .medium))
        .foregroundStyle(.mutedForeground)
        .frame(width: 28, height: 28)
        .overlay {
          Circle().strokeBorder(Color.border)
        }
    }
  }
}

private struct NextStopMark: View {
  let kind: LearnKind
  let state: StopsLine.NextState

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    mark
      .font(.system(size: 30, weight: .medium))
      .foregroundStyle(ink)
      .frame(width: 80, height: 80)
      .background(fill, in: .circle)
      .overlay {
        Circle().strokeBorder(ring, lineWidth: 2)
      }
      .background {
        Circle().fill(halo).padding(-8)
      }
  }

  @ViewBuilder
  private var mark: some View {
    switch state {
    case .ready, .later:
      Image(systemName: kind.systemImage)
    case .waiting:
      ProgressView()
        .controlSize(.large)
        .tint(ink)
    case .failed:
      Image(systemName: "exclamationmark.circle")
    case .locked:
      Image(systemName: "lock")
    }
  }

  private var isNeutral: Bool { state == .locked || state == .later }

  private var ink: Color {
    switch state {
    case .failed: .warningText
    case .locked, .later: Color(.foreground)
    case .ready, .waiting: .successText
    }
  }

  private var fill: Color {
    switch state {
    case .failed: Color.warning.opacity(0.12)
    case .locked, .later: Color.surface3.opacity(0.4)
    case .ready, .waiting: Color.success.opacity(0.1)
    }
  }

  private var ring: Color {
    switch state {
    case .failed: .warning
    case .locked, .later: .border
    case .ready, .waiting: .success
    }
  }

  private var halo: Color {
    switch state {
    case .failed: Color.warning.opacity(0.18)
    case .locked, .later: Color(.foreground).opacity(0.05)
    case .ready, .waiting: Color.success.opacity(0.15)
    }
  }
}
