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
    let stored = examDate.date.flatMap { PlanDate.date($0) }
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
              planNoticeDayText(
                date: noticeDay.date, dayNumber: noticeDay.dayNumber, estimated: noticeDay.estimated
              )
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)

              UseDateButton(date: noticeDay.dayNumber == nil ? nil : noticeDay.date, size: .large) {
                save(noticeDay.date)
              }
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
      .saveFailedAlert(
        isPresented: Binding(get: { editor.failed }, set: { editor.failed = $0 }))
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

/// Adjust plan's row for the exam's day: its date, "~" when it's the likely day, or "Not set".
struct ExamDateRow: View {
  let examDate: GoalPlan.ExamDate
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      SettingRowLabel(
        title: Text("Exam date", tableName: "Plan", comment: "Setting: the exam's date"),
        systemImage: "flag",
        value: examDate.label
          ?? Text(
            "Not set", tableName: "Plan", comment: "The exam date row while nobody knows the day")
      )
      .disclosureChevron()
    }
  }
}

extension GoalPlan.ExamDate {
  var label: Text? {
    guard let date else { return nil }
    let written = PlanDate.format(
      date, namedMonth ? .rowMonth : .row, today: date, year: .always)

    return Text(
      verbatim: estimated
        ? String(
          localized: "~\(written)", table: "Plan",
          comment: "An estimated day or month, like '~Nov 20'")
        : written)
  }
}
