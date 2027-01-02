import SwiftUI

struct BookmarkHint: View {
  enum Item {
    case lesson(String?)
    case map
  }
  let item: Item

  private var title: String {
    if case .lesson(let title) = item { return title ?? "" }
    return ""
  }

  @ScaledMetric(relativeTo: .body) private var ring = 36.0

  private var trailingSymbol: String {
    if case .map = item { return "arrow.down.to.line" }
    return "ellipsis"
  }

  var body: some View {
    let card = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    VStack(spacing: 0) {
      HStack(spacing: 12) {
        Image(systemName: "xmark")
          .foregroundStyle(.mutedForeground)

        Text(verbatim: title)
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
          .lineLimit(1)
          .frame(maxWidth: .infinity)

        Image(systemName: "bookmark")
          .foregroundStyle(.energy)
          .frame(width: ring, height: ring)
          .background(Color.energy.opacity(0.15), in: .circle)
          .overlay(Circle().strokeBorder(Color.energy.opacity(0.4), lineWidth: 2))

        Image(systemName: trailingSymbol)
          .foregroundStyle(.mutedForeground)
      }
      .typeStyle(.rowTitle)
      .padding(.horizontal, 16)
      .frame(minHeight: ring + 20)

      Divider()

      switch item {
      case .map:
        MapBranches()
      case .lesson:
        Canvas { context, size in
          for (index, share) in [0.66, 0.92, 0.8, 0.5].enumerated() {
            context.fill(
              Path(
                roundedRect: CGRect(
                  x: 0, y: Double(index) * 20, width: size.width * share, height: 8),
                cornerRadius: 4),
              with: .color(.surface3))
          }
        }
        .frame(height: 68)
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .frame(maxWidth: 448)
    .overlay(card.strokeBorder(Color.border))
    .accessibilityHidden(true)
  }
}

private struct MapBranches: View {
  var body: some View {
    Canvas { context, size in
      let color = GraphicsContext.Shading.color(LearnKind.mindMap.color)
      context.translateBy(x: size.width / 2, y: size.height / 2)
      let scale = min(size.width / 240, size.height / 100)
      context.scaleBy(x: scale, y: scale)
      for x: CGFloat in [-1, 1] {
        for y: CGFloat in [-1, 1] {
          var path = Path()
          path.move(to: .zero)
          path.addCurve(
            to: CGPoint(x: 80 * x, y: 30 * y), control1: CGPoint(x: 50 * x, y: 0),
            control2: CGPoint(x: 30 * x, y: 30 * y))
          context.stroke(path, with: color, lineWidth: 3)
          context.fill(
            Path(
              roundedRect: CGRect(x: x * 86 - 22, y: y * 30 - 6, width: 44, height: 12),
              cornerRadius: 6), with: color)
        }
      }
      context.fill(
        Path(roundedRect: CGRect(x: -32, y: -10, width: 64, height: 20), cornerRadius: 10),
        with: color)
    }
    .frame(height: 112)
  }
}
