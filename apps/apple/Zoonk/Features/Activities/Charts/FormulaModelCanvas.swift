import Charts
import SwiftUI

/// Values come from the same formulas core grades with, so the readouts and a numeric check agree.
struct FormulaModelCanvas: View {
  let context: ActivityCanvasContext
  let fields: FormulaModelFields

  @State private var axisStart: CGFloat = 0
  private let thumbRadius: CGFloat = 14
  @ActivityState private var localSliders: [String: Double]
  @ActivityState private var localEvents: [String: Double]

  private var entry: FormulaModelFields.Variable? {
    fields.entry
  }

  private var enhanced: Bool {
    fields.variables.contains { $0.control != nil || $0.choices != nil }
      || fields.outputs.contains { $0.states != nil }
  }

  private var sliders: [String: Double] {
    guard let values = context.answer?.positions else { return localSliders }
    return fields.startingValues.merging(
      values.filter { fields.startingValues[$0.key] != nil && $0.key != entry?.name }
    ) {
      $1
    }
  }

  private var events: [String: Double] {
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

  private var isChecked: Bool {
    if case .checked = context.phase { return true }
    return false
  }

  /// A checked practice graded on the model's reading: its verdict, which the learner's point and
  /// the reading wear as every board's marks do. A typed answer marks its own field.
  private var verdict: Bool? {
    guard context.isPractice, entry == nil, case .numeric = context.check,
      case .checked(let isCorrect) = context.phase
    else {
      return nil
    }

    return isCorrect
  }

  /// The learner's own marks: teal like the curve until a verdict colors them.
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
        fields: fields, axis: axis, charted: charted, sliders: sliders, events: events)
      board(view)
    }
  }

  private func board(_ view: FormulaModelView) -> some View {
    let readouts = view.readouts(places: context.isPractice ? context.roundedAnswer?.places : nil)
      .filter { entry == nil || !$0.isPrimary }

    return ChartsCanvas {
      if let title = fields.title {
        ChartsCaption(title)
      }

      if let modelEvents = fields.events, !modelEvents.isEmpty {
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
            .disabled(isChecked || context.preview)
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
        ShapesFigure(items: items)
          .accessibilityHidden(true)
          .announcesStatus(changing.isEmpty ? nil : changing)
      } else {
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
      }

      if !enhanced, let baseline = view.baseline {
        legend(baseline.kind, activeLabels: view.activeLabels)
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
            isLocked: isChecked || context.preview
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
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text(verbatim: description(view, readouts: readouts)))
  }

  private func readoutGrid(_ readouts: [FormulaModelView.Readout]) -> some View {
    let holdsNote = fields.events?.isEmpty == false

    return LazyVGrid(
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
          ChartsReadout(text: item.value, style: item.isPrimary ? primaryStyle : .primary)
          // Only a what-if compares with before, so only a model with switches holds its room and
          // switching one moves nothing.
          if item.note != nil || holdsNote {
            Text(verbatim: item.note ?? " ").typeStyle(.meta.monospacedDigit()).foregroundStyle(
              .mutedForeground)
          }
        }
      }
    }
    .accessibilityHidden(true)
  }

  private func chart(_ view: FormulaModelView) -> some View {
    let current = view.curve(view.now)
    let expected = context.isPractice ? practiceTarget(view, curve: current) : expectedPoint(view)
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
        if context.isPractice {
          AreaMark(
            x: .value(verbatim: "x", point.x), yStart: .value(verbatim: "y", domain.lowerBound),
            yEnd: .value(verbatim: "y", point.y)
          )
          .foregroundStyle(.vizAccent.opacity(0.15))
        }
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
          .symbol { ChartsDot(color: primaryStyle, radius: 6) }
      }

      if let expected {
        PointMark(x: .value(verbatim: "x", expected.x), y: .value(verbatim: "y", expected.y))
          .symbol { ChartsDot(color: .successText, radius: 7) }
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
    // Main's plot: its least height in a practice, where the task's controls and verdict share the
    // screen with it.
    .frame(minHeight: context.isPractice ? 120 : 200)
    .chartsMarksHidden()
    .chartsPlotText()
  }

  /// Its label is written as the feedback writes it, with the digits the learner's answer needs.
  private func expectedPoint(_ view: FormulaModelView) -> (x: Double, y: Double, label: String)? {
    guard isChecked, let label = answerLabel,
      case .numeric(_, let answer, _, _, _, let inputs, _) = context.check
    else {
      return nil
    }

    let x = fields.start(at: inputs ?? []).sliders[view.axis.name] ?? view.axis.initial
    return (x, answer, label)
  }

  /// On a miss, the right reading where the curve the learner left reaches it, nearest their own
  /// point. A curve that never reaches it has none: the verdict says it.
  private func practiceTarget(_ view: FormulaModelView, curve: [(x: Double, y: Double)])
    -> (x: Double, y: Double, label: String)?
  {
    guard verdict == false, let label = answerLabel, let answer = context.check?.numericAnswer,
      let x = FormulaModelView.crossing(of: curve, at: answer, nearest: view.x)
    else {
      return nil
    }

    return (x, answer, label)
  }

  private var answerLabel: String? {
    guard case .numeric(_, let answer, let tolerance, let unit, _, _, _) = context.check else {
      return nil
    }

    let rounded = context.roundedAnswer
    let exactDigits = exactFractionDigitsFor(
      expected: answer, tolerance: tolerance, value: context.answer?.number)
    return ActivityNumberFormat.format(
      rounded?.value ?? answer, unit: unit, digits: rounded?.places ?? exactDigits)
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
        .disabled(isChecked || context.preview)
      }
    } else if variable.control == .stepper {
      AccessibilityStack(alignment: .center, spacing: 12, stackedSpacing: 4) {
        Text(verbatim: variable.label).typeStyle(.body.weight(.medium)).frame(
          maxWidth: .infinity, alignment: .leading)
        ActivityStepper(
          label: variable.label, value: ActivityNumberFormat.format(value, unit: variable.unit),
          decrease: value <= variable.min ? nil : { change(variable, to: value - variable.step) },
          increase: value >= variable.max ? nil : { change(variable, to: value + variable.step) }
        ).disabled(isChecked || context.preview)
      }
    } else {
      slider(variable, view: view)
    }
  }

  private func change(_ variable: FormulaModelFields.Variable, to value: Double) {
    update(sliders.merging([variable.name: value]) { $1 }, events)
  }

  private func slider(_ variable: FormulaModelFields.Variable, view: FormulaModelView) -> some View
  {
    let value = sliders[variable.name] ?? variable.initial
    let baseline = view.readoutBaseline?.values[variable.name] ?? value
    let start = ActivityNumberFormat.format(baseline, unit: variable.unit)
    let current = ActivityNumberFormat.format(value, unit: variable.unit)
    let reading = start == current ? current : "\(start) → \(current)"
    let output =
      view.charted.states?.first { $0.value == view.chartedNow }?.label ?? view.chartedNow.map {
        ActivityNumberFormat.format(
          $0, unit: view.charted.unit,
          digits: context.isPractice ? context.roundedAnswer?.places : nil,
          rounding: .toNearestOrAwayFromZero)
      } ?? ""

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
        in: variable.min...variable.max, step: variable.step
      ) {
        Text(verbatim: variable.label)
      }
      .padding(.leading, variable.name == view.axis.name ? max(axisStart - thumbRadius, 0) : 0)
      .disabled(isChecked || context.preview)
      .accessibilityValue(
        entry != nil
          ? Text(verbatim: reading)
          : Text(
            "\(reading). \(view.charted.label): \(output)",
            tableName: "ActivitiesCharts",
            comment: "A model slider's spoken value with the output it drives"))

      if fields.shapes != nil || variable.name != view.axis.name {
        ChartsSliderScale(
          min: ActivityNumberFormat.format(variable.min, unit: variable.unit),
          max: ActivityNumberFormat.format(variable.max, unit: variable.unit))
      }
    }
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
            "For comparison, at \(ActivityNumberFormat.format(compared.x, unit: view.axis.unit)) it’s \(ActivityNumberFormat.format(compared.y, unit: view.charted.unit)).",
          table: "ActivitiesCharts"))
    }

    return parts.joinedSentences()
  }
}
