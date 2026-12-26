import SwiftUI

extension View {
  /// What a menu lists, or the menu itself: a switch there is the menu's own checkmark row, which
  /// the app's switch style would draw disabled.
  func menuSwitches() -> some View {
    toggleStyle(.automatic)
  }
}

struct ColumnSwitchStyle: ToggleStyle {
  func makeBody(configuration: Configuration) -> some View {
    Toggle(configuration)
      .toggleStyle(.switch)
      // The system switch's ink extends 2pt past its layout frame on iOS 27.
      .padding(.trailing, 2)
  }
}
