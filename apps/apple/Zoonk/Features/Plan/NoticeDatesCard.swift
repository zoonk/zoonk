import SwiftUI

/// Main's `useNoticeDayText`: the exam's day as its notice or official calendar gives it, or its
/// likely day.
func planNoticeDayText(date: String, dayNumber: Int?, estimated: Bool) -> Text {
  let formatted = PlanDate.format(date, .sentence, today: PlanDate.today())
  let day =
    dayNumber.map { number in
      let label = String(localized: "Day \(number)", table: "Exam", comment: "An exam day")
      return "\(label) · \(formatted)"
    } ?? formatted

  if estimated {
    return Text("The exam's likely date is \(day).", tableName: "Plan")
  }

  return Text("The official exam date is \(day). Use it?", tableName: "Plan")
}

/// Main's `UseDateButton`: takes the notice's day as the exam's date.
struct UseDateButton: View {
  var date: String?
  var isBusy = false
  var size: ControlSize = .small
  let action: () -> Void

  var body: some View {
    BusyButton(isBusy: isBusy, icon: .setDate, action: action) {
      if let date {
        Text(
          "Use \(PlanDate.format(date, .sentence, today: PlanDate.today()))", tableName: "Exam",
          comment: "[date-button] The date the plan will use")
      } else {
        Text("Use this date", tableName: "Plan", comment: "Takes the notice's day as the date")
      }
    }
    .buttonStyle(.outline)
    .controlSize(size)
  }
}

/// Main's `NoticeDatesCard`: the day the exam's notice gives, to use, or the sittings closest to a
/// month with none, in a card led by a calendar.
struct NoticeDatesCard<Failure: View>: View {
  let noticeDay: (date: String, dayNumber: Int?, estimated: Bool)?
  let noSitting: (month: String, closest: [String])?
  let isBusy: Bool
  let use: (String) -> Void
  @ViewBuilder var failure: Failure

  var body: some View {
    if let noticeDay {
      card(
        planNoticeDayText(
          date: noticeDay.date, dayNumber: noticeDay.dayNumber, estimated: noticeDay.estimated)
      ) {
        UseDateButton(date: noticeDay.dayNumber == nil ? nil : noticeDay.date, isBusy: isBusy) {
          use(noticeDay.date)
        }
      }
    } else if let noSitting {
      let month = PlanDate.longText(noSitting.month, month: true)

      card(
        Text(
          "No exam date in \(month)", tableName: "Exam",
          comment:
            "An exam with no sitting in the learner's month; the argument is a month like 'May'")
      ) {
        ForEach(noSitting.closest.filter { studyDate($0) != nil }, id: \.self) { closest in
          Button {
            use(closest)
          } label: {
            Text(
              "Use \(PlanDate.format(closest, .sentence, today: PlanDate.today()))",
              tableName: "Exam",
              comment:
                "[date-button] Moves the plan to one of the closest sittings; the argument is its date, like 'May 5, 2027'"
            )
          }
          .buttonStyle(.outline)
          .controlSize(.small)
          .disabled(isBusy)
        }
      }
    }
  }

  private func card(_ title: Text, @ViewBuilder actions: () -> some View) -> some View {
    TodaySuggestionCard(mark: .tile("calendar")) {
      VStack(alignment: .leading, spacing: 10) {
        title
          .typeStyle(.note.weight(.medium))
          .foregroundStyle(Color(.foreground))

        ButtonRow(wraps: true) {
          actions()
        }

        failure
      }
    }
  }
}
