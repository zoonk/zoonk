import SwiftUI

extension View {
  /// A change to the goal or its plan that didn't save, said in an alert over the screen that made
  /// it. `reports` is false for a refusal the alert stands in for, which isn't a failure.
  func saveFailedAlert(isPresented: Binding<Bool>, reports: Bool = true) -> some View {
    alert(
      Text(
        "Couldn't save", tableName: "Plan",
        comment: "Title of an error saving the goal or the plan"),
      isPresented: isPresented
    ) {
    } message: {
      Text(
        "Check your connection and try again.", tableName: "Plan",
        comment: "Explains a failed save")
    }
    .reportsShownFailure(reports ? .change : nil, when: isPresented.wrappedValue)
  }
}
