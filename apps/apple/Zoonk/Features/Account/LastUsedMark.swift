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
        .background(Color(.background))
        .alignmentGuide(.top) { $0[VerticalAlignment.center] }
        .padding(.trailing, 12)
        .allowsHitTesting(false)
      }
    }
  }
}
