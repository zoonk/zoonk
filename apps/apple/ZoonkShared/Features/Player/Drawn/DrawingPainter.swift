import SwiftUI

/// Paints a drawing's shapes in the drawing's own units.
@MainActor
struct DrawingPainter {
  let stage: DrawingStage
  let isNight: Bool
  /// A small drawing's lines come out thicker than its size asks, or they'd vanish.
  var lineScale = 1.0

  func paint(
    _ shapes: some Sequence<PaintedShape>, in context: GraphicsContext, halo: Color? = nil
  ) {
    for shape in shapes where shape.opacity > 0.01 {
      paint(shape, in: context, halo: halo)
    }
  }

  func paint(_ shape: PaintedShape, in context: GraphicsContext, halo: Color? = nil) {
    var context = context
    context.opacity *= shape.opacity

    if let clip = shape.clip {
      context.clip(to: Path(roundedRect: clip, cornerRadius: shape.clipRound))
    }

    if shape.turn != 0 {
      context.translateBy(x: shape.center.x, y: shape.center.y)
      context.rotate(by: .degrees(shape.turn))
      context.translateBy(x: -shape.center.x, y: -shape.center.y)
    }

    switch shape.traits.kind {
    case .box: paint(box(shape), of: shape, in: context)
    case .path: paint(Path(shape.outline?.path ?? CGMutablePath()), of: shape, in: context)
    case .image:
      if shape.traits.isGray { context.addFilter(.grayscale(1)) }
      if let icon = shape.traits.icon.flatMap({ stage.icons[$0] }) {
        context.draw(icon, in: shape.frame)
      }
    case .text: write(shape, in: context, halo: halo)
    }
  }

  func color(_ paint: DrawnPaint) -> Color {
    let color = isNight ? paint.night : paint.day
    return Color(
      .sRGB, red: color.red, green: color.green, blue: color.blue, opacity: color.opacity)
  }

  private func box(_ shape: PaintedShape) -> Path {
    let most = min(shape.frame.width, shape.frame.height) / 2
    let corners = shape.corners.map { min($0, most) }

    if Set(corners).count == 1 {
      return Path(roundedRect: shape.frame, cornerRadius: corners[0], style: .circular)
    }

    return Path(
      roundedRect: shape.frame,
      cornerRadii: RectangleCornerRadii(
        topLeading: corners[0], bottomLeading: corners[3], bottomTrailing: corners[2],
        topTrailing: corners[1]), style: .circular)
  }

  private func paint(_ path: Path, of shape: PaintedShape, in context: GraphicsContext) {
    if let fill = shape.fill {
      context.fill(path, with: .color(color(fill)))
    }

    if let stroke = shape.stroke {
      let cap: CGLineCap =
        switch shape.traits.cap {
        case .round: .round
        case .square: .square
        case nil: .butt
        }
      let join: CGLineJoin =
        switch shape.traits.join {
        case .round: .round
        case .bevel: .bevel
        case nil: .miter
        }

      context.stroke(
        path, with: .color(color(stroke)),
        style: StrokeStyle(
          lineWidth: shape.strokeWidth * lineScale, lineCap: cap, lineJoin: join, miterLimit: 4,
          dash: shape.traits.dash.map { $0 * lineScale }))
    }
  }

  /// A font that draws the words wider than the server measured them is squeezed into that width.
  private func write(_ shape: PaintedShape, in context: GraphicsContext, halo: Color?) {
    guard let color = shape.color else { return }
    let words = stage.words(of: shape)
    let scale = shape.size / DrawingStage.pointSize
    let width = words.width * scale
    let room = shape.frame.width
    let squeeze = width > room && room > 0 ? room / width : 1
    let left =
      switch shape.traits.anchor {
      case .middle: shape.frame.midX - width * squeeze / 2
      case .end: shape.frame.maxX - width * squeeze
      case nil: shape.frame.minX
      }
    let path = words.path.applying(
      CGAffineTransform(translationX: left, y: shape.frame.minY)
        .scaledBy(x: scale * squeeze, y: scale))

    let own = shape.halo.map { (self.color($0), shape.haloWidth) }
    if let (color, width) = halo.map({ ($0, 3) }) ?? own {
      context.stroke(
        path, with: .color(color), style: StrokeStyle(lineWidth: width, lineJoin: .round))
    }

    context.fill(path, with: .color(self.color(color)))

    if shape.traits.isUnderlined {
      context.fill(
        Path(
          CGRect(
            x: left, y: shape.frame.minY + shape.size * 0.12, width: width * squeeze,
            height: max(1, shape.size * 0.06))), with: .color(self.color(color)))
    }
  }
}
