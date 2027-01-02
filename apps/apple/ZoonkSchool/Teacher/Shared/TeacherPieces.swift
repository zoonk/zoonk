import SwiftUI

/// Something that's done, drawn as a check.
struct DoneMark: View {
  var body: some View {
    Image(systemName: "checkmark")
      .foregroundStyle(Color(.success))
      .accessibilityHidden(true)
  }
}

/// A task's way out.
struct CloseButton: View {
  let action: () -> Void

  var body: some View {
    Button(role: .close, action: action) {
      Label {
        Text("Close", tableName: "Teacher")
      } icon: {
        Image(systemName: "xmark")
      }
    }
    .keyboardShortcut(.cancelAction)
  }
}

/// Any day from the first of `days` to the last, `yyyy-MM-dd`, in the system's own calendar.
struct PickDaySheet: View {
  @Environment(\.dismiss) private var dismiss
  @State private var date: Date

  private let title: Text
  private let days: ClosedRange<Date>
  private let pick: (String) -> Void

  init(
    title: Text, day: String, days: ClosedRange<String>, pick: @escaping (String) -> Void
  ) {
    self.title = title
    let first = PlanDate.date(days.lowerBound) ?? .distantPast
    self.days = first...max(first, PlanDate.date(days.upperBound) ?? .distantFuture)
    self.pick = pick
    _date = State(initialValue: PlanDate.date(day) ?? first)
  }

  var body: some View {
    DetailsSheet(title: title) {
      DatePicker(selection: $date, in: days, displayedComponents: .date) { title }
        .datePickerStyle(.graphical)
        .labelsHidden()
        // A school's day is the same day wherever its teacher is.
        .environment(\.timeZone, .gmt)
        .listBlock()
    } footer: {
      Button {
        pick(PlanDate.isoDate(date))
        dismiss()
      } label: {
        Text(
          "Done", tableName: "Teacher",
          comment: "[button] Ends what a person was doing and closes it.")
      }
      .buttonStyle(.mainAction)
    }
  }
}
