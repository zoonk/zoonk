import SwiftUI

extension View {
  /// The system's time wheel for a reminder's "HH:MM", in a popover over the control that opens it.
  func reminderTimePicker(isPresented: Binding<Bool>, selection: Binding<Date>) -> some View {
    presentsPopover(isPresented: isPresented, arrowEdge: .bottom) {
      DatePicker(selection: selection, displayedComponents: .hourAndMinute) {
        Text("Reminder time", tableName: "Reminders", comment: "The time study reminders go out")
      }
      .datePickerStyle(.wheel)
      .labelsHidden()
      .environment(\.timeZone, .gmt)
      .padding(.horizontal)
      .presentationCompactAdaptation(.popover)
    }
  }
}
