import SwiftUI

/// The learner's own set at a glance: a line for each time through a part.
struct PlayedStrips: View {
  let score: PlayScore
  /// Nil where nothing kept how each step went, such as a lesson opened again another day.
  let marks: [[PlayWork.Mark]]?

  @ScaledMetric(relativeTo: .callout) private var height = 20.0

  var body: some View {
    VStack(alignment: .leading, spacing: 20) {
      ForEach(Array(score.parts.enumerated()), id: \.offset) { index, part in
        strip(part, marks: marks.flatMap { $0.indices.contains(index) ? $0[index] : nil } ?? [])
      }
    }
  }

  private func strip(_ part: PlayScore.Part, marks: [PlayWork.Mark]) -> some View {
    let sequence = part.sequence
    let count = max(part.steps.count, 1)

    return VStack(alignment: .leading, spacing: 8) {
      if let title = part.title {
        Text(verbatim: title).typeStyle(.stepHeading.weight(.medium))
      }

      VStack(spacing: 6) {
        ForEach(Array(stride(from: 0, to: sequence.count, by: count)), id: \.self) { start in
          PlayedLine(steps: part.steps, marks: Array(marks.dropFirst(start).prefix(count)))
            .frame(height: height)
        }
      }
      .environment(\.layoutDirection, .leftToRight)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(label(sequence.filter { !$0.isRest }, marks: marks))
    }
  }

  private func label(_ played: [PlayStep], marks: [PlayWork.Mark]) -> Text {
    // Play along listens to nothing.
    guard marks.contains(where: { $0 != .along && $0 != .rest }) else {
      return Text(played.map(\.spokenName), format: .list(type: .and))
    }

    let heard = marks.count { $0 == .heard }
    return Text(
      "\(heard) of \(played.count) heard", tableName: "ActivitiesPlay",
      comment: "VoiceOver, on what the learner played: how many of a tune's notes the app heard.")
  }
}

/// One block a note, as wide as it lasts: filled where it was heard, open where it wasn't, and
/// neutral where nothing listened.
private struct PlayedLine: View {
  private static let gap = 3.0

  let steps: [PlayStep]
  let marks: [PlayWork.Mark]

  var body: some View {
    Canvas { context, size in
      let shortest = steps.map(\.beats).min() ?? 1
      let beats = steps.reduce(0) { $0 + $1.beats }
      let gap = min(Self.gap, size.width / beats * shortest * 0.3)
      let unit = (size.width + gap) / beats
      var x = 0.0

      for (index, step) in steps.enumerated() {
        defer { x += step.beats * unit }
        if step.isRest { continue }

        let block = CGRect(x: x, y: 0, width: step.beats * unit - gap, height: size.height)
        let radius = min(Radius.sm, block.width / 3)

        switch marks.indices.contains(index) ? marks[index] : .along {
        case .heard:
          context.fill(shape(block, radius), with: .color(.success))
        case .helped, .missed:
          context.stroke(
            shape(block.insetBy(dx: 0.75, dy: 0.75), radius), with: .color(.mutedForeground),
            lineWidth: 1.5)
        case .along, .rest:
          context.fill(shape(block, radius), with: .color(.surface3))
        }
      }
    }
  }

  private func shape(_ rect: CGRect, _ radius: Double) -> Path {
    Path(roundedRect: rect, cornerRadius: radius, style: .continuous)
  }
}
