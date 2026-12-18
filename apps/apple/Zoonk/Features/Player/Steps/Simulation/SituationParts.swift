import SwiftUI

/// Numbers and words of a situation in the lesson's language, every number filled by code. Main's
/// `useSituationWords`.
struct SituationWords {
  let situation: Situation
  let locale: Locale

  struct Bar: Identifiable {
    let label: String
    let text: String
    let value: Double

    var id: String { label }
  }

  func value(_ value: Double, unit: SituationUnit) -> String {
    SituationEngine.format(value, unit: unit, locale: locale)
  }

  func fill(
    _ text: String, state: SituationEngine.Snapshot, turn: Int?,
    facts: [String: SituationFactValue]? = nil
  ) -> String {
    SituationEngine.fill(
      text, situation: situation, state: state, turn: turn, facts: facts, locale: locale)
  }

  private func barText(_ value: Double, unit: SituationUnit) -> String {
    let amount =
      if case .money(_, let minorDigits) = unit { value / pow(10, Double(minorDigits)) } else {
        value
      }

    return amount.formatted(.number.locale(locale).precision(.fractionLength(0...2)))
  }

  func factBars(_ factId: String, facts: [String: SituationFactValue]? = nil) -> [Bar] {
    let fact = situation.facts.first { $0.id == factId }
    let value = facts?[factId] ?? fact?.value ?? .one(0)

    return situation.turns.enumerated().map { index, turn in
      let at: Double =
        switch value {
        case .one(let value): value
        case .perTurn(let values): values.indices.contains(index) ? values[index] : 0
        }

      return Bar(
        label: turn.label, text: fact.map { barText(at, unit: $0.unit) } ?? "", value: at)
    }
  }

  func quantityBars(_ quantityId: String, state: SituationEngine.Snapshot) -> [Bar] {
    let unit = SituationEngine.unit(situation, quantity: quantityId)
    let reading = situation.readings.first { $0.quantity == quantityId && $0.negative != nil }

    return state.trace.map { turn in
      let value = turn.values[quantityId] ?? 0
      let text =
        if value < 0, let reading {
          SituationEngine.format(situation, reading: reading, value: value, locale: locale)
        } else {
          barText(value, unit: unit)
        }

      let label =
        situation.turns.indices.contains(turn.turn) ? situation.turns[turn.turn].label : ""
      return Bar(label: label, text: text, value: value)
    }
  }

  func reading(_ readingId: String, state: SituationEngine.Snapshot) -> (
    label: String, text: String
  )? {
    guard let reading = situation.readings.first(where: { $0.id == readingId }),
      let value = SituationEngine.readValue(situation, state, readingId: readingId)
    else {
      return nil
    }

    return (
      reading.label,
      SituationEngine.format(situation, reading: reading, value: value, locale: locale)
    )
  }
}

/// One bar per turn from a shared zero line: the value above a bar, a value below zero drawn down
/// from the line in the warning tone with its own words. VoiceOver reads each turn and its value.
/// `ghost`: the same bars from an earlier run, drawn as dashed outlines behind where a value
/// changed, so the change shows.
struct SituationLedger: View {
  let bars: [SituationWords.Bar]
  let caption: String
  var current: Int? = nil
  var ghost: [SituationWords.Bar]? = nil
  var marked: Int? = nil

  @ScaledMetric(relativeTo: .body) private var chartHeight = 140.0
  @ScaledMetric(relativeTo: .footnote) private var valueRoom = 22.0

  var body: some View {
    let values = (bars + (ghost ?? [])).map(\.value)
    let highest = max(0, values.max() ?? 0)
    let lowest = min(0, values.min() ?? 0)
    let range = max(highest - lowest, 1)
    let above = highest / range * chartHeight
    let anyBelow = lowest < 0

    VStack(alignment: .leading, spacing: 12) {
      Text(verbatim: caption)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)

      HStack(alignment: .top, spacing: 8) {
        ForEach(Array(bars.enumerated()), id: \.offset) { index, bar in
          let size = abs(bar.value) / range * chartHeight
          let below = bar.value < 0
          let emphasized = index == current || index == marked
          let was =
            ghost.flatMap { $0.indices.contains(index) ? $0[index].value : nil } ?? bar.value
          let wasSize = abs(was) / range * chartHeight
          let column = max(size, was > 0 && was != bar.value ? wasSize : 0)

          VStack(spacing: 4) {
            ZStack(alignment: .top) {
              Rectangle()
                .fill(.border)
                .frame(height: 1)
                .padding(.top, valueRoom + above)

              if was != bar.value {
                RoundedRectangle(cornerRadius: 6)
                  .strokeBorder(
                    Color.mutedForeground.opacity(0.4),
                    style: StrokeStyle(lineWidth: 1, dash: [4, 3])
                  )
                  .frame(height: wasSize)
                  .padding(.horizontal, 4)
                  .padding(.top, valueRoom + above - (was < 0 ? 0 : wasSize))
                  .accessibilityHidden(true)
              }

              if below {
                RoundedRectangle(cornerRadius: 6)
                  .fill(.warning)
                  .frame(height: size)
                  .padding(.horizontal, 4)
                  .padding(.top, valueRoom + above)
              } else {
                VStack(spacing: 4) {
                  Text(verbatim: bar.text)
                    .typeStyle(.meta.monospacedDigit())
                    .foregroundStyle(.mutedForeground)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .frame(height: valueRoom - 4, alignment: .bottom)
                  Spacer(minLength: 0)
                  RoundedRectangle(cornerRadius: 6)
                    .fill(.muted)
                    .frame(height: size)
                    .padding(.horizontal, 4)
                }
                .frame(height: column + valueRoom)
                .padding(.top, above - column)
              }
            }
            .frame(maxHeight: .infinity, alignment: .top)
            .frame(height: chartHeight + valueRoom, alignment: .top)

            if anyBelow {
              Text(verbatim: below ? bar.text : " ")
                .typeStyle(.meta.weight(.semibold).monospacedDigit())
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            }

            Text(verbatim: bar.label)
              .typeStyle(emphasized ? .meta.weight(.semibold) : .meta)
              .foregroundStyle(emphasized ? Color(.foreground) : .mutedForeground)
          }
          .frame(maxWidth: .infinity)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(Text(verbatim: bar.label))
          .accessibilityValue(Text(verbatim: bar.text))
          .accessibilitySortPriority(Double(bars.count - index))
        }
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Text(verbatim: caption))
    }
  }
}

/// One labeled value moved a step at a time: no dragging, every change a button press.
struct SituationStepper: View {
  let input: Situation.Input
  let value: Double
  let text: String
  var isDisabled = false
  /// A rule's amount sits in its sentence, which says what it is.
  var showsLabel = true
  let onChange: (Double) -> Void

  var body: some View {
    AccessibilityStack(alignment: .center, spacing: 12, stackedSpacing: 8) {
      if showsLabel {
        Text(verbatim: input.label)
          .typeStyle(.lessonText)
          .frame(maxWidth: .infinity, alignment: .leading)
      }

      HStack(spacing: 4) {
        Button {
          onChange(next(-1))
        } label: {
          Label {
            Text(
              "Less \(input.label)", tableName: "Player",
              comment: "VoiceOver label of the minus button beside a value in a lesson situation")
          } icon: {
            Image(systemName: "minus")
          }
          .labelStyle(.iconOnly)
          .frame(width: 44, height: 44)
        }
        .disabled(isDisabled || value <= input.min)

        Text(verbatim: text)
          .typeStyle(.lessonText.weight(.semibold).monospacedDigit())
          .frame(minWidth: 80)

        Button {
          onChange(next(1))
        } label: {
          Label {
            Text(
              "More \(input.label)", tableName: "Player",
              comment: "VoiceOver label of the plus button beside a value in a lesson situation")
          } icon: {
            Image(systemName: "plus")
          }
          .labelStyle(.iconOnly)
          .frame(width: 44, height: 44)
        }
        .disabled(isDisabled || value >= input.max)
      }
      .buttonStyle(.borderless)
      .padding(.horizontal, 4)
      .frame(minHeight: 56)
      .overlay {
        RoundedRectangle(cornerRadius: Radius.xxl).strokeBorder(.border)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text(verbatim: input.label))
    .accessibilityValue(Text(verbatim: text))
    .accessibilityAdjustableAction { direction in
      switch direction {
      case .increment: if value < input.max, !isDisabled { onChange(next(1)) }
      case .decrement: if value > input.min, !isDisabled { onChange(next(-1)) }
      @unknown default: break
      }
    }
  }

  private func next(_ direction: Double) -> Double {
    let steps = ((value - input.min) / input.step).rounded() + direction
    return min(input.max, max(input.min, input.min + steps * input.step))
  }
}

/// A beat's moves as options, and the picked move's inputs as steppers under them. `inRunOnly`
/// hides inputs the first run keeps at their start; the way back shows them all.
struct SituationMoves: View {
  let beat: Situation.Beat
  let choice: SituationChoice?
  let words: SituationWords
  let inRunOnly: Bool
  let isLocked: Bool
  let onChange: (SituationChoice?) -> Void

  var body: some View {
    let move = beat.moves.first { $0.id == choice?.move }
    let inputs = (move?.inputs ?? []).filter { !inRunOnly || $0.inRun }

    VStack(alignment: .leading, spacing: 20) {
      LessonOptionList(
        options: beat.moves.map { LessonOption(id: $0.id, text: $0.label) },
        selectedId: choice?.move, isChecked: false, isLocked: isLocked
      ) { moveId in
        onChange(switched(to: moveId))
      }

      if let choice {
        ForEach(inputs) { input in
          let value = choice.inputs[input.id] ?? input.start

          SituationStepper(
            input: input, value: value, text: words.value(value, unit: input.unit),
            isDisabled: isLocked
          ) { next in
            var changed = choice
            changed.inputs[input.id] = next
            onChange(changed)
          }
        }
      }
    }
  }

  /// Another move keeps the values of inputs it shares with the last one, so only the move changes.
  private func switched(to moveId: String) -> SituationChoice {
    let move = beat.moves.first { $0.id == moveId }
    let last = beat.moves.first { $0.id == choice?.move }
    var kept: [String: Double] = [:]

    for input in move?.inputs ?? [] {
      let value =
        choice?.inputs[input.id] ?? last?.inputs.first(where: { $0.id == input.id })?.start

      if let value, value >= input.min, value <= input.max,
        SituationEngine.isOnSteps(value, min: input.min, step: input.step)
      {
        kept[input.id] = value
      }
    }

    return SituationChoice(beat: beat.id, inputs: kept, move: moveId)
  }
}

/// The way back's two short columns: rows that differ stay in ink, the rest step back. Columns keep
/// their widths as values change, so nothing moves while the learner steps a value.
struct SituationCompare: View {
  struct Row: Identifiable {
    let label: String
    let before: String
    let after: String

    var id: String { label }
    var differs: Bool { before != after }
  }

  let rows: [Row]
  /// A picture already shows the change, so the table is only read aloud.
  var isHidden = false

  var body: some View {
    if isHidden {
      Color.clear
        .frame(height: 1)
        .accessibilityElement(children: .ignore)
        .accessibilityRepresentation { spoken }
    } else {
      table.accessibilityRepresentation { spoken }
    }
  }

  private var spoken: some View {
    VStack {
      ForEach(rows) { row in
        Text(verbatim: row.label)
          .accessibilityValue(
            Text(
              "Before \(row.before), now \(row.after)", tableName: "Player",
              comment:
                "VoiceOver value of one row comparing the learner's first run with the new one"))
      }
    }
  }

  private var table: some View {
    Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 0) {
      GridRow {
        Color.clear.frame(maxWidth: .infinity, maxHeight: 1)
        column(
          Text(
            "Before", tableName: "Player",
            comment: "Column over the values of the learner's first run"))
        column(Text("Now", tableName: "Player", comment: "Column over the values after the change"))
      }
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)

      ForEach(rows) { row in
        Divider().gridCellUnsizedAxes(.horizontal).padding(.vertical, 12)
        GridRow {
          column(Text(verbatim: row.label))
          column(Text(verbatim: row.before).monospacedDigit())
          column(Text(verbatim: row.after).monospacedDigit())
        }
        .typeStyle(row.differs ? .lessonText.weight(.semibold) : .lessonText)
        .foregroundStyle(row.differs ? Color(.foreground) : .mutedForeground)
      }
    }
  }

  private func column(_ text: Text) -> some View {
    text.frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// What the run left, as label and value rows.
struct SituationReadings: View {
  let rows: [(label: String, text: String)]

  var body: some View {
    VStack(spacing: 0) {
      ForEach(rows, id: \.label) { row in
        HStack(alignment: .firstTextBaseline) {
          Text(verbatim: row.label).foregroundStyle(.mutedForeground)
          Spacer(minLength: 16)
          Text(verbatim: row.text).typeStyle(.lessonText.weight(.semibold).monospacedDigit())
        }
        .padding(.vertical, 12)
        .overlay(alignment: .bottom) { Divider() }
        .accessibilityElement(children: .combine)
      }
    }
  }
}

/// A conversation's people, each line under its speaker.
struct SituationLines: View {
  let lines: [Situation.Line]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
        VStack(alignment: .leading, spacing: 2) {
          Text(verbatim: line.speaker)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
          LessonRichText(line.text)
            .typeStyle(.lessonText)
        }
        .accessibilityElement(children: .combine)
      }
    }
  }
}

/// Main's `RuleReadout`: what the learner's rule gives on the practice case, said as it changes.
struct RuleReadout: View {
  let text: String

  var body: some View {
    Label {
      LessonRichText(text)
    } icon: {
      Image(systemName: "arrow.counterclockwise")
    }
    .typeStyle(.lessonText)
    .foregroundStyle(.mutedForeground)
    .announcesStatus(LessonRichText.spoken(text))
  }
}

/// Main's `RuleNotNow`: moves on from a rule without keeping one.
struct RuleNotNow: View {
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      Text(
        "Not now", tableName: "Player",
        comment: "Leaves a lesson's rule screen without saving the rule")
    }
    .buttonStyle(.borderless)
    .frame(maxWidth: .infinity)
  }
}

/// Main's `SituationDrawing`: the situation's `drawing` view at the state a screen shows, over a
/// faint ghost of an earlier one. VoiceOver hears its alt.
struct SituationDrawingView: View {
  let situation: Situation
  let shown: SituationEngine.Shown?
  var ghost: SituationEngine.Shown? = nil
  var facts: [String: SituationFactValue]? = nil

  var body: some View {
    if case .drawing(let shapes) = situation.view, let shown,
      let items = SituationEngine.draw(situation, shown, facts: facts)
    {
      ShapesFigure(
        items: items, ghost: ghost.flatMap { SituationEngine.draw(situation, $0, facts: facts) }
      )
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(verbatim: shapes.alt))
      .accessibilityAddTraits(.isImage)
    }
  }
}
