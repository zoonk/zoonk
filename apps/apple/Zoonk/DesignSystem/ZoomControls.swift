import SwiftUI

struct ZoomControls: View {
  let scale: Double
  let canFit: Bool
  let maxScale: Double
  let onZoomOut: () -> Void
  let onFit: () -> Void
  let onZoomIn: () -> Void
  let zoomOutLabel: Text
  let fitLabel: Text
  let zoomInLabel: Text

  var body: some View {
    HStack(spacing: 8) {
      Button(action: onZoomOut) {
        Label {
          zoomOutLabel
        } icon: {
          Image(systemName: "minus")
        }
      }
      .buttonStyle(.ghost.icon)
      .disabled(scale <= 1)

      Button(action: onFit) {
        Label {
          Text(scale, format: .percent.precision(.fractionLength(0)))
            .monospacedDigit()
        } icon: {
          Image(systemName: "arrow.up.left.and.arrow.down.right")
        }
      }
      .buttonStyle(.outline)
      .accessibilityLabel(fitLabel)
      .accessibilityValue(Text(scale, format: .percent.precision(.fractionLength(0))))
      .disabled(!canFit)

      Button(action: onZoomIn) {
        Label {
          zoomInLabel
        } icon: {
          Image(systemName: "plus")
        }
      }
      .buttonStyle(.ghost.icon)
      .disabled(scale >= maxScale)
    }
    .controlSize(.large)
    .frame(maxWidth: .infinity)
  }
}
