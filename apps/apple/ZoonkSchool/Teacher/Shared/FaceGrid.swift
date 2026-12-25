import SwiftUI

/// A class's faces: four across on a phone, as many as seven on a wide screen, and fewer when the
/// words are large. A row is as tall as its tallest.
struct FaceGrid: Layout {
  private static let gap = 6.0
  private static let mostAcross = 7

  let faceWidth: Double

  private func across(_ width: Double) -> Int {
    min(max(Int((width + Self.gap) / (faceWidth + Self.gap)), 2), Self.mostAcross)
  }

  private func rows(_ width: Double, _ subviews: Subviews) -> (cell: Double, heights: [Double]) {
    let count = across(width)
    let cell = (width - Self.gap * Double(count - 1)) / Double(count)
    let heights = subviews.map {
      Double($0.sizeThatFits(ProposedViewSize(width: cell, height: nil)).height)
    }

    return (
      cell,
      stride(from: 0, to: heights.count, by: count).map {
        heights[$0..<min($0 + count, heights.count)].max() ?? 0
      }
    )
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions().width
    let heights = rows(width, subviews).heights
    return CGSize(
      width: width, height: heights.reduce(0, +) + Self.gap * Double(max(0, heights.count - 1)))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let count = across(bounds.width)
    let (cell, heights) = rows(bounds.width, subviews)
    var top = bounds.minY

    for (row, height) in heights.enumerated() {
      for index in (row * count)..<min((row + 1) * count, subviews.count) {
        let left = bounds.minX + Double(index % count) * (cell + Self.gap)
        subviews[index].place(
          at: CGPoint(x: left, y: top), proposal: ProposedViewSize(width: cell, height: height))
      }

      top += height + Self.gap
    }
  }
}

/// One student to tap. `note` says to VoiceOver what `mark` and the warning draw in the corners.
struct FaceTile: View {
  enum Tone {
    case outline, plain, solid
  }

  let name: ShownName
  var tone = Tone.plain
  var isOn = false
  var note = ""
  var mark: String?
  var hasWarning = false
  let action: () -> Void

  @Environment(\.colorScheme) private var colorScheme

  var body: some View {
    Button(action: action) {
      VStack(spacing: 4) {
        Face(
          initials: name.initials, color: foreground,
          fill: tone == .solid ? foreground.opacity(0.15) : Color(.background))
        Text(verbatim: name.short)
          .typeStyle(.smallButton)
          .foregroundStyle(foreground)
          .lineLimit(2)
          .multilineTextAlignment(.center)
      }
      .padding(.horizontal, 4)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, minHeight: 64, maxHeight: .infinity)
      .overlay(alignment: .topTrailing) {
        if let mark { corner(mark, foreground) }
      }
      .overlay(alignment: .topLeading) {
        if hasWarning {
          corner("exclamationmark.circle", .warningText)
            // A filled tile is as light or dark as the other mode's page.
            .environment(
              \.colorScheme, tone == .solid ? (colorScheme == .dark ? .light : .dark) : colorScheme)
        }
      }
    }
    .buttonStyle(FaceTileStyle(tone: tone))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(verbatim: [name.full, note].filter { !$0.isEmpty }.joined(separator: ", "))
    )
    .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
    .accessibilityAction(.default, action)
  }

  private var foreground: Color {
    tone == .solid ? Color(.background) : Color(.foreground)
  }

  private func corner(_ symbol: String, _ color: Color) -> some View {
    Image(systemName: symbol)
      .typeStyle(.smallButton)
      .foregroundStyle(color)
      .padding(6)
  }
}

private struct FaceTileStyle: ButtonStyle {
  let tone: FaceTile.Tone

  func makeBody(configuration: Configuration) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    configuration.label
      .background(fill, in: shape)
      .overlay {
        if tone == .outline { shape.strokeBorder(Color(.foreground), lineWidth: 2) }
      }
      .contentShape(shape)
      .opacity(configuration.isPressed ? 0.7 : 1)
  }

  private var fill: Color {
    switch tone {
    case .outline: Color(.background)
    case .plain: .muted
    case .solid: Color(.foreground)
    }
  }
}

/// The width a face asks for, which grows with its words.
struct FaceWidth: DynamicProperty {
  @ScaledMetric(relativeTo: .footnote) var value = 74.0
}
