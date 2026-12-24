import SwiftUI

/// Main's `GateWords`: what stopped, and at most one line under it.
struct GateWords: View {
  var title: Text?
  var line: Text?

  /// A wide bottom bar's note ends with its buttons.
  @Environment(\.multilineTextAlignment) private var textAlignment

  private var alignment: HorizontalAlignment { textAlignment == .trailing ? .trailing : .leading }

  var body: some View {
    VStack(alignment: alignment, spacing: 2) {
      if let title {
        title
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
      }

      if let line {
        // A short break's wait counts down here without the line changing width.
        line
          .typeStyle(.body)
          .monospacedDigit()
          .foregroundStyle(.mutedForeground)
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: Alignment(horizontal: alignment, vertical: .center))
  }
}
