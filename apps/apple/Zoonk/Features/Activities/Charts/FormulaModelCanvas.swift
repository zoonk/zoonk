import Charts
import SwiftUI

/// Values come from the same formulas core grades with, so the readouts and a numeric check agree.
struct FormulaModelCanvas: View {
  let context: ActivityCanvasContext
  let fields: FormulaModelFields

  @State private var axisStart: CGFloat = 0
  private let thumbRadius: CGFloat = 14
  @ActivityState private var sliders: [String: Double]
  @ActivityState private var events: [String: Double]

  init(context: ActivityCanvasContext, fields: FormulaModelFields) {
    self.context = context
    self.fields = fields
    let start = fields.opening(check: context.check, phase: context.phase)
    _sliders = ActivityState(wrappedValue: start.sliders, "sliders")
    _events = ActivityState(wrappedValue: start.events, "events")
  }

  private var isChecked: Bool {
    if case .checked = context.phase { return true }
    return false
  }

  /// The output the chart draws: the one the check reads, the plotted one, or the first.
  private var charted: FormulaModelFields.Output? {
    let asked: String? =
      switch context.check {
      case .choice(_, _, _, let output), .numeric(_, _, _, _, _, _, let output): output
      default: nil
      }

    let id = asked ?? fields.plot?.y
    return fields.outputs.first { $0.id == id } ?? fields.outputs.first
  }

  /// On a situation's decision made through the model, the slider its options set.
  private var decided: String? {
    context.check.flatMap { fields.decidedSlider(check: $0, situated: context.situation != nil) }
  }

  /// On a decision made through the model, the drawing shows the picked option's value.
  private var shownSliders: [String: Double] {
    guard let decided, case .choice(_, let options, _, _) = context.check,
      let picked = options.first(where: { $0.id == context.answer?.optionId })?.value
    else {
      return sliders
    }

    return sliders.merging([decided: picked]) { $1 }
  }

  var body: some View {
    if let axis = fields.axis, let charted {
      let view = FormulaModelView(
        fields: fields, axis: axis, charted: charted, sliders: shownSliders, events: events)
      board(view)
    }
  }

  private func board(_ view: FormulaModelView) -> some View {
    let readouts = view.readouts()
    // A decision made through the model shows only its drawing or chart: its options are the
    // control.
    let isDecided = decided != nil

    return ChartsCanvas {
      if let title = fields.title {
        ChartsCaption(title)
      }

      if !isDecided, let modelEvents = fields.events, !modelEvents.isEmpty {
        FlowLayout {
          ForEach(modelEvents, id: \.name) { event in
            Toggle(
              isOn: Binding(
                get: { events[event.name] == 1 },
                set: { update(sliders, events.merging([event.name: $0 ? 1 : 0]) { $1 }) })
            ) {
              Label(event.label, systemImage: events[event.name] == 1 ? "checkmark" : "plus")
            }
            .toggleStyle(.button)
            .buttonStyle(.outline)
            .disabled(isChecked)
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(
          Text(
            "What-if events", tableName: "ActivitiesCharts")
        )
      }

      // A drawing of the one slider's own value says nothing a readout would add.
      if !isDecided,
        fields.shapes == nil || fields.outputs.count > 1 || view.charted.formula != view.axis.name
      {
        readoutGrid(readouts)
      }

      if let shapes = fields.shapes {
        FormulaModelDrawing(shapes: shapes, values: shownSliders.merging(events) { $1 })
      } else {
        chartArea(view)
      }

      if !isDecided {
        ForEach(fields.variables, id: \.name) { variable in
          slider(variable, view: view)
        }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text(verbatim: description(view, readouts: isDecided ? [] : readouts)))
  }

  @ViewBuilder
  private func chartArea(_ view: FormulaModelView) -> some View {
    if let compared = view.compared {
      Text(
        "\(view.charted.label) at \(ActivityNumberFormat.format(compared.x, unit: view.axis.unit)): \(ActivityNumberFormat.format(compared.y, unit: view.charted.unit))",
        tableName: "ActivitiesCharts"
      )
      .typeStyle(.meta.monospacedDigit())
      .foregroundStyle(.vizHighlight)
      // At the compared input it would repeat the readout, so it keeps its room and says nothing.
      .opacity(compared.x == view.x ? 0 : 1)
      .accessibilityHidden(true)
    }

    chart(view)

    if let baseline = view.baseline {
      legend(baseline.kind, activeLabels: view.activeLabels)
    }
  }

  private func readoutGrid(_ readouts: [FormulaModelView.Readout]) -> some View {
    LazyVGrid(
      columns: [GridItem(.adaptive(minimum: 140), alignment: .topLeading)], alignment: .leading,
      spacing: 12
    ) {
      ForEach(readouts) { item in
        VStack(alignment: .leading, spacing: 2) {
          HStack(spacing: 6) {
            if item.isPrimary && readouts.count > 1 {
              Capsule().fill(.vizAccent).frame(width: 16, height: 3)
            }
            Text(verbatim: item.label).typeStyle(.note).foregroundStyle(.mutedForeground)
          }
          ChartsReadout(text: item.value, style: item.isPrimary ? .vizAccent : .primary)
          if let note = item.note {
            Text(verbatim: note).typeStyle(.meta.monospacedDigit()).foregroundStyle(
              .mutedForeground)
          }
        }
      }
    }
    .accessibilityHidden(true)
  }

  private func chart(_ view: FormulaModelView) -> some View {
    let current = view.curve(view.now)
    let expected = expectedPoint(view)
    let domain = view.yDomain
    let change = view.change(in: domain, showsAnswer: expected != nil)
    let now = view.chartedNow

    return Chart {
      if let baseline = view.baseline {
        ForEach(view.curve(baseline.values), id: \.x) { point in
          LineMark(
            x: .value(verbatim: "x", point.x), y: .value(verbatim: "y", point.y),
            series: .value(verbatim: "curve", "before")
          )
          .foregroundStyle(.mutedForeground)
          .lineStyle(StrokeStyle(lineWidth: 1.5, dash: [5, 4]))
        }
      }

      ForEach(current, id: \.x) { point in
        LineMark(
          x: .value(verbatim: "x", point.x), y: .value(verbatim: "y", point.y),
          series: .value(verbatim: "curve", "now")
        )
        .foregroundStyle(.vizAccent)
        .lineStyle(StrokeStyle(lineWidth: 2.5))
      }

      if let compared = view.compared {
        PointMark(x: .value(verbatim: "x", compared.x), y: .value(verbatim: "y", compared.y))
          .foregroundStyle(.vizHighlight)
          .symbolSize(60)
      }

      if now != nil {
        RuleMark(x: .value(verbatim: "x", view.x))
          .foregroundStyle(.mutedForeground.opacity(0.5))
      }

      if let change {
        RuleMark(
          x: .value(verbatim: "x", view.x), yStart: .value(verbatim: "y", change.before),
          yEnd: .value(verbatim: "y", change.now)
        )
        .foregroundStyle(.vizHighlight)
        .lineStyle(StrokeStyle(lineWidth: 1.5, dash: [3, 3]))
        .annotation(
          position: view.x >= (view.axis.min + view.axis.max) / 2 ? .leading : .trailing,
          spacing: 8
        ) {
          if let label = change.label {
            Text(verbatim: label)
              .typeStyle(.meta.weight(.semibold).monospacedDigit())
              .foregroundStyle(.vizHighlight)
          }
        }
      }

      if let before = view.chartedBefore {
        PointMark(x: .value(verbatim: "x", view.x), y: .value(verbatim: "y", before))
          .symbol {
            Circle()
              .strokeBorder(.mutedForeground, lineWidth: 2)
              .background(.background, in: .circle)
              .frame(width: 9, height: 9)
          }
      }

      if let now {
        PointMark(x: .value(verbatim: "x", view.x), y: .value(verbatim: "y", now))
          .foregroundStyle(.vizAccent)
          .symbolSize(90)
      }

      if let expected {
        PointMark(x: .value(verbatim: "x", expected.x), y: .value(verbatim: "y", expected.y))
          .symbol(Circle().strokeBorder(lineWidth: 2.5))
          .symbolSize(260)
          .foregroundStyle(.success)
          .annotation(position: .top, spacing: 4) {
            Text(verbatim: expected.label)
              .typeStyle(.meta.weight(.semibold).monospacedDigit())
              .foregroundStyle(.successText)
              .chartsLabelHalo()
          }
      }
    }
    .chartXScale(
      domain: view.axis.min...view.axis.max,
      range: .plotDimension(startPadding: 0, endPadding: thumbRadius)
    )
    .chartBackground { proxy in
      let frame = proxy.plotFrame
      Color.clear.onGeometryChange(for: CGFloat.self) { geometry in
        frame.map { geometry[$0].minX } ?? 0
      } action: {
        axisStart = $0
      }
    }
    .chartYScale(domain: domain)
    .chartsXAxis {
      ChartsAxis.bottom(ticks: [view.axis.min, view.axis.max]) {
        ActivityNumberFormat.format($0, unit: view.axis.unit)
      }
    }
    .chartYAxis {
      let ticks = ChartsAxis.ticks(domain, count: 3)
      let format = { (value: Double, isShort: Bool) in
        ActivityNumberFormat.format(value, unit: view.charted.unit, compact: isShort)
      }
      let isShort = ChartsAxis.isShort(ticks, format: format)

      ChartsAxis.values(ticks: ticks) { format($0, isShort) }
    }
    .frame(minHeight: 200)
    .chartsMarksHidden()
    .chartsPlotText()
  }

  /// Its label is written as the feedback writes it, with the digits the learner's answer needs.
  private func expectedPoint(_ view: FormulaModelView) -> (x: Double, y: Double, label: String)? {
    guard isChecked,
      case .numeric(_, let answer, let tolerance, let unit, _, let inputs, _) = context.check
    else {
      return nil
    }

    let x = fields.start(at: inputs ?? []).sliders[view.axis.name] ?? view.axis.initial
    let rounded = context.roundedAnswer
    let exactDigits = exactFractionDigitsFor(
      expected: answer, tolerance: tolerance, value: context.answer?.number)
    let digits = rounded?.places ?? exactDigits
    return (
      x, answer,
      ActivityNumberFormat.format(rounded?.value ?? answer, unit: unit, digits: digits)
    )
  }

  private func legend(_ kind: FormulaModelView.BaselineKind, activeLabels: [String]) -> some View {
    FlowLayout(spacing: 16, rowSpacing: 4) {
      HStack(spacing: 6) {
        Capsule().fill(.vizAccent).frame(width: 16, height: 3)
        kind == .whatIf
          ? Text(verbatim: activeLabels.formatted(.list(type: .and)))
          : Text("Now", tableName: "ActivitiesCharts")
      }
      HStack(spacing: 6) {
        Path { $0.addLines([CGPoint(x: 0, y: 1), CGPoint(x: 16, y: 1)]) }
          .stroke(.mutedForeground, style: StrokeStyle(lineWidth: 2, dash: [4, 2]))
          .frame(width: 16, height: 2)
        kind == .whatIf
          ? Text(
            "Before", tableName: "ActivitiesCharts")
          : Text(
            "At the start", tableName: "ActivitiesCharts")
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
    .accessibilityHidden(true)
  }

  private func slider(_ variable: FormulaModelFields.Variable, view: FormulaModelView) -> some View
  {
    let value = sliders[variable.name] ?? variable.initial
    let baseline = view.readoutBaseline?.values[variable.name] ?? value
    let start = ActivityNumberFormat.format(baseline, unit: variable.unit)
    let current = ActivityNumberFormat.format(value, unit: variable.unit)
    let reading = start == current ? current : "\(start) → \(current)"
    let output =
      view.chartedNow.map { ActivityNumberFormat.format($0, unit: view.charted.unit) } ?? ""
    // The chart's axis shows the plotted slider's range; a drawn model has none, so every slider
    // shows its own.
    let isPlotted = fields.shapes == nil && variable.name == view.axis.name

    return VStack(alignment: .leading, spacing: 4) {
      AccessibilityStack(alignment: .firstTextBaseline, spacing: 8, stackedSpacing: 2) {
        Text(verbatim: variable.label).typeStyle(.body)
          .frame(maxWidth: .infinity, alignment: .leading)
        Text(verbatim: reading)
          .typeStyle(.body.weight(.semibold).monospacedDigit())
      }
      .accessibilityHidden(true)

      Slider(
        value: Binding(
          get: { value },
          set: { next in
            let snapped = ChartsMath.snap(
              next, min: variable.min, max: variable.max, step: variable.step)
            if snapped != value {
              update(sliders.merging([variable.name: snapped]) { $1 }, events)
            }
          }),
        in: variable.min...variable.max
      ) {
        Text(verbatim: variable.label)
      }
      .padding(.leading, isPlotted ? max(axisStart - thumbRadius, 0) : 0)
      .disabled(isChecked)
      .accessibilityValue(
        Text(
          "\(reading). \(view.charted.label): \(output)",
          tableName: "ActivitiesCharts",
          comment: "A model slider's spoken value with the output it drives"))

      if !isPlotted {
        ChartsSliderScale(
          min: ActivityNumberFormat.format(variable.min, unit: variable.unit),
          max: ActivityNumberFormat.format(variable.max, unit: variable.unit))
      }
    }
  }

  private func update(_ nextSliders: [String: Double], _ nextEvents: [String: Double]) {
    sliders = nextSliders
    events = nextEvents

    guard case .numeric(_, _, _, _, _, _, let output) = context.check else {
      return
    }

    let inputs = nextSliders.merging(nextEvents) { $1 }
    context.setAnswer(fields.value(output: output, inputs: inputs).map { .numeric($0) })
  }

  private func description(_ view: FormulaModelView, readouts: [FormulaModelView.Readout]) -> String
  {
    var parts = [
      fields.shapes?.alt
        ?? String(
          localized: "Sliders and a chart of \(view.charted.label) across \(view.axis.label).",
          table: "ActivitiesCharts")
    ]

    if decided == nil, let events = fields.events, !events.isEmpty {
      parts.append(
        view.activeLabels.isEmpty
          ? String(
            localized: "No what ifs switched on.", table: "ActivitiesCharts")
          : String(
            localized: "What ifs switched on: \(view.activeLabels.formatted(.list(type: .and))).",
            table: "ActivitiesCharts"))
    }

    parts += readouts.map { item in
      item.note.map {
        String(
          localized: "\(item.label): \(item.value), \($0).", table: "ActivitiesCharts",
          comment: "An output and its change, for VoiceOver")
      }
        ?? String(
          localized: "\(item.label): \(item.value).", table: "ActivitiesCharts",
          comment: "An output's value, for VoiceOver")
    }

    if let compared = view.compared {
      parts.append(
        String(
          localized:
            "For comparison, at \(ActivityNumberFormat.format(compared.x, unit: view.axis.unit)) it’s \(ActivityNumberFormat.format(compared.y, unit: view.charted.unit)).",
          table: "ActivitiesCharts"))
    }

    return parts.joinedSentences()
  }
}

/// A model's drawing: what each control's value draws, in a 320 × 200 frame scaled to the width.
/// Its alt is the board's description, said once; what changes is said as it changes.
private struct FormulaModelDrawing: View {
  let shapes: ModelShapes
  let values: [String: Double]

  var body: some View {
    let drawn = shapes.draw(values) ?? []
    let changing = drawn.compactMap(\.description).joined(separator: " ")

    Canvas { context, size in
      let scale = min(size.width / ModelShapes.width, size.height / ModelShapes.height)
      context.translateBy(
        x: (size.width - ModelShapes.width * scale) / 2,
        y: (size.height - ModelShapes.height * scale) / 2)
      context.scaleBy(x: scale, y: scale)

      for item in drawn {
        draw(item, in: &context, minLabelSize: scale > 0 ? Self.minLabelPoints / scale : 0)
      }
    }
    .aspectRatio(ModelShapes.width / ModelShapes.height, contentMode: .fit)
    .frame(maxWidth: 384)
    .frame(maxWidth: .infinity)
    .accessibilityHidden(true)
    .announcesStatus(changing.isEmpty ? nil : changing)
  }

  private func color(_ tone: ModelShapes.Tone) -> Color {
    switch tone {
    case .accent: .vizAccent
    case .background: Color(.systemBackground)
    case .ink: Color(.foreground)
    case .secondary: .vizSecondary
    }
  }

  /// A label never draws smaller than this on screen, however narrow the drawing.
  private static let minLabelPoints = 12.0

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
    case .line(let x2, let y2):
      var path = Path()
      path.move(to: CGPoint(x: item.x, y: item.y))
      path.addLine(to: CGPoint(x: x2, y: y2))
      layer.stroke(path, with: .color(tone), lineWidth: 2)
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
