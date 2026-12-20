import Charts
import SwiftUI

extension ChartsAxis {
  @MainActor static func title(_ text: String, alignment: Alignment) -> some View {
    Text(verbatim: text).typeStyle(.small).foregroundStyle(.mutedForeground)
      .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: alignment)
  }

  /// A tick label uses its measured width to stay inside its scale, as main's `edgeAnchor` does.
  static func anchor(at position: CGFloat, plotWidth: CGFloat, labelWidth: CGFloat) -> UnitPoint {
    if position - labelWidth / 2 < 0 { return .topLeading }
    return position + labelWidth / 2 > plotWidth ? .topTrailing : .top
  }
}

extension ChartsAxis {
  /// The axis along a chart's bottom, as main's `ActivityPlotAxisX`: a short tick under the plot
  /// and a label on each value, with no grid line up the plot. The measured edge rule keeps end
  /// labels inside the plot.
  @MainActor static func bottom(
    ticks: [Double], labelSpacing: CGFloat? = nil, label: @escaping (Double) -> String
  ) -> some AxisContent {
    AxisMarks(preset: .aligned, position: .bottom, values: ticks) { value in
      AxisTick(centered: true, length: 4, stroke: StrokeStyle(lineWidth: 1))
        .foregroundStyle(Color(.foreground).opacity(0.4))

      if let tick = value.as(Double.self) {
        let text = label(tick)

        bottomLabel(value: tick, spacing: labelSpacing) {
          Text(verbatim: text).typeStyle(.meta.monospacedDigit())
        }
      }
    }
  }

  @MainActor static func bottomLabel<Content: View>(
    value: Double, spacing: CGFloat? = nil,
    @ViewBuilder content: () -> Content
  ) -> some AxisMark {
    AxisValueLabel(
      centered: false, collisionResolution: .disabled, horizontalSpacing: 0,
      verticalSpacing: spacing
    ) {
      ChartsAxisEdgeLabel(value: value, content: content)
    }
  }

  /// The value axis along a chart's start, as main draws it: a grid line on each tick and its label
  /// ending just before the plot, so the numbers line up on their last digit.
  /// With `room`, the labels and their gap take that width whatever they say, so a label that
  /// follows a drag never moves the plot's start edge.
  @MainActor static func values(
    ticks: [Double], room: CGFloat? = nil, label: @escaping (Double) -> String
  )
    -> some AxisContent
  {
    AxisMarks(position: .leading, values: ticks) { value in
      AxisGridLine().foregroundStyle(.vizGrid)

      if let tick = value.as(Double.self) {
        AxisValueLabel(anchor: .trailing, horizontalSpacing: valueGap) {
          Text(verbatim: label(tick)).typeStyle(.meta.monospacedDigit())
            .fixedSize()
            .frame(width: room.map { $0 - valueGap }, alignment: .trailing)
        }
      }
    }
  }

  static let valueGap: CGFloat = 8

  @MainActor static func valueRoom(
    _ labels: [String], textSize: DynamicTypeSize, legibility: LegibilityWeight?
  ) -> CGFloat {
    let font = TypeStyle.meta.monospacedDigit().uiFont(
      min(textSize, ChartsPlot.maxTextSize), legibility: legibility)
    let widest = labels.map { ($0 as NSString).size(withAttributes: [.font: font]).width }.max()
    return max(44, (widest ?? 0) + 10)
  }
}

extension View {
  func chartsXAxis<Axis: AxisContent>(@AxisContentBuilder content: @escaping () -> Axis)
    -> some View
  {
    modifier(ChartsBottomAxis(axis: { _ in content() }))
  }
}

extension View {
  func chartsXAxis(
    domain: ClosedRange<Double>, choices: [[Double]]? = nil, label: @escaping (Double) -> String
  ) -> some View {
    modifier(FittedChartsXAxis(domain: domain, choices: choices, label: label))
  }
  func chartsAxisTitles(x: String, y: String, values: [String]) -> some View {
    modifier(ChartsAxisTitles(x: x, y: y, values: values))
  }

  func chartsAxisTitles(x: String, y: String, room: CGFloat) -> some View {
    modifier(ChartsAxisTitles(x: x, y: y, values: [], room: room))
  }
}

private struct ChartsAxisTitles: ViewModifier {
  let x: String
  let y: String
  let values: [String]
  var room: CGFloat?
  @Environment(\.dynamicTypeSize) private var textSize
  @Environment(\.legibilityWeight) private var legibility
  func body(content: Content) -> some View {
    let font = TypeStyle.meta.monospacedDigit().uiFont(
      min(textSize, ChartsPlot.maxTextSize), legibility: legibility)
    let left =
      room
      ?? (values.map { ($0 as NSString).size(withAttributes: [.font: font]).width }.max() ?? 0) + 8
    VStack(alignment: .leading, spacing: 4) {
      ChartsAxis.title(y, alignment: .leading).padding(.leading, left)
      content
      ChartsAxis.title(x, alignment: .trailing).padding(.leading, left)
    }
  }
}

private struct FittedChartsXAxis: ViewModifier {
  let domain: ClosedRange<Double>
  let choices: [[Double]]?
  let label: (Double) -> String
  @Environment(\.dynamicTypeSize) private var textSize
  @Environment(\.legibilityWeight) private var legibility
  func body(content: Content) -> some View {
    let font = TypeStyle.meta.monospacedDigit().uiFont(textSize, legibility: legibility)
    content.modifier(
      ChartsBottomAxis(axis: { plot in
        let ticks = ChartsAxis.fittingTicks(
          domain,
          frame: { value in
            let width = (label(value) as NSString).size(withAttributes: [.font: font]).width
            let at = plot.position(value)
            let anchor = ChartsAxis.anchor(at: at, plotWidth: plot.width, labelWidth: width)
            let left = at - width * anchor.x
            return (left: Double(left), right: Double(left + width))
          },
          values: choices.map { options in { count in options[min(4 - count, options.count - 1)] } }
        )
        return ChartsAxis.bottom(ticks: ticks, label: label)
      }))
  }
}

private struct ChartsAxisPlot: Equatable, Sendable {
  var width: CGFloat = 0
  var lower: Double = 0
  var upper: Double = 1
  var start: CGFloat = 0
  var end: CGFloat = 0

  func position(_ value: Double) -> CGFloat {
    start + CGFloat((value - lower) / (upper - lower)) * (end - start)
  }
}

extension EnvironmentValues {
  @Entry fileprivate var chartsAxisPlot = ChartsAxisPlot()
}

private struct ChartsBottomAxis<Axis: AxisContent>: ViewModifier {
  let axis: (ChartsAxisPlot) -> Axis
  @State private var plot = ChartsAxisPlot()

  func body(content: Content) -> some View {
    content
      .chartXAxis { axis(plot) }
      .chartBackground { proxy in
        let domain = proxy.xDomain(dataType: Double.self)
        let lower = domain.first
        let upper = domain.last
        let start = lower.flatMap { proxy.position(forX: $0) }
        let end = upper.flatMap { proxy.position(forX: $0) }
        let frame = proxy.plotFrame
        Color.clear.onGeometryChange(for: ChartsAxisPlot.self) { geometry in
          guard let lower, let upper, upper != lower, let start, let end, let frame
          else { return ChartsAxisPlot() }
          return ChartsAxisPlot(
            width: geometry[frame].width, lower: lower, upper: upper, start: start, end: end)
        } action: {
          plot = $0
        }
      }
      .environment(\.chartsAxisPlot, plot)
  }
}

private struct ChartsAxisEdgeLabel<Content: View>: View {
  let value: Double
  @ViewBuilder let content: Content
  @Environment(\.chartsAxisPlot) private var plot
  var body: some View {
    let plot = self.plot
    let value = self.value
    content.visualEffect { content, geometry in
      let anchor = ChartsAxis.anchor(
        at: plot.position(value), plotWidth: plot.width, labelWidth: geometry.size.width)
      // Aligned axis marks center the container even when an explicit anchor is supplied.
      return content.offset(x: geometry.size.width * (0.5 - anchor.x))
    }
  }
}
