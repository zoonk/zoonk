import SwiftUI

enum GoalRingTrack {
  case standard
  case week
  case today
  case reminder

  func color(contrast: ColorSchemeContrast) -> Color {
    switch self {
    case .standard: .primary.opacity(0.1)
    case .week: .studyTrack(contrast)
    case .today: Color(.foreground).opacity(contrast == .increased ? 0.65 : 0.35)
    case .reminder: Color.success.opacity(contrast == .increased ? 0.8 : 0.5)
    }
  }
}

/// Main's `GoalRing`: a ring filled in `success` this far, over its track, with a mark inside. A day
/// without study is the plain ring.
struct GoalRing<Mark: View>: View {
  /// From 0 to 1.
  let share: Double
  var track = GoalRingTrack.standard
  let size: CGFloat
  /// Main's `key` size: the ring as a mark in a row, with a heavier line.
  var isKey = false
  /// Beside a stronger ring, as a chart's bars beside its best: main's `stroke-success/45`.
  var isQuiet = false
  /// Main's `moving`: a quarter that turns in place of the fill, for a wait past its usual time,
  /// since a full ring means done. Still under Reduce Motion.
  var turns = false
  @ViewBuilder let mark: Mark

  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    let lineWidth = size * (isKey ? 5.5 : 3) / 36

    ZStack {
      Circle()
        .stroke(track.color(contrast: contrast), lineWidth: lineWidth)

      if turns {
        TimelineView(.animation(paused: reduceMotion)) { context in
          let turn =
            context.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 2) / 2

          arc(to: 0.25, lineWidth: lineWidth)
            .rotationEffect(.degrees(reduceMotion ? 0 : turn * 360))
        }
      } else if share > 0 {
        arc(to: min(1, share), lineWidth: lineWidth)
      }

      mark
        .typeStyle(.small.bold())
    }
    .padding(lineWidth / 2)
    .frame(width: size, height: size)
  }

  private func arc(to share: Double, lineWidth: CGFloat) -> some View {
    Circle()
      .trim(from: 0, to: share)
      .stroke(
        Color.success.opacity(isQuiet ? 0.45 : 1),
        style: StrokeStyle(lineWidth: lineWidth, lineCap: .round)
      )
      .rotationEffect(.degrees(-90))
  }
}
