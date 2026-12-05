import SwiftUI

/// Main's lucide snail on a button that plays slowly, since SF Symbols has no snail, drawn at the
/// size and weight of the symbols beside it.
struct SnailIcon: View {
  @Environment(\.typeStyle) private var lineStyle
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  var body: some View {
    let size = 1.1 * lineStyle.pointSize(dynamicTypeSize)

    SnailGlyph()
      .stroke(style: StrokeStyle(lineWidth: size / 14, lineCap: .round, lineJoin: .round))
      .frame(width: size, height: size)
      .accessibilityHidden(true)
  }
}

/// Lucide's snail, drawn in its 24-unit grid.
private struct SnailGlyph: Shape {
  func path(in rect: CGRect) -> Path {
    let unit = rect.width / 24
    var path = Path()

    func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
      CGPoint(x: rect.minX + x * unit, y: rect.minY + y * unit)
    }

    func arc(_ x: CGFloat, _ y: CGFloat, radius: CGFloat, from start: Double, to end: Double) {
      path.addArc(
        center: point(x, y), radius: radius * unit, startAngle: .degrees(start),
        endAngle: .degrees(end), clockwise: true)
    }

    path.move(to: point(2, 13))
    arc(8, 13, radius: 6, from: 180, to: 0)
    arc(10, 13, radius: 4, from: 0, to: -180)
    arc(8, 13, radius: 2, from: 180, to: 0)

    path.addEllipse(
      in: CGRect(origin: point(2, 5), size: CGSize(width: 16 * unit, height: 16 * unit)))

    path.move(to: point(2, 21))
    path.addLine(to: point(14, 21))
    path.addCurve(to: point(22, 13), control1: point(18.4, 21), control2: point(22, 17.4))
    path.addLine(to: point(22, 7))
    arc(20, 7, radius: 2, from: 0, to: -180)
    path.addLine(to: point(18, 13))

    path.move(to: point(18, 3))
    path.addLine(to: point(19.1, 5.2))
    path.move(to: point(22, 3))
    path.addLine(to: point(20.9, 5.2))

    return path
  }
}
