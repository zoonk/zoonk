import SwiftUI

/// The idea's name shows even when it repeats the screen's title: the strip, the opening map and the
/// end map all name an idea by its `label`.
struct LessonIdeaStrip: View {
  @Environment(\.stacksContent) private var isStacked

  let summary: LessonSummary
  let index: Int

  var body: some View {
    let idea = summary.ideas[index]

    HStack(spacing: 12) {
      if !isStacked {
        LessonIdeaMiniMap(count: summary.ideas.count, current: index)
      }

      VStack(alignment: .leading, spacing: 8) {
        Chip(
          Text(
            "Idea \(index + 1) of \(summary.ideas.count)", tableName: "Player",
            comment:
              "Above a lesson screen: which of the lesson map's ideas the screen teaches, such as 'Idea 2 of 4'."
          ))

        if let label = idea.label {
          Text(label)
            .typeStyle(.snugReading.weight(.semibold))
            .foregroundStyle(Color(.foreground))
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      if let icon = idea.icon {
        LessonIconImage(icon: icon, size: 44)
      }
    }
    .padding(.bottom, 12)
    .overlay(alignment: .bottom) {
      Rectangle()
        .fill(.border)
        .frame(height: 1)
    }
    .accessibilityElement(children: .combine)
  }
}

extension LessonStep {
  func idea(in summary: LessonSummary?) -> Int? {
    guard let index = marks?.ideaIndex, let summary, summary.ideas.indices.contains(index) else {
      return nil
    }

    return index
  }
}

/// This idea in progress blue: the learner's place in the lesson.
private struct LessonIdeaMiniMap: View {
  @ScaledMetric(relativeTo: .headline) private var scale: CGFloat = 1.25

  let count: Int
  let current: Int

  private static let gaps = CGSize(width: 14, height: 12)
  private static let margin: CGFloat = 6

  var body: some View {
    let slots = LessonIdeaSlot.slots(count: count)
    let rows = LessonIdeaSlot.rows(of: slots)
    let scale = scale
    let gaps = CGSize(width: Self.gaps.width * scale, height: Self.gaps.height * scale)
    let margin = Self.margin * scale

    Canvas { context, size in
      let center = CGPoint(x: size.width / 2, y: margin + CGFloat(-rows.lowerBound) * gaps.height)
      let points = LessonIdeaSlot.points(of: slots, around: center, gaps: gaps)

      for point in points {
        var spoke = Path()
        spoke.move(to: center)
        spoke.addLine(to: point)
        context.stroke(spoke, with: .color(.faint.opacity(0.6)), lineWidth: scale)
      }

      context.fill(Self.dot(at: center, radius: 2 * scale), with: .color(.faint))

      for (index, point) in points.enumerated() {
        if index == current {
          context.fill(
            Self.dot(at: point, radius: 6 * scale), with: .color(.success.opacity(0.25)))
          context.fill(Self.dot(at: point, radius: 3.5 * scale), with: .color(.success))
        } else {
          context.fill(Self.dot(at: point, radius: 3 * scale), with: .color(.faint))
        }
      }
    }
    .frame(
      width: gaps.width * 2 + margin * 2,
      height: CGFloat(rows.count - 1) * gaps.height + margin * 2
    )
    .accessibilityHidden(true)
  }

  private static func dot(at point: CGPoint, radius: CGFloat) -> Path {
    Path(
      ellipseIn: CGRect(
        x: point.x - radius, y: point.y - radius, width: radius * 2, height: radius * 2))
  }
}

struct LessonOpeningMap: View {
  @Environment(\.stacksContent) private var isStacked

  let summary: LessonSummary

  @State private var expanded: Int?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(
        "What you’ll learn in this lesson", tableName: "Player",
        comment: "Heading above the ideas on a lesson's opening screen."
      )
      .typeStyle(.reading.weight(.semibold))
      .accessibilityAddTraits(.isHeader)

      DividedRows {
        ForEach(Array(summary.ideas.enumerated()), id: \.offset) { index, idea in
          VStack(alignment: .leading, spacing: 0) {
            DisclosureGroup(
              isExpanded: Binding(
                get: { expanded == index },
                set: { expanded = $0 ? index : nil }
              )
            ) {
              Text((idea.about ?? "").isolatingRightToLeft)
                .typeStyle(.body)
                .foregroundStyle(.mutedForeground)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.leading, isStacked ? 0 : 44)
                .padding(.bottom, 12)
            } label: {
              ideaLabel(idea, index: index)
            }
          }
          .padsItselfAsDividedRow()
        }
      }
      .disclosureGroupStyle(.foldOnRail)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func ideaLabel(_ idea: LessonSummary.Idea, index: Int) -> some View {
    let position = Text(
      "Idea \(index + 1) of \(summary.ideas.count)", tableName: "Player",
      comment:
        "Above a lesson screen: which of the lesson map's ideas the screen teaches, such as 'Idea 2 of 4'."
    )

    return ListRow(idea.label.map { Text($0.isolatingRightToLeft) } ?? position, valuePart: .glyphs)
    {
      Text(index + 1, format: .number)
        .typeStyle(.data)
        .padding(4)
        .frame(minWidth: 32, minHeight: 32)
        .background(.muted, in: .circle)
        .accessibilityLabel(position)
        .accessibilityHidden(idea.label == nil)
    } trailing: {
      if !isStacked, let icon = idea.icon {
        LessonIconImage(icon: icon, size: 32)
      }
    }
  }
}
