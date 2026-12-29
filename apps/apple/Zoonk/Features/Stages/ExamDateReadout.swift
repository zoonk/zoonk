import SwiftUI

/// Main's `ExamDateReadout`: the exam's day as the Plan's second readout, a flag, the day and
/// month, the year small. A date that isn't confirmed is the same readout in gray behind a "~".
struct ExamDateReadout: View {
  let examDate: GoalPlan.ExamDate

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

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

          Text(
            smallYear(
              examDate.namedMonth ? PlanDate.monthAndYear(date) : PlanDate.dayAndYear(date),
              dynamicTypeSize: dynamicTypeSize, legibilityWeight: legibilityWeight)
          )
          .typeStyle(.readout)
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

/// One text, so the gap beside the year is as small as a quantity's before its unit.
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

struct ExamDateButton: View {
  let context: PlanContext
  let examDate: GoalPlan.ExamDate

  var body: some View {
    if examDate.date != nil {
      Button {
        context.show(.examDate)
      } label: {
        ExamDateReadout(examDate: examDate)
      }
      .buttonStyle(.plain)
      .accessibilityAddTraits(.isButton)
    } else {
      Button {
        context.show(.examDate)
      } label: {
        Label {
          Text("Add exam date", tableName: "Plan", comment: "Opens the exam date's sheet")
        } icon: {
          Image(systemName: "flag")
        }
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    }
  }
}
