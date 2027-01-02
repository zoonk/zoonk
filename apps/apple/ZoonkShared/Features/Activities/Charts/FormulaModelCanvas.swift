import Charts
import SwiftUI

/// Values come from the same formulas core grades with, so the readouts and a numeric check agree.
struct FormulaModelCanvas: View {
  let context: ActivityCanvasContext
  let fields: FormulaModelFields

  @State private var axisStart: CGFloat = 0
  @State private var chartWidth: CGFloat = 0
  @ActivityState private var localSliders: [String: Double]
  @ActivityState private var localEvents: [String: Double]

  private var entry: FormulaModelFields.Variable? {
    fields.entry
  }

  private var setup: SetupResult? {
    try? context.result?.setupReadings?.decode(as: SetupResult.self)
  }

  private var solution: (sliders: [String: Double], events: [String: Double])? {
    if let setup { return fields.start(at: setup.inputs) }
    guard context.answer?.kind == "revealed",
      case .numeric(_, _, _, _, _, let inputs, _) = context.check
    else {
      return nil
    }

    return fields.start(at: inputs ?? [])
  }

  private var sliders: [String: Double] {
    if let solution { return solution.sliders }
    guard let values = context.answer?.positions else { return localSliders }
    return fields.startingValues.merging(
      values.filter { fields.startingValues[$0.key] != nil && $0.key != entry?.name }
    ) {
      $1
    }
  }

  private var events: [String: Double] {
    if let solution { return solution.events }
    guard let values = context.answer?.positions else { return localEvents }
    return fields.eventsOff.merging(values.filter { fields.eventsOff[$0.key] != nil }) { $1 }
  }

  init(context: ActivityCanvasContext, fields: FormulaModelFields) {
    self.context = context
    self.fields = fields
    let start = fields.opening(check: context.check, phase: context.phase)
    _localSliders = ActivityState(wrappedValue: start.sliders, "sliders")
    _localEvents = ActivityState(wrappedValue: start.events, "events")
  }

  /// Only a scored attempt has one; a typed answer marks its own field.
  private var verdict: Bool? {
    guard context.isPractice, entry == nil, case .numeric = context.check,
      context.result?.checked == true, case .checked(let isCorrect) = context.phase
    else {
      return nil
    }

    return isCorrect
  }

  private var primaryStyle: Color {
    verdict.map { $0 ? .successText : .destructiveText } ?? .vizAccent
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

  var body: some View {
    if let axis = fields.axis, let charted {
      let view = FormulaModelView(
        fields: fields, axis: axis, charted: charted, sliders: sliders, events: events,
        places: context.roundedAnswer?.places)
      board(view)
    }
  }

  private func board(_ view: FormulaModelView) -> some View {
    let readouts = view.readouts()
      .filter { fields.setup == nil && (entry == nil || !$0.isPrimary) }

    return ChartsCanvas {
      // In a practice the problem is right above, and it already says what this is.
      if let title = fields.title, !context.isPractice {
        ChartsCaption(title)
      }

      if let modelEvents = fields.events, !modelEvents.isEmpty {
        FlowLayout(spacing: 24, rowSpacing: 8) {
          ForEach(modelEvents, id: \.name) { event in
            let isOn = Binding(
              get: { events[event.name] == 1 },
              set: { update(sliders, events.merging([event.name: $0 ? 1 : 0]) { $1 }) })

            HStack(spacing: 8) {
              Text(verbatim: event.label).typeStyle(.body.weight(.medium))
              InkSwitch(isOn: isOn)
            }
            .accessibilityRepresentation {
              Toggle(isOn: isOn) { Text(verbatim: event.label) }
            }
            .frame(minHeight: 44)
            .disabled(context.phase.isChecked || context.preview)
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(
          Text(
            "What-if events", tableName: "ActivitiesCharts")
        )
      }

      if !readouts.isEmpty { readoutGrid(readouts) }

      if let shapes = fields.shapes {
        let items = shapes.draw(events.merging(sliders) { $1 }) ?? []
        let changing = items.compactMap(\.description).joinedSentences()
        ShapesFigure(items: items, setup: setup, verdict: verdict)
          .accessibilityHidden(true)
          .announcesStatus(changing.isEmpty ? nil : changing)
      } else {
        chart(view)
      }

      ForEach(fields.variables.filter { $0.control != .answer }, id: \.name) { variable in
        control(variable, view: view)
      }
      if let entry, case .numeric(_, let expected, let tolerance, _, _, _, _) = context.check {
        VStack(alignment: .leading, spacing: 8) {
          Text(verbatim: entry.label).typeStyle(.body.weight(.medium))
          NumericAnswerField(
            question: entry.label, value: context.answer?.positions?[entry.name],
            expected: expected,
            tolerance: tolerance, unit: entry.unit, rule: nil, checkedText: nil, isRight: nil,
            isLocked: context.phase.isChecked || context.preview
          ) { value in
            var inputs = sliders.merging(events) { $1 }
            inputs[entry.name] = value
            context.setAnswer(.controls(inputs))
          }
          if let value = context.answer?.positions?[entry.name],
            !(entry.min...entry.max).contains(value)
              || !ChartsMath.isMultiple(value - entry.min, of: entry.step)
          {
            let from = ActivityNumberFormat.format(entry.min)
            let next = ActivityNumberFormat.format(entry.min + entry.step)
            let to = ActivityNumberFormat.format(entry.max)
            Text(verbatim: "\(from), \(next), …, \(to)").typeStyle(.note).foregroundStyle(
              .destructiveText)
          }
        }
      }

      if fields.shapes == nil, let baseline = view.baseline {
        legend(baseline.kind, activeLabels: view.activeLabels)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text(verbatim: description(view, readouts: readouts)))
  }

  private func readoutGrid(_ readouts: [FormulaModelView.Readout]) -> some View {
    let holdsNote = fields.events?.isEmpty == false

    return LazyVGrid(
      columns: [
        GridItem(.adaptive(minimum: fields.shapes == nil ? 192 : 140), alignment: .topLeading)
      ], alignment: .leading,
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
          ChartsReadout(text: item.value, style: item.isPrimary ? primaryStyle : .primary)
          // Holds the "before" line's room so switching a what-if moves nothing.
          if item.note != nil || holdsNote {
            Text(verbatim: item.note ?? " ").typeStyle(.meta.monospacedDigit()).foregroundStyle(
              .mutedForeground)
          }
        }
      }
    }
    .accessibilityHidden(true)
  }

  /// The value to reach on the chart, when moving the controls there is the whole answer.
  private var goal: Double? {
    guard context.isPractice, context.phase == .answering, entry == nil, fields.shapes == nil,
      case .numeric(_, let answer, _, _, _, let inputs, let output) = context.check,
      inputs != nil, (output ?? charted?.id) == charted?.id
    else { return nil }
    return answer
  }

  private func chart(_ view: FormulaModelView) -> some View {
    let goal = goal
    let current = view.curve(view.now)
    let baseline = view.baseline.map { view.curve($0.values) } ?? []
    let expected = context.isPractice ? practiceTarget(view) : expectedPoint(view)
    let domain = view.yDomain
    let height = ChartsPlot.height(width: chartWidth, compact: context.isPractice)
    let now = view.chartedNow
    let change = view.delta.flatMap { delta -> (before: Double, now: Double, label: String)? in
      guard let before = view.chartedBefore, let now,
        abs(now - before) * height >= 12 * (domain.upperBound - domain.lowerBound)
      else { return nil }
      return (before, now, delta.label(unit: view.charted.unit, locale: .appLanguage))
    }

    return Chart {
      if domain.lowerBound >= 0 {
        ForEach(current, id: \.x) { point in
          AreaMark(
            x: .value(verbatim: "x", point.x), yStart: .value(verbatim: "y", domain.lowerBound),
            yEnd: .value(verbatim: "y", point.y)
          )
          .foregroundStyle(.vizAccentSoft)
        }
      }

      ForEach(baseline, id: \.x) { point in
        LineMark(
          x: .value(verbatim: "x", point.x), y: .value(verbatim: "y", point.y),
          series: .value(verbatim: "curve", "before")
        )
        .foregroundStyle(.mutedForeground)
        .lineStyle(StrokeStyle(lineWidth: 2, dash: [5, 5]))
      }

      ForEach(current, id: \.x) { point in
        LineMark(
          x: .value(verbatim: "x", point.x), y: .value(verbatim: "y", point.y),
          series: .value(verbatim: "curve", "now")
        )
        .foregroundStyle(.vizAccent)
        .lineStyle(StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
      }

      if let goal {
        RuleMark(y: .value(verbatim: "y", goal))
          .foregroundStyle(.vizHighlight)
          .lineStyle(StrokeStyle(lineWidth: 2, dash: [6, 4]))
      }

      if let compared = view.compared {
        PointMark(x: .value(verbatim: "x", compared.x), y: .value(verbatim: "y", compared.y))
          .symbol { ChartsDot(fill: .vizAccentSoft, ring: .vizAccent, radius: 4.5) }
      }

      if let now {
        let guide = StrokeStyle(lineWidth: 1.5, dash: [3, 3])
        RuleMark(
          x: .value(verbatim: "x", view.x), yStart: .value(verbatim: "y", domain.lowerBound),
          yEnd: .value(verbatim: "y", now)
        )
        .foregroundStyle(primaryStyle.opacity(0.4))
        .lineStyle(guide)
        RuleMark(
          xStart: .value(verbatim: "x", view.axis.min), xEnd: .value(verbatim: "x", view.x),
          y: .value(verbatim: "y", now)
        )
        .foregroundStyle(primaryStyle.opacity(0.4))
        .lineStyle(guide)
      }

      if let change {
        RuleMark(
          x: .value(verbatim: "x", view.x), yStart: .value(verbatim: "y", change.before),
          yEnd: .value(verbatim: "y", change.now)
        )
        .foregroundStyle(.vizHighlight)
        .lineStyle(StrokeStyle(lineWidth: 1.5, dash: [3, 3]))
      }

      if let before = view.chartedBefore {
        PointMark(x: .value(verbatim: "x", view.x), y: .value(verbatim: "y", before))
          .symbol { ChartsDot(fill: Color(.background), ring: .mutedForeground, radius: 4.5) }
      }

      if let now {
        PointMark(x: .value(verbatim: "x", view.x), y: .value(verbatim: "y", now))
          .symbol { ChartsDot(fill: primaryStyle) }
      }

      if let expected {
        PointMark(x: .value(verbatim: "x", expected.x), y: .value(verbatim: "y", expected.y))
          .symbol { ChartsDot(fill: .successText, radius: 7) }
      }
    }
    .chartOverlay { proxy in
      GeometryReader { geometry in
        if let frame = proxy.plotFrame,
          expected != nil || change?.label != nil || view.compared != nil || goal != nil
        {
          let plot = geometry[frame].offsetBy(dx: 0, dy: ChartsPlot.topRoom)
          Canvas { canvas, _ in
            func point(_ x: Double, _ y: Double) -> CGPoint {
              CGPoint(
                x: plot.minX + (proxy.position(forX: x) ?? 0),
                y: plot.minY + (proxy.position(forY: y) ?? 0))
            }
            let curves = [current, baseline].map { $0.map { point($0.x, $0.y) } }
            var labels = FormulaLabels(plot: plot, curves: curves)
            if let goal {
              labels.draw(
                formattedOutput(goal, view: view), at: point(view.axis.min, goal),
                color: .vizHighlightText, in: canvas)
            }
            if let expected {
              labels.draw(
                expected.label, at: point(expected.x, expected.y), color: .successText, in: canvas)
            } else if let change {
              labels.draw(
                change.label, at: point(view.x, max(change.before, change.now)),
                color: .vizHighlightText,
                in: canvas)
            }
            if let compared = view.compared, compared.x != view.x, compared.x != expected?.x {
              labels.draw(
                formattedOutput(compared.y, view: view), at: point(compared.x, compared.y),
                color: .vizAccentText, in: canvas)
            }
          }
          .padding(.top, -ChartsPlot.topRoom)
          .allowsHitTesting(false)
        }
      }
    }
    .chartXScale(domain: view.axis.min...view.axis.max)
    .chartBackground { proxy in
      let frame = proxy.plotFrame
      Color.clear.onGeometryChange(for: CGFloat.self) { geometry in
        frame.map { geometry[$0].minX } ?? 0
      } action: {
        axisStart = $0
      }
    }
    .chartPlotStyle { plot in
      plot.frame(height: height)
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
    // The slider's thumb reaches past the plot's end, as main keeps room for it.
    .padding(.trailing, ChartsPlot.thumbOverhang)
    .padding(.top, ChartsPlot.topRoom)
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      chartWidth = $0
    }
    .chartsMarksHidden()
    .chartsPlotText()
  }

  /// Its label is written as the feedback writes it, with the digits the learner's answer needs.
  private func expectedPoint(_ view: FormulaModelView) -> (x: Double, y: Double, label: String)? {
    guard context.phase.isChecked, let label = answerLabel(),
      case .numeric(_, let answer, _, _, _, let inputs, _) = context.check
    else {
      return nil
    }

    let x = fields.start(at: inputs ?? []).sliders[view.axis.name] ?? view.axis.initial
    return (x, answer, label)
  }

  private func practiceTarget(_ view: FormulaModelView) -> (x: Double, y: Double, label: String)? {
    guard case .numeric(_, let answer, let tolerance, _, _, _, _) = context.check,
      let target = view.practiceTarget(
        verdict: verdict,
        accepts: {
          LessonGrading.acceptsReading(
            $0, expected: answer, tolerance: tolerance,
            places: context.roundedAnswer?.places)
        }),
      let label = answerLabel(target.y)
    else {
      return nil
    }

    return (target.x, target.y, label)
  }

  private func answerLabel(_ reading: Double? = nil) -> String? {
    guard case .numeric(_, let answer, let tolerance, let unit, _, _, _) = context.check else {
      return nil
    }

    let rounded = context.roundedAnswer
    let exactDigits = exactFractionDigitsFor(
      expected: answer, tolerance: tolerance, value: context.answer?.number)
    return ActivityNumberFormat.format(
      reading ?? rounded?.value ?? answer, unit: unit, digits: rounded?.places ?? exactDigits)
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

  @ViewBuilder private func control(_ variable: FormulaModelFields.Variable, view: FormulaModelView)
    -> some View
  {
    let value = sliders[variable.name] ?? variable.initial
    if let choices = variable.choices {
      VStack(alignment: .leading, spacing: 6) {
        Text(verbatim: variable.label).typeStyle(.body.weight(.medium))
        LazyVGrid(
          columns: Array(repeating: GridItem(.flexible()), count: choices.count == 3 ? 3 : 2)
        ) {
          ForEach(choices, id: \.value) { choice in
            Button {
              change(variable, to: choice.value)
            } label: {
              Text(verbatim: choice.label)
            }
            .buttonStyle(ChartsChoiceStyle(state: choice.value == value ? .selected : .plain))
            .accessibilityAddTraits(choice.value == value ? .isSelected : [])
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: variable.label))
        .disabled(context.phase.isChecked || context.preview)
      }
    } else if variable.control == .stepper {
      AccessibilityStack(alignment: .center, spacing: 12, stackedSpacing: 4) {
        Text(verbatim: variable.label).typeStyle(.body.weight(.medium)).frame(
          maxWidth: .infinity, alignment: .leading)
        ActivityStepper(
          label: variable.label, value: ActivityNumberFormat.format(value, unit: variable.unit),
          decrease: value <= variable.min ? nil : { change(variable, to: value - variable.step) },
          increase: value >= variable.max ? nil : { change(variable, to: value + variable.step) }
        ).disabled(context.phase.isChecked || context.preview)
      }
    } else {
      slider(variable, view: view)
    }
  }

  private func change(_ variable: FormulaModelFields.Variable, to value: Double) {
    update(sliders.merging([variable.name: value]) { $1 }, events)
  }

  private func formattedOutput(_ value: Double, view: FormulaModelView) -> String {
    view.charted.states?.first { $0.value == value }?.label
      ?? ActivityNumberFormat.format(
        value, unit: view.charted.unit, digits: context.roundedAnswer?.places)
  }

  private func slider(_ variable: FormulaModelFields.Variable, view: FormulaModelView) -> some View
  {
    let value = sliders[variable.name] ?? variable.initial
    let baseline =
      context.isPractice ? value : view.readoutBaseline?.values[variable.name] ?? value
    let start = ActivityNumberFormat.format(baseline, unit: variable.unit)
    let current = ActivityNumberFormat.format(value, unit: variable.unit)
    let reading = start == current ? current : "\(start) → \(current)"
    let output = view.chartedNow.map { formattedOutput($0, view: view) } ?? ""
    let isPlotted = fields.shapes == nil && variable.name == view.axis.name

    return ChartsSlider(
      label: variable.label, reading: reading, value: value, range: variable.min...variable.max,
      step: variable.step,
      spokenValue: entry != nil || fields.setup != nil
        ? Text(verbatim: reading)
        : Text(
          "\(reading). \(view.charted.label): \(output)",
          tableName: "ActivitiesCharts",
          comment: "A model slider's spoken value with the output it drives"),
      isLocked: context.phase.isChecked || context.preview, plotStart: isPlotted ? axisStart : nil
    ) { next in
      update(sliders.merging([variable.name: next]) { $1 }, events)
    } scale: {
      if !isPlotted {
        ChartsSliderScale(
          min: ActivityNumberFormat.format(variable.min, unit: variable.unit),
          max: ActivityNumberFormat.format(variable.max, unit: variable.unit))
      }
    }
    .overlay {
      if goal != nil, variable.name == sliderNames.first, value == variable.initial {
        GeometryReader { box in
          // On the first slider's thumb until the learner moves it: along the track and back.
          let start = isPlotted ? axisStart : ChartsPlot.thumbOverhang
          let track = box.size.width - start - ChartsPlot.thumbOverhang
          let share = (value - variable.min) / (variable.max - variable.min)
          ToolHand(through: [CGPoint(x: 32, y: 0), CGPoint(x: 60, y: 0)])
            .offset(
              x: start + track * share, y: box.size.height - (isPlotted ? 14 : 36))
        }
      }
    }
  }

  private var sliderNames: [String] {
    fields.variables.filter { $0.control == nil && $0.choices == nil }.map(\.name)
  }

  private func update(_ nextSliders: [String: Double], _ nextEvents: [String: Double]) {
    if context.isPractice, case .numeric = context.check {
      var inputs = nextSliders.merging(nextEvents) { $1 }
      if let entry { inputs[entry.name] = context.answer?.positions?[entry.name] }
      context.setAnswer(.controls(inputs))
      return
    }
    localSliders = nextSliders
    localEvents = nextEvents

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

    if let events = fields.events, !events.isEmpty {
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
            "For comparison, at \(ActivityNumberFormat.format(compared.x, unit: view.axis.unit)) it’s \(formattedOutput(compared.y, view: view)).",
          table: "ActivitiesCharts"))
    }

    return parts.joinedSentences()
  }
}

private struct FormulaLabels {
  let plot: CGRect
  let curves: [[CGPoint]]
  var placed: CGRect?

  mutating func draw(_ value: String, at point: CGPoint, color: Color, in canvas: GraphicsContext) {
    let text = Text(verbatim: value)
      .font(TypeStyle.meta.weight(.semibold).monospacedDigit().font(in: canvas.environment))
      .foregroundStyle(color)
    let size = canvas.resolve(text).measure(in: .init(width: plot.width, height: .infinity))
    let gap: CGFloat = 11
    let left = max(plot.minX, min(point.x - size.width / 2, plot.maxX - size.width))
    var box = CGRect(
      x: left, y: point.y - gap - size.height, width: size.width, height: size.height)
    let top = plot.minY - ChartsPlot.topRoom
    while box.minY > top && size.height > 0 {
      let padded = box.insetBy(dx: -gap, dy: -gap)
      let touches = curves.contains { points in
        zip(points, points.dropFirst()).contains { from, to in
          padded.isCrossed(from: from, to: to)
        }
      }
      if !touches && placed?.intersects(box.insetBy(dx: -4, dy: -4)) != true { break }
      box.origin.y -= size.height / 2
    }
    box.origin.y = max(top, box.minY)
    if let placed, placed.intersects(box.insetBy(dx: -4, dy: -4)) {
      box.origin.x = placed.midX < plot.midX ? placed.maxX + 4 : placed.minX - box.width - 4
    }
    canvas.drawChartsLabel(text, at: CGPoint(x: box.midX, y: box.midY))
    placed = box
  }
}

extension CGRect {
  /// Whether the segment passes through it.
  fileprivate func isCrossed(from: CGPoint, to: CGPoint) -> Bool {
    let low = max(minY, min(from.y, to.y))
    let high = min(maxY, max(from.y, to.y))
    guard low <= high else { return false }
    if from.y == to.y {
      return max(from.x, to.x) >= minX && min(from.x, to.x) <= maxX
    }
    let slope = (to.x - from.x) / (to.y - from.y)
    let first = from.x + (low - from.y) * slope
    let last = from.x + (high - from.y) * slope
    return max(first, last) >= minX && min(first, last) <= maxX
  }
}
