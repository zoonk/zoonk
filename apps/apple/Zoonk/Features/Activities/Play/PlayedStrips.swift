import SwiftUI

/// The learner's own set at a glance: a line for each time through a part.
struct PlayedStrips: View {
  let score: PlayScore
  let played: PlayedSet

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      ForEach(tunes, id: \.first) { parts in
        VStack(alignment: .leading, spacing: 12) {
          if let title = parts.first.flatMap({ score.parts[$0].title }) {
            Text(verbatim: title).typeStyle(.stepHeading.weight(.medium))
          }

          ForEach(parts, id: \.self) { index in
            let part = score.parts[index]
            lines(part, marks: played.parts.first { $0.key == part.key }?.marks ?? [])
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

  private func lines(_ part: PlayScore.Part, marks: [PlayMark]) -> some View {
    let played = Array(zip(part.sequence, marks))
    // One sound played again stays on its line.
    let count = part.steps.count == 1 ? played.count : part.steps.count

    return VStack(spacing: 4) {
      ForEach(Array(stride(from: 0, to: played.count, by: max(count, 1))), id: \.self) { from in
        MeterParts(
          parts: played[from..<min(from + count, played.count)].map { step, mark in
            MeterParts.Part(weight: step.beats, fill: fill(mark))
          },
          height: 20, gap: 3, gapsShare: 0.15, minimumWidth: 0)
      }
    }
    .environment(\.layoutDirection, .leftToRight)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label(part.sequence.filter { !$0.isRest }, marks: marks))
  }

  private func fill(_ mark: PlayMark) -> MeterParts.Part.Fill {
    switch mark {
    case .heard: .color(.success)
    case .helped, .missed: .open
    case .along: .color(.mutedForeground.opacity(0.35))
    case .rest: .color(.clear)
    }
  }

  private func label(_ played: [PlayStep], marks: [PlayMark]) -> Text {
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
