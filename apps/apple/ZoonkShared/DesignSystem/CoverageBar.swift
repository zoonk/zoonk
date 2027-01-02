import SwiftUI

/// Main's `CoverageBar`: what is done of a goal's lessons on one track, the lessons studied, then
/// the ones the learner already knew. Shares are 0 to 1.
struct CoverageBar: View {
  let studied: Double
  var known: Double = 0
  var height: CGFloat = 6

  var body: some View {
    let studied = min(max(studied, 0), 1)
    let known = min(max(known, 0), 1 - studied)

    Canvas { context, size in
      let track = Path(
        roundedRect: CGRect(origin: .zero, size: size), cornerRadius: size.height / 2)

      context.fill(track, with: .color(.surface3))
      context.clip(to: track)
      context.fill(
        Path(CGRect(x: 0, y: 0, width: size.width * studied, height: size.height)),
        with: .color(.success))
      context.fill(
        Path(
          CGRect(
            x: size.width * studied, y: 0, width: size.width * known, height: size.height)),
        with: .color(CoverageLegend.knownColor))
    }
    .frame(height: height)
    .accessibilityHidden(true)
  }
}

/// Main's `CoverageLegend`: what the coverage bar's parts are, in its order. The words beside the
/// bar say the numbers, so VoiceOver skips it.
struct CoverageLegend: View {
  struct Shares {
    let studied: Double
    let known: Double
  }

  static let knownColor = Color.mutedForeground.opacity(0.7)

  var body: some View {
    // Rows that wrap like web's, so a large text size moves a part to the next line, never off the edge.
    FlowLayout(spacing: 12, rowSpacing: 4) {
      item(
        Text(
          LocalizedStringResource(
            "coverageStudied", defaultValue: "Studied", table: "Plan",
            comment: "[coverage-label] Legend of a progress bar's part: the lessons studied"))
      ) {
        Circle().fill(.success)
      }

      item(
        Text(
          LocalizedStringResource(
            "coverageKnown", defaultValue: "Already knew", table: "Plan",
            comment: "Legend of a progress bar's part: the lessons the learner already knew"))
      ) {
        Circle().fill(Self.knownColor)
      }

      item(
        Text(
          LocalizedStringResource(
            "coverageNew", defaultValue: "New", table: "Plan",
            comment: "Legend of a progress bar's part: the lessons still new to the learner"))
      ) {
        Circle().strokeBorder(Self.knownColor, lineWidth: 1)
      }
    }
    .typeStyle(.small)
    .foregroundStyle(.mutedForeground)
    .accessibilityHidden(true)
  }

  private func item(_ label: Text, @ViewBuilder dot: () -> some View) -> some View {
    HStack(spacing: 6) {
      dot()
        .frame(width: 6, height: 6)

      label
    }
    .fixedSize()
  }
}
