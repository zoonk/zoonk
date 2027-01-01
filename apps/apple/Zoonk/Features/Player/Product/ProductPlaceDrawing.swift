import SwiftUI

/// Main's `ProductPlace`: where the thing people look for is, over the button, the setting or the
/// field. A drawing on its own ground, except that an address opens and what people need somewhere
/// else can be copied.
struct ProductPlaceDrawing: View {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @ScaledMetric(relativeTo: .callout) private var boxHeight = 48.0

  let place: ProductPlace

  /// An address opens, so nobody has to take it anywhere.
  private var copied: String? { place.link == nil ? place.copied : nil }

  private var spoken: Text {
    Text(
      verbatim: (place.path + [place.label, place.value].compactMap(\.self))
        .joined(separator: ", "))
  }

  var body: some View {
    AsWideAsItsContent(minimum: 280) {
      VStack(alignment: .leading, spacing: 14) {
        if !place.path.isEmpty { path }
        control
      }
    }
    .padding(20)
    .panel(fill: .muted.opacity(0.5))
  }

  private var path: some View {
    FlowLayout(spacing: 4, rowSpacing: 2) {
      ForEach(Array(place.path.enumerated()), id: \.offset) { index, name in
        HStack(spacing: 4) {
          Text(verbatim: name)
          if index < place.path.count - 1 {
            Image(systemName: "chevron.forward").imageScale(.small)
          }
        }
      }
    }
    .typeStyle(.body)
    .foregroundStyle(.mutedForeground)
    // Said with what it leads to.
    .accessibilityHidden(true)
  }

  @ViewBuilder private var control: some View {
    switch place.kind {
    case .press:
      box(alignment: .center) { Text(verbatim: place.label).multilineTextAlignment(.center) }
        .overlay(alignment: .bottomTrailing) { hand.offset(x: 12, y: 20) }
        .padding(.trailing, 12)
        .padding(.bottom, 16)
    case .keys:
      FlowLayout(spacing: 8) {
        ForEach(Array(place.keys.enumerated()), id: \.offset) { _, key in
          Text(verbatim: key)
            .typeStyle(.reading.weight(.medium))
            .foregroundStyle(Color(.foreground))
            .padding(.horizontal, 14)
            .frame(minWidth: boxHeight, minHeight: boxHeight)
            .background { face }
        }
      }
      .environment(\.layoutDirection, .leftToRight)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(spoken)
    case .open: opened
    case .choose:
      box {
        Text(verbatim: place.label).frame(maxWidth: .infinity, alignment: .leading)
        Image(systemName: "checkmark").fontWeight(.bold).foregroundStyle(.success)
      }
    case .turnOn:
      box {
        Text(verbatim: place.label).frame(maxWidth: .infinity, alignment: .leading)
        Capsule()
          .fill(.success)
          .frame(width: 40, height: 24)
          .overlay(alignment: .trailing) {
            Circle().fill(Color(.background)).padding(2)
          }
      }
    case .type: field
    }
  }

  @ViewBuilder private var opened: some View {
    switch place.opens {
    case .page:
      box {
        Text(verbatim: place.label).frame(maxWidth: .infinity, alignment: .leading)
        Image(systemName: "chevron.forward").foregroundStyle(.mutedForeground)
      }
    case .file: named("doc", radius: Radius.lg)
    case .address:
      // Round at one line, and no rounder when a long address takes more.
      if let link = place.link {
        Link(destination: link) { named("globe", radius: boxHeight / 2) }
          .buttonStyle(.plain)
      } else {
        named("globe", radius: boxHeight / 2)
      }
    }
  }

  private func named(_ symbol: String, radius: CGFloat) -> some View {
    box(radius: radius) {
      Image(systemName: symbol).foregroundStyle(.mutedForeground)
      Text(verbatim: place.label)
        .typeStyle(.code)
        .frame(maxWidth: .infinity, alignment: .leading)
      if place.link != nil { Image(systemName: "arrow.up.right") }
    }
    .environment(\.layoutDirection, .leftToRight)
  }

  /// Its name over the box with what goes in it.
  private var field: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(verbatim: place.label)
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityHidden(true)
      box {
        // A space keeps an empty field's line, for the caret to stand on.
        Text(verbatim: place.value ?? " ")
          .fontWeight(.regular)
          .textRenderer(TypedWithCaret())
          .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
  }

  private func box(
    alignment: Alignment = .leading, radius: CGFloat = Radius.lg,
    @ViewBuilder _ content: () -> some View
  ) -> some View {
    HStack(spacing: 12) { content() }
      .typeStyle(.reading.weight(.medium))
      .foregroundStyle(Color(.foreground))
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, alignment == .center ? 28 : 16)
      .padding(.trailing, copied == nil ? 0 : CopyCode.side(dynamicTypeSize))
      .padding(.vertical, 8)
      .frame(
        maxWidth: alignment == .center ? nil : .infinity, minHeight: boxHeight,
        alignment: alignment
      )
      .background { face(radius) }
      .contentShape(.rect(cornerRadius: radius, style: .continuous))
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(spoken)
      .overlay(alignment: .trailing) {
        if let copied { CopyCode(code: copied, surface: Color(.background)).padding(8) }
      }
  }

  private var face: some View { face(Radius.lg) }

  private func face(_ radius: CGFloat) -> some View {
    let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
    return shape.fill(Color(.background)).overlay { shape.strokeBorder(.border, lineWidth: 2) }
  }

  private var hand: some View {
    ZStack {
      Image(systemName: "hand.point.up.left.fill").foregroundStyle(Color(.background))
      Image(systemName: "hand.point.up.left").foregroundStyle(Color(.foreground))
    }
    .font(.system(size: 28))
  }
}

/// Its content on one line where that fits, and at least `minimum` wide where there's room for it.
private struct AsWideAsItsContent: Layout {
  let minimum: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let ideal = subviews.first?.sizeThatFits(.unspecified).width ?? 0
    let width = min(max(ideal.rounded(.up), minimum), proposal.width ?? .infinity)
    let height = subviews.first?.sizeThatFits(ProposedViewSize(width: width, height: nil)).height
    return CGSize(width: width, height: height ?? 0)
  }

  // copied-on-purpose: SwiftUI asks every layout of one view to place it the same way.
  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    subviews.first?.place(
      at: bounds.origin, proposal: ProposedViewSize(width: bounds.width, height: nil))
  }
}

/// The caret right after the last word, on its own line.
private struct TypedWithCaret: TextRenderer {
  func draw(layout: Text.Layout, in context: inout GraphicsContext) {
    for line in layout { context.draw(line) }
    guard let last = layout.last?.typographicBounds.rect else { return }

    context.fill(
      Path(
        roundedRect: CGRect(x: last.maxX + 2, y: last.minY, width: 2, height: last.height),
        cornerRadius: 1),
      with: .color(.success))
  }
}
