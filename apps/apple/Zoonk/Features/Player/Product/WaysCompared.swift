import SwiftUI

/// Each way someone does this today with what it's good for and where it stops, and the company's
/// last.
struct WaysCompared: View {
  let compare: WaysToCompare

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      ForEach(Array(compare.others.enumerated()), id: \.offset) { _, way in
        row(way, isOurs: false)
        RowDivider()
      }
      row(compare.ours, isOurs: true)
    }
    .padding(16)
    .frame(maxWidth: .infinity, alignment: .leading)
    .panel()
  }

  private func row(_ way: WaysToCompare.Way, isOurs: Bool) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(verbatim: way.name)
        .typeStyle(.reading.weight(isOurs ? .semibold : .medium))
        .accessibilityAddTraits(.isHeader)
      fact(
        way.goodFor, symbol: "checkmark", tone: .success,
        name: Text(
          "Good for:", tableName: "Player",
          comment: "Read by screen readers before what one way of doing something does well."))
      fact(
        way.stopsAt, symbol: "minus", tone: .mutedForeground,
        name: Text(
          "Stops at:", tableName: "Player",
          comment: "Read by screen readers before where one way of doing something falls short.")
      )
      .foregroundStyle(.mutedForeground)
    }
    .foregroundStyle(Color(.foreground))
  }

  private func fact(_ text: String, symbol: String, tone: Color, name: Text) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: MarkColumnMetrics.gap) {
      Image(systemName: symbol)
        .fontWeight(.semibold)
        .foregroundStyle(tone)
        .markColumn()
        .accessibilityLabel(name)
      LessonRichText(text)
        .fixedSize(horizontal: false, vertical: true)
    }
    .typeStyle(.reading)
    .accessibilityElement(children: .combine)
  }
}
