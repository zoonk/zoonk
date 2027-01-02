import SwiftUI

struct StatusMark: View {
  enum Status {
    case done
    case next
    case skipped
    case skippedBlock
    case todo
  }

  let status: Status

  @ScaledMetric(relativeTo: .body) private var skippedRing = 8.0
  @ScaledMetric(relativeTo: .body) private var nextDot = 8.0
  @ScaledMetric(relativeTo: .body) private var nextRing = 3.0

  var body: some View {
    mark
      .markColumn()
      .accessibilityHidden(true)
  }

  @ViewBuilder
  private var mark: some View {
    switch status {
    case .done:
      Image(systemName: "checkmark")
        .fontWeight(.bold)
        .foregroundStyle(.success)
    case .next:
      // Main's: a dot in a faint ring of its own color.
      Circle()
        .fill(.success)
        .frame(width: nextDot, height: nextDot)
        .padding(nextRing)
        .background(Circle().fill(Color.success.opacity(0.25)))
    case .skipped:
      Image(systemName: "forward.fill")
        .imageScale(.small)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    case .skippedBlock:
      Circle()
        .strokeBorder(Color.mutedForeground.opacity(0.5), lineWidth: 1.5)
        .frame(width: skippedRing, height: skippedRing)
    case .todo:
      Image(systemName: "circle.fill")
        .imageScale(.small)
        .typeStyle(.small)
        .foregroundStyle(Color(.foreground).opacity(0.2))
    }
  }
}

extension LocalizedStringResource {
  /// Spoken for what the learner already knew: a chapter, a stage or a lesson.
  static var passedOver: LocalizedStringResource {
    LocalizedStringResource(
      "chapterMarkSkipped", defaultValue: "Skipped", table: "Plan",
      comment: "[item-status] Spoken on a chapter the learner already knew, before its title")
  }
}

extension View {
  /// One width for every mark in a column of rows, so their titles start on one edge at every
  /// text size. A mark never grows past it (`KindMark` shrinks a wide symbol): a glyph wider than
  /// its slot kept a list's rows re-measuring each other without end.
  func markColumn() -> some View {
    modifier(MarkColumn())
  }
}

private struct MarkColumn: ViewModifier {
  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .body) private var width = MarkColumnMetrics.width

  func body(content: Content) -> some View {
    content.frame(minWidth: width, alignment: isStacked ? .leading : .center)
  }
}

enum MarkColumnMetrics {
  static let width = 16.0
  static let gap = 12.0
}

extension View {
  /// A system `Label` drawn as a row takes `ListRow`'s mark column and gap, so a list's words
  /// start on one edge whichever piece draws each row.
  func rowLabelColumn() -> some View {
    modifier(RowLabelColumn())
  }
}

private struct RowLabelColumn: ViewModifier {
  @ScaledMetric(relativeTo: .body) private var width = MarkColumnMetrics.width

  func body(content: Content) -> some View {
    content
      .labelReservedIconWidth(width)
      .labelIconToTitleSpacing(MarkColumnMetrics.gap)
  }
}
