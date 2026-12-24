import SwiftUI

struct ZoomControls: View {
  let scale: Double
  let canFit: Bool
  let maxScale: Double
  let onZoomOut: () -> Void
  let onFit: () -> Void
  let onZoomIn: () -> Void

  var body: some View {
    HStack(spacing: 8) {
      Button(action: onZoomOut) {
        Label {
          Text("Zoom out", tableName: "ZoomControls")
        } icon: {
          Image(systemName: "minus")
        }
      }
      .buttonStyle(.outline.icon)
      .labelStyle(.iconOnly)
      .disabled(scale <= 1)

      Button(action: onFit) {
        Label {
          Text(scale, format: .percent.precision(.fractionLength(0)))
            .monospacedDigit()
        } icon: {
          Image(systemName: "viewfinder")
        }
      }
      .buttonStyle(.outline)
      .accessibilityLabel(Text("Fit to screen", tableName: "ZoomControls"))
      .accessibilityValue(Text(scale, format: .percent.precision(.fractionLength(0))))
      .disabled(!canFit)

      Button(action: onZoomIn) {
        Label {
          Text("Zoom in", tableName: "ZoomControls")
        } icon: {
          Image(systemName: "plus")
        }
      }
      .buttonStyle(.outline.icon)
      .labelStyle(.iconOnly)
      .disabled(scale >= maxScale)
    }
    .controlSize(.large)
    .frame(maxWidth: .infinity)
  }
}
