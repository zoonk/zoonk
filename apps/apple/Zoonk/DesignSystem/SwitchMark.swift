import SwiftUI

/// Main's `SwitchMark`: a switch drawn small as a row's value, on or off, for a row that opens the
/// page where it's set. It isn't a control; the row says on or off to VoiceOver.
struct SwitchMark: View {
  let isOn: Bool

  @ScaledMetric(relativeTo: .body) private var width = 32.0

  var body: some View {
    let height = width * 0.6
    let inset = height * 0.12

    Capsule()
      .fill(isOn ? Color(.foreground) : Color.surface3)
      .frame(width: width, height: height)
      .overlay(alignment: isOn ? .trailing : .leading) {
        Circle()
          .fill(Color(.background))
          .padding(inset)
          .shadow(color: .black.opacity(isOn ? 0 : 0.15), radius: 1, y: 0.5)
      }
      .accessibilityHidden(true)
  }
}
