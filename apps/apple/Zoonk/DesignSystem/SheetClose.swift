import SwiftUI

extension View {
  /// A sheet's way out: the system's close button at the top's trailing end, the same on every
  /// sheet. Only a form the learner types into has "Cancel" instead, as its cancellation action,
  /// since closing it loses what they typed.
  func sheetClose(isDisabled: Bool = false, _ close: @escaping () -> Void) -> some View {
    toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        Button(role: .close, action: close)
          .disabled(isDisabled)
      }
    }
  }

  /// Keep the same opaque surface under the content at every detent, including over another sheet.
  func zoonkSheet() -> some View {
    zoonkStyles()
      .presentationBackground(Color(.background))
      .environment(\.pageColor, Color(.background))
      .sheetColumn()
      .environment(\.isInSheet, true)
      .countsAsOpenSheet()
  }
}
