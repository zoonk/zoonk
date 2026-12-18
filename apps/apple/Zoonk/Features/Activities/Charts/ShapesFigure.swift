import SwiftUI

/// Main's `ShapesFigure`: a `shapes` drawing in its 320 × 200 frame, scaled to the width. `ghost`
/// draws an earlier state faintly underneath, without its labels, so what changed shows against
/// what was.
struct ShapesFigure: View {
  let items: [ModelShapes.Drawn]
  var ghost: [ModelShapes.Drawn]? = nil

  /// A label never draws smaller than this on screen, however narrow the drawing.
  private static let minLabelPoints = 12.0
  private static let ghostOpacity = 0.25
  private static let arrowLength = 9.0
  private static let arrowHalfWidth = 5.0

  var body: some View {
    let faint = (ghost ?? []).filter {
      if case .text = $0.shape { false } else { true }
    }
    .map { $0.faded(Self.ghostOpacity) }

    Canvas { context, size in
      let scale = min(size.width / ModelShapes.width, size.height / ModelShapes.height)
      context.translateBy(
        x: (size.width - ModelShapes.width * scale) / 2,
        y: (size.height - ModelShapes.height * scale) / 2)
      context.scaleBy(x: scale, y: scale)

      for item in faint + items {
        draw(item, in: &context, minLabelSize: scale > 0 ? Self.minLabelPoints / scale : 0)
      }
    }
    .aspectRatio(ModelShapes.width / ModelShapes.height, contentMode: .fit)
    .frame(maxWidth: 384)
    .frame(maxWidth: .infinity)
  }

  private func color(_ tone: ModelShapes.Tone) -> Color {
    switch tone {
    case .accent: .vizAccent
    case .background: Color(.systemBackground)
    case .ink: Color(.foreground)
    case .secondary: .vizSecondary
    }
  }

  /// A head at the line's end, pointing along it; nothing for a line of no length.
  private static func arrowHead(from start: CGPoint, to end: CGPoint) -> Path? {
    let length = hypot(end.x - start.x, end.y - start.y)
    guard length > 0 else { return nil }

    let along = CGPoint(x: (end.x - start.x) / length, y: (end.y - start.y) / length)
    let base = CGPoint(x: end.x - along.x * arrowLength, y: end.y - along.y * arrowLength)
    let side = CGPoint(x: -along.y * arrowHalfWidth, y: along.x * arrowHalfWidth)

    var path = Path()
    path.move(to: end)
    path.addLine(to: CGPoint(x: base.x + side.x, y: base.y + side.y))
    path.addLine(to: CGPoint(x: base.x - side.x, y: base.y - side.y))
    path.closeSubpath()
    return path
  }

  private func draw(
    _ item: ModelShapes.Drawn, in context: inout GraphicsContext, minLabelSize: Double
  ) {
    let tone =
      item.color.map {
        Color(red: Double($0.red) / 255, green: Double($0.green) / 255, blue: Double($0.blue) / 255)
      } ?? color(item.tone)
    var layer = context
    layer.opacity = item.opacity
    let fillOpacity = item.tone == .background ? 1 : 0.45

    switch item.shape {
    case .line(let x2, let y2, let arrow):
      let start = CGPoint(x: item.x, y: item.y)
      let end = CGPoint(x: x2, y: y2)
      var path = Path()
      path.move(to: start)
      path.addLine(to: end)
      layer.stroke(path, with: .color(tone), lineWidth: 2)

      if arrow, let head = Self.arrowHead(from: start, to: end) {
        layer.fill(head, with: .color(tone))
      }
    case .rectangle(let width, let height):
      let path = Path(CGRect(x: item.x, y: item.y, width: width, height: height))
      layer.fill(path, with: .color(tone.opacity(fillOpacity)))
      layer.stroke(path, with: .color(tone), lineWidth: 2)
    case .ellipse(let rx, let ry):
      let path = Path(
        ellipseIn: CGRect(x: item.x - rx, y: item.y - ry, width: rx * 2, height: ry * 2))
      layer.fill(path, with: .color(tone.opacity(fillOpacity)))
      layer.stroke(path, with: .color(tone), lineWidth: 2)
    case .text(let size, let text):
      layer.draw(
        Text(verbatim: text).font(.system(size: max(size, minLabelSize))).foregroundStyle(tone),
        at: CGPoint(x: item.x, y: item.y), anchor: .bottomLeading)
    }
  }
}
