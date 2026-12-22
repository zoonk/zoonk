import SwiftUI

/// The learner's own set at a glance: a line for each time through a part.
struct PlayedStrips: View {
  let score: PlayScore
  /// Nil where nothing kept how each step went, such as a lesson opened again another day.
  let marks: [[PlayWork.Mark]]?

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      ForEach(tunes, id: \.first) { parts in
        VStack(alignment: .leading, spacing: 12) {
          if let title = parts.first.flatMap({ score.parts[$0].title }) {
            Text(verbatim: title).typeStyle(.stepHeading.weight(.medium))
          }

          ForEach(parts, id: \.self) { index in
            lines(
              score.parts[index],
              marks: marks.flatMap { $0.indices.contains(index) ? $0[index] : nil } ?? [])
          }
        }
      }
    }
  }

  /// Parts of one tune played one after another share its name.
  private var tunes: [[Int]] {
    score.parts.indices.reduce(into: []) { tunes, index in
      if index > 0, let title = score.parts[index].title, title == score.parts[index - 1].title {
        tunes[tunes.count - 1].append(index)
      } else {
        tunes.append([index])
      }
    }
  }

  private func lines(_ part: PlayScore.Part, marks: [PlayWork.Mark]) -> some View {
    let sequence = part.sequence
    // One sound played again stays on its line.
    let count = part.steps.count == 1 ? sequence.count : part.steps.count

    return VStack(spacing: 4) {
      ForEach(Array(stride(from: 0, to: sequence.count, by: max(count, 1))), id: \.self) { from in
        MeterParts(
          parts: sequence.indices[from..<min(from + count, sequence.count)].map { index in
            MeterParts.Part(
              weight: sequence[index].beats,
              fill: fill(
                sequence[index].isRest
                  ? .rest : marks.indices.contains(index) ? marks[index] : .along))
          },
          height: 20, gap: 3, gapsShare: 0.15, minimumWidth: 0)
      }
    }
    .environment(\.layoutDirection, .leftToRight)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label(sequence.filter { !$0.isRest }, marks: marks))
  }

  private func fill(_ mark: PlayWork.Mark) -> MeterParts.Part.Fill {
    switch mark {
    case .heard: .color(.success)
    case .helped, .missed: .open
    case .along: .color(.mutedForeground.opacity(0.35))
    case .rest: .color(.clear)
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
