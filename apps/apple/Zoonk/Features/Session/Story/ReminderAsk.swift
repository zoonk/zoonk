import SwiftUI

/// The week's ask about a daily reminder, kept by the story above its screens.
struct ReminderAsk: Equatable {
  /// "HH:MM" in `timeZone`.
  var time: String
  let timeZone: String

  init(_ reminder: StoryBeat.Week.Reminder) {
    time = ReminderTime.rounded(reminder.time)
    timeZone = reminder.timeZone
  }

  var label: String {
    let how = String(
      localized: "Daily push reminder", table: "Session",
      comment:
        "Under a time of day: what the learner gets at that time, every day, as a notification on their phone."
    )

    return [how, ReminderTime.zoneName(timeZone)].compactMap(\.self).joinedFacts()
  }
}

/// The ask's one value: the time, large, which opens the system's time wheel.
struct ReminderAskTime: View {
  @Binding var ask: ReminderAsk

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight
  @State private var isPicking = false

  var body: some View {
    let time = ReminderTime.formatted(ask.time)

    VStack(spacing: 8) {
      Button {
        isPicking = true
      } label: {
        HStack(spacing: 8) {
          BigQuantity.text(
            time,
            unitFont: BigQuantity.unitFont(
              dynamicTypeSize: dynamicTypeSize, legibilityWeight: legibilityWeight,
              beside: .momentReadout)
          )
          .stageReadoutStyle()
          .foregroundStyle(Color(.foreground))

          Image(systemName: "chevron.down")
            .typeStyle(.reading.weight(.medium))
            .foregroundStyle(.mutedForeground)
        }
        .frame(minHeight: 44)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(
        Text("Reminder time", tableName: "Reminders", comment: "The time study reminders go out")
      )
      .accessibilityValue(Text(verbatim: time))
      .popover(isPresented: $isPicking) {
        DatePicker(selection: selection, displayedComponents: .hourAndMinute) {
          Text("Reminder time", tableName: "Reminders", comment: "The time study reminders go out")
        }
        .datePickerStyle(.wheel)
        .labelsHidden()
        .environment(\.timeZone, .gmt)
        .padding(.horizontal)
        .presentationCompactAdaptation(.popover)
      }

      Text(verbatim: ask.label)
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .multilineTextAlignment(.center)
    }
    .layoutBlock(.readout)
  }

  private var selection: Binding<Date> {
    Binding {
      ReminderTime.date(ask.time)
    } set: {
      ask.time = ReminderTime.string($0)
    }
  }
}
