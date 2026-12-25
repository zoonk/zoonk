import SwiftUI

/// Measures are rounded so the parts on screen add up to the total on screen. With a numeric check
/// the total stays hidden until checked: the learner works it out from the parts.
struct GeometryBoardCanvas: View {
  let context: ActivityCanvasContext
  let fields: GeometryBoardFields

  @ActivityState private var points: [GeometryBoardFields.Point]
  @FocusState private var focusedCorner: Int?

  init(context: ActivityCanvasContext, fields: GeometryBoardFields) {
    self.context = context
    self.fields = fields
    _points = ActivityState(wrappedValue: fields.points, "points")
  }

  private var hidesTotal: Bool {
    if case .numeric = context.check, !context.phase.isChecked { return true }
    return false
  }

  private var step: Double { GeometryBoardModel.gridStep(fields.points) }

  private var bounds: GeometryBoardModel.Bounds {
    GeometryBoardModel.bounds(fields.points, measure: fields.measure, step: step)
  }

  private var unit: String? { fields.measure == .angleSum ? "°" : nil }

  var body: some View {
    let reading = GeometryBoardModel.read(points, measure: fields.measure)
    let summary = describe(reading)

    ChartsCanvas {
      board(reading: reading, summary: summary)

      sumLine(reading)
        .accessibilityHidden(true)

      // Checked, it stays where it was, disabled; what always holds is in Explain.
      if points != fields.points {
        Button {
          points = fields.points
        } label: {
          Label {
            Text(
              "Back to the start", tableName: "ActivitiesCharts")
          } icon: {
            Image(systemName: "arrow.counterclockwise")
          }
        }
        .buttonStyle(.outline)
        .controlSize(.large)
        .disabled(context.phase.isChecked)
      }
    }
  }

  private func board(reading: GeometryBoardModel.Reading, summary: String) -> some View {
    GeometryReader { geometry in
      let transform = BoardTransform(bounds: bounds, size: geometry.size)

      ZStack {
        Canvas { canvas, _ in
          draw(in: &canvas, transform: transform, reading: reading)
        }
        .accessibilityElement()
        .accessibilityLabel(
          Text(
            "A shape with \(points.count) corners on a grid. \(points.filter(\.movable).count) corners move.",
            tableName: "ActivitiesCharts", comment: "A geometry board, for VoiceOver")
        )
        .accessibilityValue(Text(verbatim: summary))

        ForEach(points.indices, id: \.self) { index in
          if points[index].movable {
            corner(index, transform: transform, summary: summary)
          }
        }
      }
      .coordinateSpace(.named(ChartsPlot.space))
    }
    .chartsPlotText()
    .aspectRatio(
      CGFloat((bounds.maxX - bounds.minX) / max(bounds.maxY - bounds.minY, 1e-9)), contentMode: .fit
    )
    .frame(maxHeight: 340)
    .frame(maxWidth: .infinity)
  }

  private func cornerName(_ index: Int) -> String {
    points[index].label ?? String(UnicodeScalar(UInt8(65 + index)))
  }

  private func corner(_ index: Int, transform: BoardTransform, summary: String) -> some View {
    let point = points[index]
    let moves: [(name: Text, offset: (Double, Double))] = [
      (
        Text("Move left", tableName: "ActivitiesCharts", comment: "Moves a corner left"), (-step, 0)
      ),
      (
        Text("Move right", tableName: "ActivitiesCharts", comment: "Moves a corner right"),
        (step, 0)
      ),
      (Text("Move up", tableName: "ActivitiesCharts", comment: "Moves a corner up"), (0, step)),
      (
        Text("Move down", tableName: "ActivitiesCharts", comment: "Moves a corner down"), (0, -step)
      ),
    ].filter { move in
      switch point.track {
      case .horizontal: move.offset.1 == 0
      case .vertical: move.offset.0 == 0
      case nil: true
      }
    }

    return ChartsHandle(isEnabled: !context.phase.isChecked)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(
        Text(
          "Corner \(cornerName(index))", tableName: "ActivitiesCharts")
      )
      .accessibilityValue(
        Text(
          "At \(ActivityNumberFormat.format(point.x)), \(ActivityNumberFormat.format(point.y)). \(summary)",
          tableName: "ActivitiesCharts")
      )
      .accessibilityActions {
        ForEach(Array(moves.enumerated()), id: \.offset) { _, move in
          Button {
            moveBy(index, move.offset)
          } label: {
            move.name
          }
        }
      }
      .focusable(!context.phase.isChecked, interactions: .edit)
      .focused($focusedCorner, equals: index)
      // Touching or clicking a corner gives it the keyboard, as on the web.
      .simultaneousGesture(
        DragGesture(minimumDistance: 0).onChanged { _ in
          if focusedCorner != index { focusedCorner = index }
        }, isEnabled: !context.phase.isChecked
      )
      .onKeyPress(keys: [.leftArrow, .rightArrow, .upArrow, .downArrow]) { press in
        guard !context.phase.isChecked else { return .ignored }
        var offset: (Double, Double) =
          switch press.key {
          case .leftArrow: (-step, 0)
          case .rightArrow: (step, 0)
          case .upArrow: (0, step)
          default: (0, -step)
          }
        // On a track, any arrow slides the corner along it.
        if let track = point.track {
          let amount = offset.0 + offset.1
          offset = track == .horizontal ? (amount, 0) : (0, amount)
        }
        moveBy(index, offset)
        return .handled
      }
      .gesture(
        DragGesture(minimumDistance: 0, coordinateSpace: .named(ChartsPlot.space))
          .onChanged { drag in moveTo(index, transform.value(drag.location)) },
        isEnabled: !context.phase.isChecked
      )
      .position(transform.point(point.x, point.y))
  }

  private func moveTo(_ index: Int, _ target: (x: Double, y: Double)) {
    let next = GeometryBoardModel.move(
      points, index: index, to: target, bounds: bounds, measure: fields.measure,
      minArea: GeometryBoardModel.area(fields.points) * 0.05, step: step)

    if let next, next != points {
      points = next
    }
  }

  private func moveBy(_ index: Int, _ offset: (Double, Double)) {
    moveTo(index, (points[index].x + offset.0, points[index].y + offset.1))
  }

  static func color(_ tone: GeometryBoardModel.Tone) -> Color {
    switch tone {
    case .accent: .vizAccent
    case .highlight: .vizHighlight
    case .secondary: .vizSecondary
    case .neutral: .mutedForeground
    }
  }

  static func softColor(_ tone: GeometryBoardModel.Tone) -> Color {
    switch tone {
    case .accent: .vizAccentSoft
    case .highlight: .vizHighlightSoft
    case .secondary: .vizSecondarySoft
    case .neutral: .mutedForeground.opacity(0.18)
    }
  }

  /// The color a part of the sum has on the board, so the numbers match the marks.
  private func partColor(_ index: Int, reading: GeometryBoardModel.Reading) -> Color {
    switch fields.measure {
    case .angleSum:
      Self.color(GeometryBoardModel.cornerTone(index, count: reading.parts.count))
    case .pythagoras:
      Self.color(
        GeometryBoardModel.squareTone(
          reading.partIndexes.indices.contains(index) ? reading.partIndexes[index] : index,
          totalIndex: reading.totalIndex))
    default:
      .primary
    }
  }

  /// A fine step draws only some of its lines, so they stay a grid instead of a gray field.
  private static func gridLines(from: Double, to: Double, step: Double) -> [Double] {
    let count = Int(((to - from) / step).rounded())
    let every = Int((Double(count + 1) / 24).rounded(.up))
    return Swift.stride(from: 0, through: count, by: every).map { from + Double($0) * step }
  }

  private func draw(
    in canvas: inout GraphicsContext, transform: BoardTransform, reading: GeometryBoardModel.Reading
  ) {
    let grid = Path { path in
      for x in Self.gridLines(from: bounds.minX, to: bounds.maxX, step: step) {
        path.move(to: transform.point(x, bounds.minY))
        path.addLine(to: transform.point(x, bounds.maxY))
      }
      for y in Self.gridLines(from: bounds.minY, to: bounds.maxY, step: step) {
        path.move(to: transform.point(bounds.minX, y))
        path.addLine(to: transform.point(bounds.maxX, y))
      }
    }
    // The learner moves corners by its steps, so it reads on the card, where the grid role (made for
    // a white page) almost vanishes.
    canvas.stroke(grid, with: .style(Color.mutedForeground.opacity(0.2)), lineWidth: 1)

    if fields.measure == .pythagoras {
      for (index, square) in GeometryBoardModel.sideSquares(points).enumerated() {
        let path = Path { path in
          path.addLines(square.map { transform.point($0.x, $0.y) })
          path.closeSubpath()
        }
        let tone = GeometryBoardModel.squareTone(index, totalIndex: reading.totalIndex)
        let color = Self.color(tone)
        canvas.fill(path, with: .style(Self.softColor(tone).opacity(0.7)))
        canvas.stroke(path, with: .style(color), lineWidth: 1.5)

        let center = square.reduce((0.0, 0.0)) { ($0.0 + $1.x / 4, $0.1 + $1.y / 4) }
        let value =
          index == reading.totalIndex
          ? reading.total : reading.partIndexes.firstIndex(of: index).map { reading.parts[$0] }
        if let value {
          let text =
            index == reading.totalIndex && hidesTotal ? "?" : ActivityNumberFormat.format(value)
          canvas.drawChartsLabel(
            Text(verbatim: text).font(TypeStyle.meta.weight(.semibold).font(in: canvas.environment))
              .foregroundStyle(color),
            at: transform.point(center.0, center.1))
        }
      }
    }

    func outline(_ points: [GeometryBoardFields.Point]) -> Path {
      Path { path in
        path.addLines(points.map { transform.point($0.x, $0.y) })
        path.closeSubpath()
      }
    }

    if points != fields.points {
      canvas.stroke(
        outline(fields.points), with: .style(Color.mutedForeground.opacity(0.7)),
        style: StrokeStyle(lineWidth: 1.5, lineJoin: .round, dash: [4, 4]))
    }

    let shape = outline(points)
    canvas.fill(
      shape,
      with: .style(fields.measure == .area ? Color.vizAccentSoft : Color.primary.opacity(0.03)))
    canvas.stroke(shape, with: .style(.primary), lineWidth: 2)

    let angles = GeometryBoardModel.interiorAngles(points)
    let centroid = (
      points.map(\.x).reduce(0, +) / Double(points.count),
      points.map(\.y).reduce(0, +) / Double(points.count)
    )

    for (index, point) in points.enumerated() {
      let at = transform.point(point.x, point.y)

      if !point.movable {
        canvas.fill(
          Path(ellipseIn: CGRect(x: at.x - 8, y: at.y - 8, width: 16, height: 16)),
          with: .style(.primary))
      }

      // Corner names sit outside the shape, angles inside it.
      let outward = (point.x - centroid.0, point.y - centroid.1)
      let length = max(hypot(outward.0, outward.1), 1e-9)
      let unitOut = (outward.0 / length, outward.1 / length)
      let name = CGPoint(x: at.x + unitOut.0 * 26, y: at.y - unitOut.1 * 26)
      canvas.drawChartsLabel(
        Text(verbatim: cornerName(index)).font(
          TypeStyle.body.weight(.semibold).font(in: canvas.environment)
        ).foregroundStyle(.primary), at: name)

      if fields.measure == .angleSum, index < reading.parts.count {
        let previous = transform.point(
          points[(index - 1 + points.count) % points.count].x,
          points[(index - 1 + points.count) % points.count].y)
        let next = transform.point(
          points[(index + 1) % points.count].x, points[(index + 1) % points.count].y)
        let shortest = min(
          hypot(previous.x - at.x, previous.y - at.y), hypot(next.x - at.x, next.y - at.y))
        let wedge = GeometryBoardModel.cornerWedge(
          angle: angles[index], corner: at, next: next, previous: previous,
          radius: max(min(26, shortest * 0.35), 12))
        let tone = GeometryBoardModel.cornerTone(index, count: reading.parts.count)
        let color = Self.color(tone)
        let path = Path { path in
          path.move(to: at)
          for point in wedge.points {
            path.addLine(to: point)
          }
          path.closeSubpath()
        }
        canvas.fill(path, with: .style(Self.softColor(tone)))
        canvas.stroke(path, with: .style(color), lineWidth: 1.5)
        canvas.drawChartsLabel(
          Text(verbatim: ActivityNumberFormat.format(reading.parts[index], unit: "°"))
            .font(TypeStyle.small.weight(.semibold).monospacedDigit().font(in: canvas.environment))
            .foregroundStyle(color),
          at: wedge.label)
      }

      if fields.measure == .perimeter, index < reading.parts.count {
        let next = points[(index + 1) % points.count]
        let middle = transform.point((point.x + next.x) / 2, (point.y + next.y) / 2)
        canvas.drawChartsLabel(
          Text(verbatim: ActivityNumberFormat.format(reading.parts[index]))
            .font(TypeStyle.small.weight(.semibold).monospacedDigit().font(in: canvas.environment))
            .foregroundStyle(.vizSecondary),
          at: middle)
      }
    }
  }

  @ViewBuilder
  private func sumLine(_ reading: GeometryBoardModel.Reading) -> some View {
    let total = ActivityNumberFormat.format(reading.total, unit: unit)
    let isAnswer =
      context.phase.isChecked
      && {
        if case .numeric = context.check { return true }
        return false
      }()

    if fields.measure == .area {
      HStack(alignment: .firstTextBaseline) {
        Text("Area", tableName: "ActivitiesCharts")
          .foregroundStyle(.mutedForeground)
        ChartsAskedTotal(
          total: total, style: isAnswer ? .successText : .primary, hides: hidesTotal)
      }
    } else {
      VStack(alignment: .leading, spacing: 12) {
        // Hidden until the total shows, in room held from the start so a check moves nothing.
        if fields.measure == .angleSum && reading.parts.count <= 4 {
          AngleFan(
            angles: reading.parts,
            tones: reading.parts.indices.map {
              GeometryBoardModel.cornerTone($0, count: reading.parts.count)
            }
          )
          .opacity(hidesTotal ? 0 : 1)
          .accessibilityHidden(hidesTotal)
        }

        ChartsSum(
          parts: reading.parts.indices.map {
            ChartsSum.Part(
              text: ActivityNumberFormat.format(reading.parts[$0], unit: unit),
              style: partColor($0, reading: reading))
          },
          total: total,
          totalStyle: isAnswer
            ? .successText : fields.measure == .pythagoras ? .vizHighlight : .primary,
          hidesTotal: hidesTotal)
      }
    }
  }

  private func describe(_ reading: GeometryBoardModel.Reading) -> String {
    let parts = reading.parts.map { ActivityNumberFormat.format($0, unit: unit) }.joined(
      separator: ", ")
    let total = ActivityNumberFormat.format(reading.total, unit: unit)

    switch fields.measure {
    case .angleSum:
      return hidesTotal
        ? String(
          localized: "Angles: \(parts).", table: "ActivitiesCharts")
        : String(
          localized: "Angles: \(parts), adding up to \(total).", table: "ActivitiesCharts")
    case .perimeter:
      return hidesTotal
        ? String(localized: "Sides: \(parts).", table: "ActivitiesCharts")
        : String(
          localized: "Sides: \(parts), adding up to a perimeter of \(total).",
          table: "ActivitiesCharts")
    case .area:
      return hidesTotal
        ? ""
        : String(localized: "Area: \(total).", table: "ActivitiesCharts")
    case .pythagoras:
      return hidesTotal
        ? String(
          localized: "Squares on the two shorter sides: \(parts).", table: "ActivitiesCharts")
        : String(
          localized:
            "Squares on the two shorter sides: \(parts). Square on the longest side: \(total).",
          table: "ActivitiesCharts")
    }
  }
}

/// Board units to points: the bounds fit the view with padding, y pointing up.
private struct BoardTransform {
  let bounds: GeometryBoardModel.Bounds
  let size: CGSize
  private let padding: CGFloat = 20

  private var scale: CGFloat {
    min(
      (size.width - padding * 2) / CGFloat(bounds.maxX - bounds.minX),
      (size.height - padding * 2) / CGFloat(bounds.maxY - bounds.minY))
  }

  private var origin: CGPoint {
    CGPoint(
      x: (size.width - CGFloat(bounds.maxX - bounds.minX) * scale) / 2,
      y: (size.height - CGFloat(bounds.maxY - bounds.minY) * scale) / 2)
  }

  func point(_ x: Double, _ y: Double) -> CGPoint {
    CGPoint(
      x: origin.x + CGFloat(x - bounds.minX) * scale,
      y: origin.y + CGFloat(bounds.maxY - y) * scale)
  }

  func value(_ point: CGPoint) -> (x: Double, y: Double) {
    (
      bounds.minX + Double((point.x - origin.x) / scale),
      bounds.maxY - Double((point.y - origin.y) / scale)
    )
  }
}

/// It shows why the angles' sum never changes.
private struct AngleFan: View {
  let angles: [Double]
  let tones: [GeometryBoardModel.Tone]

  private var isTriangle: Bool { angles.count == 3 }

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(
        "Tear off the corners and put them side by side", tableName: "ActivitiesCharts"
      )
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)

      HStack(alignment: .bottom, spacing: 12) {
        Canvas { canvas, size in
          let radius = 44.0
          let center = CGPoint(x: size.width / 2, y: radius + 6)
          var start = Double.pi

          for (index, angle) in angles.enumerated() {
            let sweep = angle * .pi / 180
            let path = Path { path in
              path.move(to: center)
              for step in 0...24 {
                let direction = start + sweep * Double(step) / 24
                path.addLine(
                  to: CGPoint(
                    x: center.x + radius * cos(direction), y: center.y + radius * sin(direction)))
              }
              path.closeSubpath()
            }
            let tone = tones.indices.contains(index) ? tones[index] : .neutral
            canvas.fill(path, with: .style(GeometryBoardCanvas.softColor(tone)))
            canvas.stroke(path, with: .style(GeometryBoardCanvas.color(tone)), lineWidth: 1.5)
            start += sweep
          }

          if isTriangle {
            let line = Path { path in
              path.move(to: CGPoint(x: 6, y: center.y))
              path.addLine(to: CGPoint(x: size.width - 6, y: center.y))
            }
            canvas.stroke(
              line, with: .style(.primary), style: StrokeStyle(lineWidth: 2, lineCap: .round))
          }
        }
        .frame(width: 180, height: isTriangle ? 56 : 100)

        Group {
          if isTriangle {
            Text(
              "a straight line", tableName: "ActivitiesCharts")
          } else {
            Text(
              "a full turn", tableName: "ActivitiesCharts")
          }
        }
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }
    }
    .accessibilityHidden(true)
  }
}
