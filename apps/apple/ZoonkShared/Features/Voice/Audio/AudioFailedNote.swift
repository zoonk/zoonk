import SwiftUI

/// A recording that didn't play; the button that played it is its retry.
struct AudioFailedNote: View {
  static var message: String {
    String(
      localized: "The audio didn’t play.", table: "Onboarding",
      comment: "A level test listening question's message failed to play")
  }

  var body: some View {
    Text(Self.message)
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
  }
}
