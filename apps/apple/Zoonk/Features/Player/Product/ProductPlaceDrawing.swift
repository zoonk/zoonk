import SwiftUI

/// Main's `ProductPlace`: where the thing people look for is, and the button, the setting, the field
/// or the words themselves. A drawing, so nothing on it is pressed but the copy of what's typed.
struct ProductPlaceDrawing: View {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.windowHeight) private var windowHeight
  @ScaledMetric(relativeTo: .callout) private var boxHeight = 48.0
  @ScaledMetric(relativeTo: .callout) private var iconSize = 18.0

  let place: ProductPlace

  /// What someone types there, which they can take with them.
  private var copied: String? { place.kind == .type ? place.value : nil }

  /// A share of the window, so the drawing stands at eye level.
  private var minimumHeight: CGFloat {
    sizeClass == .regular ? max(256, windowHeight * 0.42) : max(208, windowHeight * 0.34)
  }

  var body: some View {
    Group {
      if place.kind == .see {
        window
      } else {
        VStack(spacing: 16) {
          if !place.path.isEmpty { path(.center) }
          control
        }
        .frame(maxWidth: 352)
        .padding(.horizontal, 20)
        .padding(.vertical, 36)
      }
    }
    .frame(maxWidth: .infinity, minHeight: minimumHeight)
    .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
    .panel(fill: .muted.opacity(0.4))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        verbatim: (place.path + [place.label, place.value].compactMap(\.self))
          .joined(separator: ", "))
    )
    .accessibilityActions {
      if let copied {
        Button {
          CopyCode.copy(copied)
        } label: {
          CopyCode.label(isCopied: false)
        }
      }
    }
  }

  /// Words come up on a page of the product: a window that runs off the ground it stands on.
  private var window: some View {
    let top: CGFloat = 28
    let bar: CGFloat = 40
    let shape = UnevenRoundedRectangle(
      topLeadingRadius: Radius.xl, topTrailingRadius: Radius.xl, style: .continuous)

    return VStack(spacing: 0) {
      HStack(spacing: 12) {
        HStack(spacing: 6) {
          ForEach(0..<3, id: \.self) { _ in
            Circle().fill(Color.mutedForeground.opacity(0.3)).frame(width: 8, height: 8)
          }
        }
        path(.leading)
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, minHeight: bar, alignment: .leading)
      RowDivider()
      Text(verbatim: place.label)
        .typeStyle(place.opens == .page ? .section : .reading.monospaced())
        .foregroundStyle(Color(.foreground))
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.horizontal, 20)
        .padding(.vertical, 32)
        .frame(maxWidth: .infinity, minHeight: minimumHeight - top - bar)
    }
    .background {
      // Its bottom edge is past the ground's, which cuts it off.
      shape.fill(Color(.background))
        .overlay { shape.strokeBorder(.border, lineWidth: 2) }
        .padding(.bottom, -4)
    }
    .frame(maxWidth: 576)
    .padding(.top, top)
    .padding(.horizontal, 20)
  }

  private func path(_ alignment: HorizontalAlignment) -> some View {
    FlowLayout(spacing: 4, rowAlignment: alignment, rowSpacing: 2) {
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
    .multilineTextAlignment(alignment == .center ? .center : .leading)
  }

  @ViewBuilder private var control: some View {
    switch place.kind {
    case .press:
      box(alignment: .center) { Text(verbatim: place.label).multilineTextAlignment(.center) }
        .fixedSize(horizontal: false, vertical: true)
        .padding(.horizontal, 12)
        .overlay(alignment: .bottomTrailing) { hand.offset(x: 2, y: 20) }
    case .keys:
      FlowLayout(spacing: 8, rowAlignment: .center) {
        ForEach(Array(place.keys.enumerated()), id: \.offset) { _, key in
          Text(verbatim: key)
            .typeStyle(.reading.weight(.medium))
            .foregroundStyle(Color(.foreground))
            .padding(.horizontal, 14)
            .frame(minWidth: boxHeight, minHeight: boxHeight)
            .background { face(.rect(cornerRadius: Radius.lg, style: .continuous)) }
        }
      }
      .environment(\.layoutDirection, .leftToRight)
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
    case .see: EmptyView()
    }
  }

  @ViewBuilder private var opened: some View {
    switch place.opens {
    case .page:
      box {
        Text(verbatim: place.label).frame(maxWidth: .infinity, alignment: .leading)
        Image(systemName: "chevron.forward").foregroundStyle(.mutedForeground)
      }
    case .address: named("globe", in: Capsule())
    case .file: named("doc", in: .rect(cornerRadius: Radius.lg, style: .continuous))
    }
  }

  private func named(_ symbol: String, in shape: some InsettableShape) -> some View {
    box(in: shape) {
      Image(systemName: symbol).foregroundStyle(.mutedForeground)
      Text(verbatim: place.label)
        .typeStyle(.code)
        .frame(maxWidth: .infinity, alignment: .leading)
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
      box {
        // A space keeps an empty field's line, for the caret to stand on.
        Text(verbatim: place.value ?? " ")
          .fontWeight(.regular)
          .textRenderer(TypedWithCaret())
          .padding(.trailing, copied == nil ? 0 : CopyCode.side(dynamicTypeSize))
          .frame(maxWidth: .infinity, alignment: .leading)
      }
      .overlay(alignment: .trailing) {
        if let copied { CopyCode(code: copied, surface: Color(.background)).padding(8) }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func box(
    spacing: CGFloat = 12, alignment: Alignment = .leading,
    in shape: some InsettableShape = .rect(cornerRadius: Radius.lg, style: .continuous),
    @ViewBuilder _ content: () -> some View
  ) -> some View {
    HStack(spacing: spacing) { content() }
      .typeStyle(.reading.weight(.medium))
      .foregroundStyle(Color(.foreground))
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, alignment == .center ? 28 : 16)
      .padding(.vertical, 8)
      .frame(
        maxWidth: alignment == .center ? nil : .infinity, minHeight: boxHeight,
        alignment: alignment
      )
      .background { face(shape) }
  }

  private func face(_ shape: some InsettableShape) -> some View {
    shape.fill(Color(.background)).overlay { shape.strokeBorder(.border, lineWidth: 2) }
  }

  private var hand: some View {
    ZStack {
      Image(systemName: "hand.point.up.left.fill").foregroundStyle(Color(.background))
      Image(systemName: "hand.point.up.left").foregroundStyle(Color(.foreground))
    }
    .font(.system(size: 28))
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
