import SwiftUI

/// A month the learner named stays a month until they pick its day.
struct PlanDateSection: View {
  @State private var isPicking = false
  @State private var picked: Date?
  @State private var saved: Date?

  let editor: PlanEditor
  let goal: LearnerGoal
  let plan: GoalPlan

  var body: some View {
    let schedule = plan.schedule
    let namedMonth = schedule.targetDateNamedMonth && schedule.targetDate != nil
    let estimated = schedule.targetDateEstimated && !namedMonth && schedule.targetDate != nil
    let stored = schedule.targetDate.flatMap(PlanDate.date)
    // A named month's first day and an exam's likely day aren't days the learner chose.
    let day = namedMonth || estimated ? nil : stored
    let bounds = Self.bounds(today: plan.today)

    Section {
      if day != nil || isPicking {
        // The system draws the date's button, so the capture reads it by its ink.
        ListRow(title, valuePart: .glyphs) {
          Image(systemName: "flag")
        } trailing: {
          DatePicker(
            selection: Binding(
              get: { picked ?? day ?? Self.clamp(stored ?? bounds.lowerBound, to: bounds) },
              set: { picked = $0 }),
            in: bounds, displayedComponents: .date
          ) {
            title
          }
          .labelsHidden()
        }
      } else {
        Button {
          isPicking = true
        } label: {
          ListRow(title) {
            Image(systemName: "flag")
          } trailing: {
            if let finishValue {
              Text(verbatim: finishValue)
                .foregroundStyle(Color(.foreground))
            }
          }
          .disclosureChevron()
        }
      }

      if let picked, picked != saved, PlanDate.isoDate(picked) != schedule.targetDate || namedMonth
      {
        Button {
          editor.run {
            if await save(PlanDate.isoDate(picked)) {
              saved = picked
            }
          }
        } label: {
          Text("Save", tableName: "Plan", comment: "Saves the goal's date")
        }
        .layoutCellControl("button")
      }

      if let noticeDay = schedule.noticeDay {
        VStack(alignment: .leading, spacing: 8) {
          planNoticeDayText(noticeDay, document: plan.examDocument)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)

          Button {
            editor.run { await save(noticeDay.date) }
          } label: {
            Text("Use this date", tableName: "Plan", comment: "Takes the notice's day as the date")
          }
          .buttonStyle(.outline)
          .controlSize(.small)
        }
        .layoutSectionText(planNoticeDayText(noticeDay, document: plan.examDocument))
      }
    } footer: {
      SectionFooter {
        // Main says it in the date's own sheet, so only once the learner opens the picker.
        if isPicking, namedMonth, let date = schedule.targetDate {
          Text(
            "\(PlanDate.longText(date, month: true)) for now. Pick the day when you know it.",
            tableName: "Plan",
            comment:
              "A month the learner named stands until they pick the day; the argument is the month the learner named, like 'May 2027'"
          )
        }
      }
    }
    .environment(\.timeZone, .gmt)
    .onChange(of: schedule.targetDate) {
      isPicking = false
      picked = nil
      saved = nil
    }
  }

  private var title: Text {
    goal.kind == .exam
      ? Text("Exam date", tableName: "Plan", comment: "Setting: the exam's date")
      : Text(
        "Finish", tableName: "Plan",
        comment:
          "[end-date-label] A row's label beside the date the plan ends, like “Finish  Jul 2027”: a noun for the end date, never a button that finishes something (German “Ende”, Portuguese “Término”)."
      )
  }

  /// Main's `FinishValue`: the day the learner or the exam set, "~" when it's the exam's likely day.
  /// An exam without one never shows the month its plan finishes, which isn't the exam's date.
  private var finishValue: String? {
    let schedule = plan.schedule

    if let target = schedule.targetDate, schedule.targetDateNamedMonth {
      return PlanDate.format(target, .rowMonth, today: plan.today, year: .always)
    }

    if let target = schedule.targetDate {
      let date = PlanDate.format(target, .row, today: plan.today, year: .always)

      return schedule.targetDateEstimated
        ? String(
          localized: "~\(date)", table: "Plan", comment: "An estimated day or month, like '~Nov 20'"
        )
        : date
    }

    if goal.kind == .exam {
      return String(localized: "To be confirmed", table: "Plan")
    }

    guard goal.status != .paused, plan.end == nil, let endDate = plan.estimate.endDate,
      endDate >= plan.today
    else {
      return nil
    }

    return PlanDate.format(endDate, .rowMonth, today: plan.today, year: .always)
  }

  /// True once saved.
  @discardableResult
  private func save(_ isoDate: String) async -> Bool {
    await editor.change([.targetDate(isoDate)])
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

/// Main's `StudyEverything` for a goal with an end date: dropping it says what it changes first.
struct PlanRemoveDateSection: View {
  let editor: PlanEditor
  let plan: GoalPlan
  var asks = false

  var body: some View {
    let title = Text("Remove end date", tableName: "Plan")

    Section {
      PreviewedPlanChange(
        editor: editor, plan: plan, edits: [.targetDate(nil)], title: title, button: title,
        what: plan.subjectsTakenOut
          ? String(localized: "Every part of your plan, with no end date.", table: "Plan")
          : String(
            localized: "Every part of your goal, with no end date.", table: "Plan",
            comment: "What dropping the goal's end date does"),
        asksOnAppear: asks
      ) { isPreviewing, ask in
        BusyButton(isBusy: isPreviewing, action: ask) {
          title
        }
        .buttonStyle(.outline)
        .controlSize(.small)
        .layoutCellControl("button")
      }
    }
  }
}

/// The exam's day as its notice or official calendar gives it, or its likely day.
func planNoticeDayText(_ noticeDay: GoalPlan.Schedule.NoticeDay, document: ExamDocument) -> Text {
  let date = PlanDate.format(noticeDay.date, .sentence, today: PlanDate.today())

  if noticeDay.estimated {
    return Text("The exam's likely date is \(date).", tableName: "Plan")
  }

  return Text("The official exam date is \(date). Use it?", tableName: "Plan")
}
