import SwiftUI

/// Equations bags and blocks can't draw are solved one move at a time in symbols instead.
struct BalanceCanvas: View {
  let context: ActivityCanvasContext
  let fields: BalanceFields

  var body: some View {
    let start = BalanceModel.parse(
      left: fields.equation.left, right: fields.equation.right, variable: fields.variable)
    let solution = start.flatMap(BalanceModel.solve)

    ChartsCanvas {
      if let start, let solution, BalanceModel.canDrawBlocks(start, solution: solution) {
        BlockBalance(context: context, fields: fields, start: start, solution: solution)
      } else {
        SymbolicBalance(context: context, fields: fields, start: start)
      }
    }
  }
}

private func equationText(_ state: BalanceModel.State, symbol: String) -> (
  left: String, right: String
) {
  (
    BalanceModel.text(state.left, symbol: symbol) { ActivityNumberFormat.format($0) },
    BalanceModel.text(state.right, symbol: symbol) { ActivityNumberFormat.format($0) }
  )
}

private struct BlockBalance: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let context: ActivityCanvasContext
  let fields: BalanceFields
  let start: BalanceModel.State
  let solution: Double

  @ActivityState private var current: BalanceModel.State
  @ActivityState("history") private var history: [BalanceModel.State] = []
  @ActivityState("wrongMoves") private var wrongMoves = 0

  init(
    context: ActivityCanvasContext, fields: BalanceFields, start: BalanceModel.State,
    solution: Double
  ) {
    self.context = context
    self.fields = fields
    self.start = start
    self.solution = solution
    _current = ActivityState(wrappedValue: start, "current")
  }

  private var isChecked: Bool {
    if case .checked = context.phase { return true }
    return false
  }

  private var tilt: Double { BalanceModel.tilt(current, solution: solution) }

  var body: some View {
    let sides = equationText(current, symbol: fields.unknown.symbol)
    let hint =
      fields.hints.isEmpty
      ? nil
      : fields.hints[
        ((wrongMoves - 1) % fields.hints.count + fields.hints.count) % fields.hints.count
      ].hint

    BalanceScale(frame: start, state: current, tilt: tilt, unknown: fields.unknown.symbol)
      .animation(reduceMotion ? nil : .snappy, value: current)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(verbatim: description(sides)))
      .announcesStatus(tilt != 0 ? hint.map(LessonRichText.spoken) : nil)

    HStack(spacing: 8) {
      Text(verbatim: sides.left)
      Text(verbatim: tilt == 0 ? "=" : "≠")
        .foregroundStyle(tilt == 0 ? Color.primary : .destructiveText)
      Text(verbatim: sides.right)
    }
    .typeStyle(.spokenSentence.weight(.medium).monospacedDigit())
    .frame(maxWidth: .infinity)
    .accessibilityHidden(true)

    if tilt != 0, let hint {
      FeedbackLine.notQuite(hint)
        .typeStyle(.body)
    }

    // Checked, the controls stay, dimmed, so the steps under them hold their place; the worked
    // solution is in Explain.
    if context.use != .turn {
      controls
        .disabled(isChecked)
        .opacity(isChecked ? 0.6 : 1)
        .accessibilityHidden(isChecked)

      BalanceSteps(steps: fields.stepRows(symbol: fields.unknown.symbol), reached: reached)
    }
  }

  private var stepStates: [BalanceModel.State?] {
    fields.steps.map {
      BalanceModel.parse(left: $0.left, right: $0.right, variable: fields.variable)
    }
  }

  private var reached: Int {
    BalanceModel.reachedSteps(
      current: current, history: history, solution: solution, steps: stepStates)
  }

  private var controls: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .top, spacing: 12) {
        panControls(.left)
        panControls(.right)
      }

      ViewThatFits(in: .horizontal) {
        HStack {
          splitButton
          undoButton
        }
        VStack(alignment: .leading) {
          splitButton
          undoButton
        }
      }
    }
  }

  private func panControls(_ side: BalanceModel.Side) -> some View {
    let pan = side == .left ? current.left : current.right

    return VStack(alignment: .leading, spacing: 6) {
      side == .left
        ? Text("Left side", tableName: "ActivitiesCharts")
        : Text("Right side", tableName: "ActivitiesCharts")

      HStack(spacing: 8) {
        takeButton(fields.unknown, side: side, isEnabled: pan.x >= 1) { handle(.takeX(side)) }
        takeButton(fields.unit, side: side, isEnabled: pan.units >= 1) { handle(.takeUnit(side)) }
      }
    }
    .typeStyle(.note.weight(.medium))
    .foregroundStyle(.mutedForeground)
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func takeButton(
    _ object: BalanceFields.Object, side: BalanceModel.Side, isEnabled: Bool,
    action: @escaping () -> Void
  ) -> some View {
    Button(action: action) {
      Text(verbatim: "\u{2212}\(object.symbol)")
        .typeStyle(.body.weight(.semibold).monospacedDigit())
        .frame(maxWidth: .infinity)
    }
    .buttonStyle(.outline)
    .controlSize(.large)
    .disabled(!isEnabled)
    .accessibilityLabel(
      side == .left
        ? Text(
          "Take off the left side: \(object.label)", tableName: "ActivitiesCharts")
        : Text(
          "Take off the right side: \(object.label)", tableName: "ActivitiesCharts"))
  }

  @ViewBuilder
  private var splitButton: some View {
    if tilt == 0, let groups = BalanceModel.splitGroups(current) {
      Button {
        handle(.split(groups))
      } label: {
        Text(
          "Split both sides into \(groups) equal groups", tableName: "ActivitiesCharts",
          comment: "Divides both pans of a balance by the number of bags")
      }
      .buttonStyle(.outline)
      .controlSize(.large)
    }
  }

  private var undoButton: some View {
    Button {
      update(history.last ?? start, history: Array(history.dropLast()))
    } label: {
      Label {
        Text("Undo", tableName: "ActivitiesCharts")
      } icon: {
        Image(systemName: "arrow.uturn.backward")
      }
    }
    .buttonStyle(.outline)
    .controlSize(.large)
    .disabled(history.isEmpty)
  }

  private func handle(_ move: BalanceModel.Move) {
    let next = BalanceModel.apply(move, to: current)

    if BalanceModel.tilt(next, solution: solution) != 0 && tilt == 0 {
      wrongMoves += 1
    }

    update(next, history: history + [current])
  }

  private func update(_ next: BalanceModel.State, history: [BalanceModel.State]) {
    current = next
    self.history = history
    context.setAnswer(BalanceModel.isolatedValue(next).map { .numeric($0) })
  }

  private func description(_ sides: (left: String, right: String)) -> String {
    let pans = String(
      localized: "A balance. Left pan: \(sides.left). Right pan: \(sides.right).",
      table: "ActivitiesCharts")
    let state =
      tilt == 0
      ? String(
        localized: "The pans are level.", table: "ActivitiesCharts")
      : tilt > 0
        ? String(
          localized: "The right pan is heavier.", table: "ActivitiesCharts")
        : String(
          localized: "The left pan is heavier.", table: "ActivitiesCharts"
        )

    return [pans, state].joinedSentences()
  }
}

/// Main's drawing, in its own coordinates and scaled to fit, so both lay the pans out alike.
private struct BalanceScale: View {
  private static let width = 350.0
  private static let bottom = 250.0
  private static let pivot = CGPoint(x: 175, y: 205)
  private static let arm = 95.0
  private static let plate = CGSize(width: 156, height: 7)
  private static let plateLift = 22.0
  private static let panPadding = 6.0
  private static let itemsWidth = plate.width - panPadding * 2
  /// Room for a pan that rises, and over it.
  private static let headroom = 24.0
  private static let widest = 384.0

  /// Where the balance started, which sets its height, so nothing under it moves.
  let frame: BalanceModel.State
  let state: BalanceModel.State
  let tilt: Double
  let unknown: String

  private var top: Double {
    let tallest = max(
      PanLayout(frame.left, width: Self.itemsWidth).height,
      PanLayout(frame.right, width: Self.itemsWidth).height, PanLayout.bag.height)
    return Self.pivot.y - Self.plateLift - Self.plate.height - tallest - Self.headroom
  }

  var body: some View {
    let size = CGSize(width: Self.width, height: Self.bottom - top)

    GeometryReader { place in
      drawing
        .offset(y: -top)
        .frame(width: size.width, height: size.height, alignment: .topLeading)
        .scaleEffect(place.size.width / size.width, anchor: .topLeading)
    }
    .aspectRatio(size, contentMode: .fit)
    .frame(maxWidth: Self.widest)
    .frame(maxWidth: .infinity)
    .environment(\.layoutDirection, .leftToRight)
    .dynamicTypeSize(.large)
  }

  private var drawing: some View {
    let lift = sin(tilt * .pi / 180) * Self.arm

    return ZStack(alignment: .topLeading) {
      Path {
        $0.move(to: Self.pivot)
        $0.addLine(to: CGPoint(x: Self.pivot.x - 18, y: Self.pivot.y + 38))
        $0.addLine(to: CGPoint(x: Self.pivot.x + 18, y: Self.pivot.y + 38))
        $0.closeSubpath()
      }
      .fill(Color.mutedForeground.opacity(0.6))

      bar(CGSize(width: 74, height: Self.plate.height), .mutedForeground)
        .offset(x: Self.pivot.x - 37, y: Self.pivot.y + 38)

      bar(
        CGSize(width: Self.arm * 2 + Self.plate.height, height: Self.plate.height),
        .mutedForeground
      )
      .rotationEffect(.degrees(tilt))
      .offset(
        x: Self.pivot.x - Self.arm - Self.plate.height / 2,
        y: Self.pivot.y - Self.plate.height / 2)

      pan(state.left, isHeavier: tilt < 0)
        .offset(x: Self.pivot.x - Self.arm - Self.plate.width / 2, y: -lift)
      pan(state.right, isHeavier: tilt > 0)
        .offset(x: Self.pivot.x + Self.arm - Self.plate.width / 2, y: lift)

      Circle()
        .fill(Color(.foreground))
        .frame(width: 14, height: 14)
        .offset(x: Self.pivot.x - 7, y: Self.pivot.y - 7)
    }
  }

  private func bar(_ size: CGSize, _ color: Color) -> some View {
    Capsule().fill(color).frame(width: size.width, height: size.height)
  }

  private func pan(_ pan: BalanceModel.Pan, isHeavier: Bool) -> some View {
    let layout = PanLayout(pan, width: Self.itemsWidth)
    let plateY = Self.pivot.y - Self.plateLift - Self.plate.height

    return ZStack(alignment: .topLeading) {
      Rectangle()
        .fill(.mutedForeground)
        .frame(width: 3.5, height: Self.plateLift)
        .offset(x: Self.plate.width / 2 - 1.75, y: Self.pivot.y - Self.plateLift)
      bar(Self.plate, Color(.foreground).opacity(0.7)).offset(y: plateY)

      Group {
        ForEach(Array(layout.bags.enumerated()), id: \.offset) { _, place in
          bag.offset(x: place.x, y: -place.y)
        }
        ForEach(Array(layout.blocks.enumerated()), id: \.offset) { _, place in
          RoundedRectangle(cornerRadius: 4, style: .continuous)
            .fill(.vizHighlight)
            .stroke(Color(.background), lineWidth: 1.5)
            .frame(width: PanLayout.block, height: PanLayout.block)
            .offset(x: place.x, y: -place.y)
        }
        if let place = layout.weight {
          Text(verbatim: ActivityNumberFormat.format(pan.units))
            .typeStyle(.body.weight(.semibold))
            .foregroundStyle(Color(.background))
            .frame(width: PanLayout.weight.width, height: PanLayout.weight.height)
            .background(.vizHighlight, in: .rect(cornerRadius: 6, style: .continuous))
            .offset(x: place.x, y: -place.y)
        }
      }
      .offset(x: Self.panPadding, y: plateY)

      if isHeavier {
        Text("Heavier", tableName: "ActivitiesCharts")
          .typeStyle(.body.weight(.semibold))
          .foregroundStyle(.destructiveText)
          .frame(width: Self.plate.width)
          .offset(y: Self.pivot.y + 20)
      }
    }
  }

  private var bag: some View {
    Text(verbatim: unknown)
      .typeStyle(.body.weight(.semibold))
      .foregroundStyle(Color(.background))
      .offset(y: 5)
      .frame(width: PanLayout.bag.width, height: PanLayout.bag.height)
      .background {
        svg(
          "M13 2 H21 L19.5 8 C26 10 33 16 33 26 C33 37 26 43 17 43 C8 43 1 37 1 26 C1 16 8 10 14.5 8 Z"
        )
        .fill(.vizAccent)
      }
  }
}

/// Where everything on a pan sits (main's `balance-layout.ts`): bags side by side, then the blocks in
/// stacks to count. `y` is each one's top, up from the plate.
private struct PanLayout {
  static let bag = CGSize(width: 34, height: 44)
  static let block = 22.0
  static let weight = CGSize(width: 52, height: 30)

  private static let bagStep = bag.width + 2
  private static let blockStep = block + 1
  private static let stacks = [3, 4, 5]
  private static let groupGap = 6.0
  private static let mostBlocks = 12.0

  var bags: [CGPoint] = []
  var blocks: [CGPoint] = []
  var weight: CGPoint?

  init(_ pan: BalanceModel.Pan, width: Double) {
    let count = pan.x == pan.x.rounded() && pan.x > 0 ? Int(pan.x) : 0
    let isBlocks = pan.units == pan.units.rounded() && (0...Self.mostBlocks).contains(pan.units)
    let units = isBlocks ? Int(pan.units) : 0

    func unitsWidth(_ stack: Int) -> Double {
      guard pan.units > 0 else { return 0 }
      return Self.groupGap
        + (isBlocks
          ? (Double(units) / Double(stack)).rounded(.up) * Self.blockStep : Self.weight.width)
    }

    let fitting = Self.stacks.first { Double(count) * Self.bagStep + unitsWidth($0) <= width }
    let stack = fitting ?? Self.stacks[0]
    let room = Int((width - unitsWidth(stack)) / Self.bagStep)
    let columns = max(fitting == nil ? min(count, room) : count, 1)
    let left = count > 0 ? Double(min(columns, count)) * Self.bagStep + Self.groupGap : 0

    bags = (0..<count).map {
      CGPoint(
        x: Double($0 % columns) * Self.bagStep, y: Double($0 / columns + 1) * Self.bag.height)
    }
    blocks = (0..<units).map {
      CGPoint(
        x: left + Double($0 / stack) * Self.blockStep, y: Double($0 % stack + 1) * Self.blockStep)
    }
    if !isBlocks, pan.units > 0 { weight = CGPoint(x: left, y: Self.weight.height) }
  }

  var height: Double {
    (bags + blocks + [weight].compactMap(\.self)).map { Double($0.y) }.max() ?? 0
  }
}

/// The equation only changes on a right move, so the balance stays true.
private struct SymbolicBalance: View {
  let context: ActivityCanvasContext
  let fields: BalanceFields
  let start: BalanceModel.State?

  @ActivityState("reached") private var reached = 0
  @ActivityState("hint") private var hint: String? = nil

  private var isChecked: Bool {
    if case .checked = context.phase { return true }
    return false
  }

  private var steps: [(move: String, equation: String, state: BalanceModel.State?)] {
    fields.steps.map { step in
      let state = BalanceModel.parse(left: step.left, right: step.right, variable: fields.variable)
      let text =
        state.map { equationText($0, symbol: fields.variable) } ?? (
          left: step.left, right: step.right
        )
      return (step.move, "\(text.left) = \(text.right)", state)
    }
  }

  var body: some View {
    let steps = steps
    let reached = min(max(self.reached, 0), steps.count)
    let startText =
      start.map { equationText($0, symbol: fields.variable) } ?? (
        fields.equation.left, fields.equation.right
      )
    let current = reached > 0 ? steps[reached - 1].equation : "\(startText.0) = \(startText.1)"

    Text(verbatim: current)
      .typeStyle(.spokenSentence.weight(.medium).monospacedDigit())
      .frame(maxWidth: .infinity)
      .announcesStatus(current)
      .announcesStatus(hint.map(LessonRichText.spoken))

    if reached < steps.count && !isChecked {
      VStack(spacing: 8) {
        ForEach(
          BalanceModel.moveChoices(
            next: steps[reached].move, wrongMoves: fields.hints.map(\.move), index: reached),
          id: \.self
        ) { move in
          Button {
            pick(move, steps: steps)
          } label: {
            Text(verbatim: move)
          }
          .buttonStyle(ChartsChoiceStyle())
        }
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(
        Text(
          "Pick the next move", tableName: "ActivitiesCharts"))
    }

    if let hint {
      FeedbackLine.notQuite(hint)
        .typeStyle(.body)
    }

  }

  private func pick(
    _ move: String, steps: [(move: String, equation: String, state: BalanceModel.State?)]
  ) {
    guard reached < steps.count else {
      return
    }

    guard move == steps[reached].move else {
      hint = fields.hints.first { $0.move == move }?.hint
      return
    }

    hint = nil
    reached += 1

    if reached == steps.count {
      let answer = steps.last?.state.flatMap(BalanceModel.isolatedValue)
      context.setAnswer(answer.map { .numeric($0) })
    }
  }
}

extension BalanceFields {
  /// Each move of the worked solution with the equation it leaves, written with `symbol`.
  func stepRows(symbol: String) -> [(move: String, equation: String)] {
    steps.map { step in
      let text =
        BalanceModel.parse(left: step.left, right: step.right, variable: variable).map {
          equationText($0, symbol: symbol)
        } ?? (left: step.left, right: step.right)
      return (step.move, "\(text.left) = \(text.right)")
    }
  }
}

/// Main's `BalanceExplain`: every move of the worked solution, with the equation it leaves.
struct BalanceExplain: View {
  let fields: BalanceFields

  var body: some View {
    let start = BalanceModel.parse(
      left: fields.equation.left, right: fields.equation.right, variable: fields.variable)
    let drawsBlocks =
      start.flatMap { start in
        BalanceModel.solve(start).map { BalanceModel.canDrawBlocks(start, solution: $0) }
      } ?? false
    let steps = fields.stepRows(symbol: drawsBlocks ? fields.unknown.symbol : fields.variable)

    BalanceSteps(steps: steps, reached: steps.count)
  }
}

private struct BalanceSteps: View {
  let steps: [(move: String, equation: String)]
  let reached: Int

  var body: some View {
    let visible = Array(steps.prefix(reached + 1))

    VStack(alignment: .leading, spacing: 6) {
      ForEach(Array(visible.enumerated()), id: \.offset) { index, step in
        let isDone = index < reached

        Label {
          isDone
            ? Text(
              "\(step.move): \(step.equation)", tableName: "ActivitiesCharts",
              comment: "A solved step of an equation, like Take 1 off both sides: 2x = 6")
            : Text(verbatim: step.move)
        } icon: {
          Image(systemName: isDone ? "checkmark.circle.fill" : "circle.dashed")
            .foregroundStyle(isDone ? Color.success : .mutedForeground)
        }
        .typeStyle(.note)
        .foregroundStyle(isDone ? Color(.foreground) : .mutedForeground)
      }
    }
  }
}
