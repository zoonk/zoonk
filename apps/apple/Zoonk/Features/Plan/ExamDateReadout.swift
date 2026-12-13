import SwiftUI

/// Main's `ExamDateReadout`: the exam's day as the Plan's second readout, a flag, the day and
/// month, the year small. A date that isn't confirmed is the same readout in gray behind a "~".
struct ExamDateReadout: View {
  let examDate: GoalPlan.ExamDate

  var body: some View {
    if let date = examDate.date {
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        Image(systemName: "flag")
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)

        HStack(alignment: .firstTextBaseline, spacing: 0) {
          if examDate.estimated {
            Text(verbatim: "~").typeStyle(.readout)
          }

          if examDate.namedMonth {
            MonthYear(isoDate: date, style: .readout)
          } else {
            DayYear(isoDate: date, style: .readout)
          }
        }
        .foregroundStyle(examDate.estimated ? Color.mutedForeground : Color(.foreground))
        .lineLimit(1)
        .fixedSize()
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(verbatim: Self.spoken(examDate, date: date)))
    }
  }

  /// "Exam day: about March 14, 2027".
  static func spoken(_ examDate: GoalPlan.ExamDate, date: String) -> String {
    let written = PlanDate.longText(date, month: examDate.namedMonth)

    return examDate.estimated
      ? String(
        localized: "Exam day: about \(written)", table: "Plan",
        comment:
          "Read aloud for an exam's date that isn't confirmed yet, such as “Exam day: about March 14, 2027”."
      )
      : String(
        localized: "Exam day: \(written)", table: "Plan",
        comment: "Read aloud for an exam's confirmed date.")
  }
}

/// The month big, its year small with its own unit ("2026년"), in the locale's order: one text, so
/// the gap beside the year is as small as a quantity's before its unit.
struct MonthYear: View {
  let isoDate: String
  var style: TypeStyle = .readout

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    Text(
      smallYear(
        PlanDate.monthAndYear(isoDate), dynamicTypeSize: dynamicTypeSize,
        legibilityWeight: legibilityWeight)
    )
    .typeStyle(style)
  }
}

/// The day and month big, the year small, in the locale's order: "Nov 14 2027".
struct DayYear: View {
  let isoDate: String
  var style: TypeStyle = .readout

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    Text(
      smallYear(
        PlanDate.dayAndYear(isoDate), dynamicTypeSize: dynamicTypeSize,
        legibilityWeight: legibilityWeight)
    )
    .typeStyle(style)
  }
}

@MainActor
private func smallYear(
  _ parts: (text: String, year: Range<String.Index>?), dynamicTypeSize: DynamicTypeSize,
  legibilityWeight: LegibilityWeight?
) -> AttributedString {
  var shown = AttributedString(parts.text)

  if let year = parts.year, let range = Range(year, in: shown) {
    shown[range].font = BigQuantity.unitFont(
      dynamicTypeSize: dynamicTypeSize, legibilityWeight: legibilityWeight)
    shown[range].foregroundColor = Color(.mutedForeground)
    shown[range].tracking = 0
  }

  return shown
}
