import SwiftUI

/// A part of a drawing that can be pressed. Held still it looks the same: the drawing is read then,
/// so nothing in it may fade the way a plain button does.
struct DrawnPartStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.opacity(configuration.isPressed ? 0.7 : 1)
  }
}
