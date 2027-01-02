import SwiftUI

extension View {
  /// "Last used" on the outline of the login button this device logged in with last.
  func lastUsedMark(_ isLastUsed: Bool) -> some View {
    overlay(alignment: .topTrailing) {
      if isLastUsed {
        Text(
          "Last used", tableName: "Account",
          comment:
            "A small mark on one of the login buttons: the one this person logged in with last time."
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .padding(.horizontal, 6)
        .background {
          // Only the outline behind it: in dark mode the button's fill isn't the page's color.
          Rectangle().fill(.page).frame(height: 2)
        }
        .fixedSize()
        // No height, so the text centers on the button's edge.
        .frame(height: 0)
        .padding(.trailing, 12)
        .allowsHitTesting(false)
      }
    }
  }
}
