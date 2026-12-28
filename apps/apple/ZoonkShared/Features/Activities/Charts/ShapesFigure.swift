import SwiftUI

struct SetupResult: Decodable {
  let inputs: [ActivityCheck.Input]
  let minY: Double?
  let maxY: Double?
  let y: Double
}

struct ShapesFigure: View {
  var items: [ModelShapes.Drawn]
  var setup: SetupResult?
  var verdict: Bool?

  /// A label never draws smaller than this on screen, however narrow the drawing.
  private static let minLabelPoints = 12.0
  private static let arrowLength = 9.0
  private static let arrowHalfWidth = 5.0

  var body: some View {
    Canvas { context, size in
      let scale = min(size.width / ModelShapes.width, size.height / ModelShapes.height)
      context.translateBy(
        x: (size.width - ModelShapes.width * scale) / 2,
        y: (size.height - ModelShapes.height * scale) / 2)
      context.scaleBy(x: scale, y: scale)

      let minimum = scale > 0 ? Self.minLabelPoints / scale : 0
      let tick = items.compactMap { item -> CGRect? in
        guard case .text(_, let text) = item.shape, Self.isTick(text) else { return nil }
        return labelBox(item, in: context, minimum: minimum)
      }.min { $0.minY < $1.minY }

      for item in items {
        draw(item, in: &context, minLabelSize: minimum, tick: tick)
      }
      if let setup, let verdict {
        if verdict, let top = setup.minY, let bottom = setup.maxY {
          for x in [90.0, 230.0] {
            let end = x + (x < 160 ? -6 : 6)
            var path = Path()
            path.move(to: CGPoint(x: x, y: top))
            path.addLine(to: CGPoint(x: end, y: top))
            path.addLine(to: CGPoint(x: end, y: bottom))
            path.addLine(to: CGPoint(x: x, y: bottom))
            context.stroke(path, with: .color(.successText), lineWidth: 3)
          }
        }
        let dot = Path(ellipseIn: CGRect(x: 155, y: setup.y - 5, width: 10, height: 10))
        context.fill(dot, with: .color(verdict ? .successText : .destructiveText))
        context.stroke(dot, with: .color(Color(.background)), lineWidth: 1)
      }
    }
    .aspectRatio(ModelShapes.width / ModelShapes.height, contentMode: .fit)
    .frame(maxWidth: 384)
    .frame(maxWidth: .infinity)
  }

  private func color(_ tone: ModelShapes.Tone) -> Color {
    switch tone {
    case .accent: .vizAccent
    case .background: Color(.background)
    case .highlight: .vizHighlight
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

  private static func isTick(_ text: String) -> Bool {
    text.drop(while: { $0.isWhitespace || "+−-".contains($0) }).first?.isNumber == true
  }

  private func labelBox(_ item: ModelShapes.Drawn, in context: GraphicsContext, minimum: Double)
    -> CGRect?
  {
    guard case .text(let size, let text) = item.shape else { return nil }
    let label = context.resolve(Text(verbatim: text).font(.system(size: max(size, minimum))))
    let bounds = label.measure(in: CGSize(width: CGFloat.infinity, height: CGFloat.infinity))
    let baseline = label.firstBaseline(in: bounds)
    return CGRect(x: item.x, y: item.y - baseline, width: bounds.width, height: bounds.height)
  }

  private func draw(
    _ item: ModelShapes.Drawn, in context: inout GraphicsContext, minLabelSize: Double,
    tick: CGRect?
  ) {
    let tone =
      item.color.map {
        Color(red: Double($0.red) / 255, green: Double($0.green) / 255, blue: Double($0.blue) / 255)
      } ?? color(item.tone)
    var layer = context
    layer.opacity = item.opacity
    let fillOpacity = item.tone == .background ? 1 : 0.45

    switch item.shape {
    case .part(let paths):
      layer.translateBy(x: item.x, y: item.y)
      for path in paths {
        layer.drawLayer(svg: path.path, paint: path.color, stroke: path.stroke)
      }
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
      guard var box = labelBox(item, in: context, minimum: minLabelSize) else { return }
      if let tick, !Self.isTick(text), box.minY <= tick.minY, box.intersects(tick) {
        box.origin.x = tick.maxX + tick.height / 2
        box.origin.y = max(0, box.minY)
      }
      layer.draw(
        Text(verbatim: text).font(.system(size: max(size, minLabelSize))).foregroundStyle(tone),
        at: box.origin, anchor: .topLeading)
    }
  }
}

extension GraphicsContext {
  fileprivate mutating func drawLayer(svg: String, paint: String, stroke: Double) {
    let path = Path(svg: svg)
    let color = layerColor(paint)
    if stroke == 0 {
      fill(path, with: .color(color))
    } else {
      self.stroke(
        path, with: .color(color),
        style: StrokeStyle(lineWidth: stroke, lineCap: .round, lineJoin: .round))
    }
  }
  private func layerColor(_ text: String) -> Color {
    guard let rgb = Int(text.dropFirst(), radix: 16) else { return .primary }
    return Color(
      red: Double(rgb >> 16) / 255, green: Double((rgb >> 8) & 255) / 255,
      blue: Double(rgb & 255) / 255)
  }
}
