import SwiftUI

struct AreaModelFields: Decodable, Hashable, Sendable {
  struct Side: Decodable, Hashable, Sendable {
    let label: String?
    let parts: [Double]
    let total: Double
  }

  enum Model: String, Decodable, Hashable, Sendable {
    case area, bar
  }

  let model: Model
  let width: Side?
  let height: Side?
  let bar: Side?
  let unit: String?

  var isArea: Bool { model == .area }

  var sides: [Side] {
    isArea ? [width, height].compactMap { $0 } : [bar].compactMap { $0 }
  }
}

/// Mirrors main's `area-model-cuts.ts`.
struct AreaModelSide: Codable, Hashable, Sendable {
  var cuts: [Double]
  let step: Double
  let total: Double

  init(_ side: AreaModelFields.Side) {
    cuts = side.parts.dropLast().reduce(into: []) { cuts, part in
      cuts.append((cuts.last ?? 0) + part)
    }
    step =
      [1, 0.5, 0.25, 0.1, 0.05, 0.01].first { step in
        side.parts.allSatisfy { ChartsMath.isMultiple($0, of: step) }
      } ?? 0.01
    total = side.total
  }

  var parts: [Double] {
    let edges = [0] + cuts + [total]
    return zip(edges.dropFirst(), edges).map { ChartsMath.clean($0 - $1) }
  }

  /// Moves one split line, at least a step away from its neighbors and the edges, so a part can
  /// shrink to one step but never vanish or swap places with the next.
  func moving(_ index: Int, to value: Double) -> AreaModelSide {
    let low = (index > 0 ? cuts[index - 1] : 0) + step
    let high = (index + 1 < cuts.count ? cuts[index + 1] : total) - step

    guard low <= high else {
      return self
    }

    var next = self
    next.cuts[index] = ChartsMath.snap(value, min: low, max: high, step: step)
    return next
  }
}

/// The canvas never answers a check about the total: the learner adds the parts.
struct AreaModelCanvas: View {
  let context: ActivityCanvasContext
  let fields: AreaModelFields

  @ActivityState private var sides: [AreaModelSide]
  @State private var width: CGFloat = 320

  init(context: ActivityCanvasContext, fields: AreaModelFields) {
    self.context = context
    self.fields = fields
    _sides = ActivityState(
      wrappedValue: fields.sides.map(AreaModelSide.init), "sides",
      accepts: { $0.count == fields.sides.count })
  }

  private var isChecked: Bool {
    if case .checked = context.phase { return true }
    return false
  }

  private var pieces: [Double] {
    guard let first = sides.first else {
      return []
    }

    guard sides.count > 1 else {
      return first.parts
    }

    return sides[1].parts.flatMap { height in first.parts.map { $0 * height } }
  }

  private var unit: String? {
    fields.isArea ? fields.unit.map { "\($0)²" } : fields.unit
  }

  /// A question about the total waits for the check, whether it's typed or chosen.
  private var hidesTotal: Bool {
    guard context.phase == .answering else { return false }
    if case .interaction = context.check { return false }
    return true
  }

  var body: some View {
    let total = pieces.reduce(0, +)

    ChartsCanvas {
      if fields.isArea {
        AreaGrid(sides: $sides, isEnabled: !isChecked)
          .chartsPlotText()
          .frame(height: gridHeight)
          .frame(maxWidth: .infinity)
          .onGeometryChange(for: CGFloat.self) {
            $0.size.width
          } action: {
            width = $0
          }
      } else {
        AreaBar(sides: $sides, isEnabled: !isChecked)
          .chartsPlotText()
      }

      ChartsSum(
        parts: pieces.map { ChartsSum.Part(text: ActivityNumberFormat.format($0)) },
        total: ActivityNumberFormat.format(total, unit: unit), hidesTotal: hidesTotal,
        type: .stepHeading.weight(.regular).monospacedDigit()
      )
      .accessibilityHidden(true)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text(verbatim: summary(total: total)))
  }

  private var gridHeight: CGFloat {
    guard sides.count > 1, sides[0].total > 0 else {
      return 180
    }

    let drawn =
      (width - gridInset.leading - gridInset.trailing) * sides[1].total / sides[0].total
    return min(max(drawn, 140), 260) + gridInset.top + gridInset.bottom
  }

  private func summary(total: Double) -> String {
    let parts = String(
      localized:
        "Split into \(pieces.count) parts: \(pieces.map { ActivityNumberFormat.format($0) }.joined(separator: ", ")).",
      table: "ActivitiesCharts", locale: .appLanguage,
      comment: "An area or bar model's parts, for VoiceOver")

    guard !hidesTotal else {
      return parts
    }

    let together = String(
      localized: "Together they make \(ActivityNumberFormat.format(total, unit: unit)).",
      table: "ActivitiesCharts")

    return [parts, together].joinedSentences()
  }
}

private let gridInset = EdgeInsets(top: 33, leading: 44, bottom: 4, trailing: 44)

private struct AreaGrid: View {
  @Binding var sides: [AreaModelSide]
  let isEnabled: Bool

  private static let tones: [Color] = [
    .vizAccentSoft, Color.vizAccent.opacity(0.25), Color.vizAccent.opacity(0.4),
  ]

  var body: some View {
    GeometryReader { geometry in
      let inset = gridInset
      let frame = CGRect(
        x: inset.leading, y: inset.top, width: geometry.size.width - inset.leading - inset.trailing,
        height: geometry.size.height - inset.top - inset.bottom)
      let width = sides[0]
      let height = sides[1]
      let xs = edges(width).map { frame.minX + frame.width * $0 / width.total }
      let ys = edges(height).map { frame.minY + frame.height * $0 / height.total }

      ZStack(alignment: .topLeading) {
        ForEach(Array(height.parts.enumerated()), id: \.offset) { row, rowPart in
          ForEach(Array(width.parts.enumerated()), id: \.offset) { column, columnPart in
            let cell = CGRect(
              x: xs[column], y: ys[row], width: xs[column + 1] - xs[column],
              height: ys[row + 1] - ys[row]
            ).insetBy(dx: areaGap / 2, dy: areaGap / 2)

            RoundedRectangle(cornerRadius: 6, style: .continuous)
              .fill(Self.tones[(row + column) % Self.tones.count])
              .overlay {
                let area = ActivityNumberFormat.format(columnPart * rowPart)
                if cell.height >= 20, cell.width >= CGFloat(area.count) * 9 + 8 {
                  AreaNumber(text: area).padding(4)
                }
              }
              .frame(width: max(cell.width, 1), height: max(cell.height, 1))
              .position(x: cell.midX, y: cell.midY)
          }
        }

        ForEach(Array(width.parts.enumerated()), id: \.offset) { index, part in
          AreaNumber(text: ActivityNumberFormat.format(part))
            .position(x: (xs[index] + xs[index + 1]) / 2, y: frame.minY - 10 - pillLong / 2 + 4)
        }

        ForEach(Array(height.parts.enumerated()), id: \.offset) { index, part in
          AreaNumber(text: ActivityNumberFormat.format(part))
            .fixedSize()
            .frame(width: frame.minX - pillLong / 2, alignment: .leading)
            .position(x: (frame.minX - pillLong / 2) / 2, y: (ys[index] + ys[index + 1]) / 2)
        }

        ForEach(width.cuts.indices, id: \.self) { index in
          SplitHandle(
            label: Text(
              "Split across the width", tableName: "ActivitiesCharts"),
            value: width.parts.map { ActivityNumberFormat.format($0) }.joined(separator: " + "),
            orientation: .vertical, isEnabled: isEnabled
          ) { steps in
            sides[0] = width.moving(index, to: width.cuts[index] + Double(steps) * width.step)
          } drag: { location in
            sides[0] = width.moving(
              index, to: (location.x - frame.minX) / frame.width * width.total)
          }
          .position(x: xs[index + 1], y: frame.minY)
        }

        ForEach(height.cuts.indices, id: \.self) { index in
          SplitHandle(
            label: Text(
              "Split across the height", tableName: "ActivitiesCharts"),
            value: height.parts.map { ActivityNumberFormat.format($0) }.joined(separator: " + "),
            orientation: .horizontal, isEnabled: isEnabled
          ) { steps in
            sides[1] = height.moving(index, to: height.cuts[index] + Double(steps) * height.step)
          } drag: { location in
            sides[1] = height.moving(
              index, to: (location.y - frame.minY) / frame.height * height.total)
          }
          .position(x: frame.minX, y: ys[index + 1])
        }
      }
      .coordinateSpace(.named(ChartsPlot.space))
    }
  }
}

private struct AreaBar: View {
  @Binding var sides: [AreaModelSide]
  let isEnabled: Bool

  private static let tones: [Color] = [.vizAccentSoft, .vizHighlightSoft, .vizSecondarySoft]
  private static let thickness: CGFloat = 48

  var body: some View {
    GeometryReader { geometry in
      let bar = sides[0]
      let frame = CGRect(
        x: 8, y: 32, width: geometry.size.width - 16, height: Self.thickness)
      let xs = edges(bar).map { frame.minX + frame.width * $0 / bar.total }
      let bracket = frame.minY - 12

      ZStack(alignment: .topLeading) {
        Path { path in
          path.move(to: CGPoint(x: frame.minX, y: bracket + 6))
          path.addLine(to: CGPoint(x: frame.minX, y: bracket))
          path.addLine(to: CGPoint(x: frame.maxX, y: bracket))
          path.addLine(to: CGPoint(x: frame.maxX, y: bracket + 6))
        }
        .stroke(Color.mutedForeground, lineWidth: 1.5)

        AreaNumber(text: ActivityNumberFormat.format(bar.total))
          .position(x: frame.midX, y: bracket - 14)

        ForEach(Array(bar.parts.enumerated()), id: \.offset) { index, part in
          let width = xs[index + 1] - xs[index]

          RoundedRectangle(cornerRadius: 8, style: .continuous)
            .fill(Self.tones[index % Self.tones.count])
            .overlay {
              if width >= 28 {
                AreaNumber(text: ActivityNumberFormat.format(part))
              }
            }
            .frame(width: max(width - areaGap, 1), height: frame.height)
            .position(x: (xs[index] + xs[index + 1]) / 2, y: frame.midY)
        }

        ForEach(bar.cuts.indices, id: \.self) { index in
          SplitHandle(
            label: Text(
              "Split across the width", tableName: "ActivitiesCharts"),
            value: bar.parts.map { ActivityNumberFormat.format($0) }.joined(separator: " + "),
            orientation: .vertical, isEnabled: isEnabled
          ) { steps in
            sides[0] = bar.moving(index, to: bar.cuts[index] + Double(steps) * bar.step)
          } drag: { location in
            sides[0] = bar.moving(index, to: (location.x - frame.minX) / frame.width * bar.total)
          }
          .position(x: xs[index + 1], y: frame.midY)
        }
      }
      .coordinateSpace(.named(ChartsPlot.space))
    }
    .frame(height: 88)
  }
}

private let areaGap: CGFloat = 2
private let pillLong: CGFloat = 32

private struct AreaNumber: View {
  let text: String

  var body: some View {
    Text(verbatim: text)
      .typeStyle(.body.weight(.semibold).monospacedDigit())
      .foregroundStyle(Color(.foreground))
      .minimumScaleFactor(0.5)
      .lineLimit(1)
  }
}

private func edges(_ side: AreaModelSide) -> [Double] {
  [0] + side.cuts + [side.total]
}

private struct SplitHandle: View {
  let label: Text
  let value: String
  let orientation: Axis
  let isEnabled: Bool
  let move: (Int) -> Void
  let drag: (CGPoint) -> Void

  var body: some View {
    let isUpright = orientation == .vertical
    let shape = RoundedRectangle(cornerRadius: 4, style: .continuous)

    shape
      .fill(Color(.background))
      .overlay { shape.strokeBorder(Color.mutedForeground, lineWidth: 1) }
      .overlay {
        Canvas { context, size in
          let (cx, cy) = (size.width / 2, size.height / 2)
          var grip = Path()
          for shift in [-2.0, 2.0] {
            if isUpright {
              grip.move(to: CGPoint(x: cx + shift, y: cy - 4))
              grip.addLine(to: CGPoint(x: cx + shift, y: cy + 4))
            } else {
              grip.move(to: CGPoint(x: cx - 4, y: cy + shift))
              grip.addLine(to: CGPoint(x: cx + 4, y: cy + shift))
            }
          }
          context.stroke(
            grip, with: .color(.mutedForeground),
            style: StrokeStyle(lineWidth: 1.5, lineCap: .round))
        }
      }
      .frame(width: isUpright ? 16 : pillLong, height: isUpright ? pillLong : 16)
      .opacity(isEnabled ? 1 : 0)
      .frame(width: 44, height: 44)
      .contentShape(.rect)
      .chartsAdjustable(label: label, value: value, isEnabled: isEnabled, drag: drag, move: move)
  }
}
