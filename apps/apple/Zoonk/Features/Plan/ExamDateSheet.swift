import SwiftUI

/// Main's `ExamDateSheet`: the exam's day and its Save. A month the learner named stays a month
/// until they pick its day, so the calendar opens on that month with no day picked; with no date it
/// opens on the offered date's month, or this one. The Plan's top and Adjust
/// plan each present it from above their panes, so a rotation keeps it on top.
struct ExamDateSheet: View {
  @Environment(\.dismiss) private var dismiss
  @State private var editor: PlanEditor
  @State private var picked: Date?

  let plan: GoalPlan
  let examDate: GoalPlan.ExamDate

  init(goalId: String, plan: GoalPlan, examDate: GoalPlan.ExamDate, store: PlanStore) {
    self.plan = plan
    self.examDate = examDate
    _editor = State(initialValue: PlanEditor(goalId: goalId, store: store))
  }

  var body: some View {
    let namedMonth = examDate.namedMonth && examDate.date != nil
    let stored = examDate.date.flatMap(PlanDate.date)
    let day = namedMonth ? nil : stored
    let bounds = Self.bounds(today: plan.today)
    let shown = picked ?? day
    let offered = examDate.noticeDay.flatMap { PlanDate.date($0.date) }
    let month = Self.clamp(stored ?? offered ?? bounds.lowerBound, to: bounds)
    let canSave =
      picked != nil && (namedMonth || shown.map(PlanDate.isoDate) != examDate.date)

    NavigationStack {
      ZoonkList {
        Section {
          ExamCalendar(
            selection: Binding(get: { shown }, set: { picked = $0 }), month: month, bounds: bounds
          )
          .accessibilityLabel(
            Text("Exam date", tableName: "Plan", comment: "Setting: the exam's date"))
        } header: {
          if namedMonth, let date = examDate.date {
            Text(
              "\(PlanDate.longText(date, month: true)) for now. Pick the day when you know it.",
              tableName: "Plan",
              comment:
                "A month the learner named stands until they pick the day; the argument is the month the learner named, like 'May 2027'"
            )
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .textCase(nil)
          }
        }

        if let noticeDay = examDate.noticeDay {
          Section {
            VStack(alignment: .leading, spacing: 8) {
              planNoticeDayText(noticeDay)
                .typeStyle(.note)
                .foregroundStyle(.mutedForeground)

              Button {
                save(noticeDay.date)
              } label: {
                Text(
                  "Use this date", tableName: "Plan", comment: "Takes the notice's day as the date")
              }
              .buttonStyle(.outline)
              .controlSize(.small)
            }
          }
        }
      }
      .environment(\.timeZone, .gmt)
      .disabled(editor.isSaving)
      .navigationTitle(
        Text("Exam date", tableName: "Plan", comment: "Setting: the exam's date")
      )
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
      .bottomBar {
        BusyButton(
          isBusy: editor.isSaving,
          action: {
            if let shown { save(PlanDate.isoDate(shown)) }
          }
        ) {
          Text("Save", tableName: "Plan", comment: "Saves the goal's date")
        }
        .buttonStyle(.mainAction)
        .disabled(!canSave)
      }
      .alert(
        Text("Couldn't save", tableName: "Plan", comment: "Title of an error saving the plan"),
        isPresented: Binding(get: { editor.failed }, set: { editor.failed = $0 })
      ) {
      } message: {
        Text(
          "Check your connection and try again.", tableName: "Plan",
          comment: "Explains a failed save")
      }
    }
    .presentationDetents([.large])
    .onDisappear { editor.cancel() }
  }

  private func save(_ isoDate: String) {
    editor.run {
      if await editor.change([.examDate(isoDate)]) {
        dismiss()
      }
    }
  }

  /// Core's `getTargetDateBounds`.
  private static func bounds(today: String) -> ClosedRange<Date> {
    let start = PlanDate.date(today) ?? .now
    let day: TimeInterval = 24 * 60 * 60
    return start.addingTimeInterval(day)...start.addingTimeInterval(3650 * day)
  }

  private static func clamp(_ date: Date, to bounds: ClosedRange<Date>) -> Date {
    min(max(date, bounds.lowerBound), bounds.upperBound)
  }
}

/// The exam's day as its notice or official calendar gives it, or its likely day.
func planNoticeDayText(_ noticeDay: GoalPlan.ExamDate.NoticeDay) -> Text {
  let date = PlanDate.format(noticeDay.date, .sentence, today: PlanDate.today())

  if noticeDay.estimated {
    return Text("The exam's likely date is \(date).", tableName: "Plan")
  }

  return Text("The official exam date is \(date). Use it?", tableName: "Plan")
}

/// Adjust plan's row for the exam's day: its date, "~" when it's the likely day, or "Not set".
struct ExamDateRow: View {
  let examDate: GoalPlan.ExamDate
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      ListRow(Text("Exam date", tableName: "Plan", comment: "Setting: the exam's date")) {
        Image(systemName: "flag")
      } trailing: {
        Text(verbatim: value)
          .foregroundStyle(Color(.foreground))
      }
      .disclosureChevron()
    }
  }

  private var value: String {
    guard let date = examDate.date else {
      return String(
        localized: "Not set", table: "Plan", comment: "The exam date row while nobody knows the day"
      )
    }

    let written = PlanDate.format(
      date, examDate.namedMonth ? .rowMonth : .row, today: date, year: .always)

    return examDate.estimated
      ? String(
        localized: "~\(written)", table: "Plan",
        comment: "An estimated day or month, like '~Nov 20'")
      : written
  }
}
