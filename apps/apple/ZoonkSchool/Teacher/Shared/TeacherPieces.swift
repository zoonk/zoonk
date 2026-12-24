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

/// Where a part of a page would be, when only that part couldn't be read.
struct PartNotRead: View {
  let read: any CachedResource

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("This part didn’t load", tableName: "Teacher")
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
      Button {
        Task { await read.refresh() }
      } label: {
        Text("Try again", tableName: "Teacher")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    }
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
        Text("Done", tableName: "Teacher")
      }
      .buttonStyle(.mainAction)
    }
  }
}

/// One of a few names to see, in a row that scrolls sideways when they don't fit.
struct PickChips<ID: Hashable>: View {
  struct Choice: Identifiable {
    let id: ID
    let name: String
    var isDone = false
  }

  private let choices: [Choice]
  private let picked: ID?
  private let name: Text
  private let pick: (ID) -> Void

  init(_ choices: [Choice], picked: ID?, name: Text, pick: @escaping (ID) -> Void) {
    self.choices = choices
    self.picked = picked
    self.name = name
    self.pick = pick
  }

  var body: some View {
    HorizontalScroll {
      HStack(spacing: 8) {
        ForEach(choices) { choice in
          ToggleChip(isOn: choice.id == picked, kind: .one) {
            pick(choice.id)
          } label: {
            HStack(spacing: 6) {
              if choice.isDone { DoneMark() }
              Text(verbatim: choice.name)
            }
          }
        }
      }
    }
    .scrollIndicators(.hidden)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(name)
  }
}

/// What everyone with a student must know.
struct AlertLine: View {
  let words: String

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 6) {
      Image(systemName: "exclamationmark.circle")
        .foregroundStyle(.warning)
        .accessibilityHidden(true)
      Text(verbatim: words)
    }
  }
}
