import SwiftUI

/// One step of a strip, as wide as it lasts.
struct StepChip: View {
  let name: String
  let state: PlayStepState
  /// Keeps the name once it's played, where the strip is read back.
  var showsName = false
  var radius = Radius.xl
  var fill: Color = .muted

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)

    Group {
      if state == .played(.heard), !showsName {
        Image(systemName: "checkmark").imageScale(.small)
      } else {
        Text(verbatim: name).lineLimit(1).fixedSize()
      }
    }
    .foregroundStyle(ink)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(background, in: shape)
    .overlay {
      switch state {
      case .now:
        shape.strokeBorder(Color(.foreground), lineWidth: 2)
      case .played(.helped), .played(.missed):
        shape.strokeBorder(
          .mutedForeground.opacity(0.6), style: StrokeStyle(lineWidth: 2, dash: [5, 4]))
      default:
        EmptyView()
      }
    }
    .clipShape(shape)
  }

  private var ink: Color {
    switch state {
    case .played(.heard): .successText
    case .played: .mutedForeground
    case .now, .ahead, .hidden: Color(.foreground)
    }
  }

  private var background: Color {
    switch state {
    case .played(.heard): .success.opacity(0.15)
    case .played(.along): .surface3
    case .played: .clear
    case .now: .selectedTint
    case .ahead, .hidden: fill
    }
  }
}

/// The learner's own set, part by part, as it was played.
struct PlayedStrips: View {
  let score: PlayScore
  /// Nil where nothing kept how each step went, such as a lesson opened again another day.
  let marks: [[PlayWork.Mark]]?

  @ScaledMetric(relativeTo: .callout) private var width = 44.0

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      ForEach(Array(score.parts.enumerated()), id: \.offset) { index, part in
        strip(part, marks: marks.flatMap { $0.indices.contains(index) ? $0[index] : nil })
      }
    }
  }

  private func strip(_ part: PlayScore.Part, marks: [PlayWork.Mark]?) -> some View {
    let steps = part.sequence
    let shortest = steps.map(\.beats).min() ?? 1
    let heard = marks?.count { $0 == .heard } ?? 0
    let played = steps.count { !$0.isRest }

    return VStack(alignment: .leading, spacing: 8) {
      if let title = part.title {
        Text(verbatim: title).typeStyle(.stepHeading.weight(.medium))
      }

      FlowLayout(spacing: 6) {
        ForEach(steps.indices.filter { !steps[$0].isRest }, id: \.self) { index in
          let mark = marks.flatMap { $0.indices.contains(index) ? $0[index] : nil }
          StepChip(
            name: steps[index].name, state: .played(mark ?? .along), showsName: true,
            radius: Radius.lg
          )
          .typeStyle(.snugReading.weight(.semibold))
          .frame(width: width * min(2, steps[index].beats / shortest), height: width)
        }
      }
      .environment(\.layoutDirection, .leftToRight)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(
        marks == nil
          ? Text(steps.filter { !$0.isRest }.map(\.spokenName), format: .list(type: .and))
          : Text(
            "\(heard) of \(played) heard", tableName: "ActivitiesPlay",
            comment:
              "VoiceOver, on what the learner played: how many of a tune's notes the app heard."))
    }
  }
}
