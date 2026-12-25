import SwiftUI

/// What a turn draws, from top to bottom.
struct GuideScene: View {
  let blocks: [GuideBlock]
  /// Every scene a press can lead to, when this one keeps their room.
  var later: [[GuideBlock]] = []
  let play: GuidePlay
  let step: LessonStep
  let content: ActivityStepContent
  let taps: GuideTaps

  var body: some View {
    if !blocks.isEmpty {
      VStack(spacing: 12) {
        // A turn's drawings keep their places while it's played.
        ForEach(Array(blocks.enumerated()), id: \.offset) { index, block in
          place(block, later: later.compactMap { $0.indices.contains(index) ? $0[index] : nil })
        }
      }
      .frame(maxWidth: .infinity)
    }
  }

  /// One place in the drawing, as tall as the tallest thing a press can put there, so what's under
  /// it holds still.
  private func place(_ block: GuideBlock, later: [GuideBlock]) -> some View {
    let others = later.reduce(into: [GuideBlock]()) { others, next in
      if next.holdsRoom, next != block, !others.contains(next) { others.append(next) }
    }

    return ZStack(alignment: .top) {
      drawing(block, later: later, taps: taps)
      ForEach(Array(others.enumerated()), id: \.offset) { _, next in
        drawing(next, later: later, taps: GuideTaps())
          .environment(\.holdsRoom, true)
          .hidden()
          .accessibilityHidden(true)
      }
    }
    .frame(maxWidth: .infinity)
  }

  @ViewBuilder
  private func drawing(_ block: GuideBlock, later: [GuideBlock], taps: GuideTaps) -> some View {
    switch block {
    case .amounts(let amounts): GuideAmountsView(amounts: amounts)
    case .code(let code):
      GuideCodeView(
        code: code, later: later.compactMap { if case .code(let code) = $0 { code } else { nil } })
    case .facts(let facts): GuideFactsView(facts: facts)
    case .passage(let passage): GuidePassageView(passage: passage, taps: taps)
    case .picture:
      LessonPictureView(
        image: step.image, alt: step.picture?.alt, isPending: step.imagePending, asks: true,
        hero: !play.isAnsweredInBar)
    case .rows(let rows):
      GuideRowsView(
        rows: rows, later: later.compactMap { if case .rows(let rows) = $0 { rows } else { nil } },
        taps: taps)
    case .screen(let screen): GuideScreenView(screen: screen)
    case .table(let table):
      GuideTableView(
        table: table,
        later: later.compactMap { if case .table(let table) = $0 { table } else { nil } },
        taps: taps)
    case .tool(let tool): GuideToolView(tool: tool, content: content, play: play, taps: taps)
    }
  }
}

extension GuideBlock {
  /// How far down a text or a table its lit part is. The page scrolls to that point of the block: a
  /// text's words aren't a view of their own, and a wide table scrolls sideways by itself.
  var litShare: Double? {
    switch self {
    case .passage(let passage):
      passage.marks.first { $0.state == .now }.map {
        Double($0.start + $0.end) / 2 / Double(max(passage.text.utf16.count, 1))
      }
    case .table(let table):
      [GuidePartState.now, .wrong, .done].lazy
        .compactMap { state in
          table.rows.firstIndex { row in row.contains { $0.state == state } }
        }
        .first
        .map { (Double($0) + 1.5) / Double(table.rows.count + 1) }
    default: nil
    }
  }

  /// A canvas keeps its own size, and two copies of a picture or a sound would load twice.
  fileprivate var holdsRoom: Bool {
    switch self {
    case .picture, .tool: false
    default: true
    }
  }
}

/// Words with the room of everything a press can put in their place.
private struct Room<Words: View>: View {
  var alignment = Alignment.topLeading
  let text: String?
  let later: [String]
  @ViewBuilder let words: (String) -> Words

  var body: some View {
    ZStack(alignment: alignment) {
      if let text { words(text) }
      ForEach(Set(later).subtracting([text].compactMap(\.self)).sorted(), id: \.self) { other in
        words(other).hidden().accessibilityHidden(true)
      }
    }
  }
}

/// Each amount as a bar, against the one they're all compared with.
private struct GuideAmountsView: View {
  @Environment(\.windowHeight) private var windowHeight
  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .caption) private var limitRoom = 80.0

  let amounts: GuideBlock.Amounts

  /// Room over the tallest bar, so the line's own words never sit on it.
  private static let headroom = 1.12

  private var top: Double {
    let tallest = (amounts.bars.map(\.value) + [amounts.limit?.value ?? 0]).max() ?? 0
    return tallest > 0 ? tallest * Self.headroom : 1
  }

  private func money(_ value: Double) -> String {
    ActivityNumberFormat.format(value, unit: amounts.unit)
  }

  var body: some View {
    let height = min(max(windowHeight * 0.3, 136), 240)

    VStack(spacing: 10) {
      ZStack(alignment: .bottom) {
        columns(alignment: .bottom) { bar in
          drawing(bar, height: height)
        }
        .padding(.trailing, trailing)
        .overlay(alignment: .bottom) {
          Rectangle().fill(Color(.foreground).opacity(0.3)).frame(height: 1)
        }

        if let limit = amounts.limit { line(limit, height: height) }
      }
      .frame(height: height, alignment: .bottom)

      columns(alignment: .top) { bar in
        VStack(spacing: 0) {
          Text(verbatim: money(bar.value))
            .typeStyle(.snugReading.weight(.semibold).monospacedDigit())
          LessonRichText(bar.label)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
      }
      .padding(.trailing, trailing)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: spoken))
  }

  /// The line's own words sit past the bars' end.
  private var trailing: CGFloat { amounts.limit == nil || isStacked ? 0 : limitRoom }

  private func columns(
    alignment: VerticalAlignment,
    @ViewBuilder _ column: @escaping (GuideBlock.Amounts.Bar) -> some View
  ) -> some View {
    HStack(alignment: alignment, spacing: 16) {
      ForEach(Array(amounts.bars.enumerated()), id: \.offset) { _, bar in
        column(bar).frame(maxWidth: .infinity)
      }
    }
  }

  private func drawing(_ bar: GuideBlock.Amounts.Bar, height: CGFloat) -> some View {
    let share = { (value: Double) in CGFloat(max(value, 0) / top) * height }
    let shape = UnevenRoundedRectangle(
      topLeadingRadius: Radius.md, topTrailingRadius: Radius.md, style: .continuous)
    // A bar past the line is solid up to it, so what's too much stands apart.
    let solid =
      if let limit = amounts.limit, bar.state == .now { min(bar.value, limit.value) } else {
        bar.value
      }

    return ZStack(alignment: .bottom) {
      UnevenRoundedRectangle(
        topLeadingRadius: solid == bar.value ? Radius.md : 0,
        topTrailingRadius: solid == bar.value ? Radius.md : 0, style: .continuous
      )
      .fill(.vizAccent).frame(height: share(solid))

      if let limit = amounts.limit, bar.state == .now {
        // How far the bar is from the line.
        shape.fill(.highlighter)
          .overlay {
            shape.strokeBorder(.vizHighlight, style: StrokeStyle(lineWidth: 2, dash: [5, 4]))
          }
          .frame(height: share(abs(bar.value - limit.value)))
          .padding(.bottom, share(min(bar.value, limit.value)))
      }
    }
    .frame(maxWidth: 96)
    .guideLit(bar.state == .now)
  }

  private func line(_ limit: GuideBlock.Amounts.Limit, height: CGFloat) -> some View {
    VStack(alignment: .trailing, spacing: 6) {
      Line()
        .stroke(Color(.foreground), style: StrokeStyle(lineWidth: 2, dash: [5, 4]))
        .frame(height: 2)

      VStack(alignment: .trailing, spacing: 0) {
        LessonRichText(limit.label)
          .typeStyle(.meta.weight(.medium))
          .foregroundStyle(.mutedForeground)
        Text(verbatim: money(limit.value))
          .typeStyle(.body.weight(.semibold).monospacedDigit())
      }
      .multilineTextAlignment(.trailing)
      .padding(.horizontal, isStacked ? 6 : 0)
      .background(isStacked ? Color(.background) : .clear)
      .frame(maxWidth: isStacked ? nil : limitRoom - 8, alignment: .trailing)
    }
    // From the line down, so the line itself sits at the limit.
    .alignmentGuide(.bottom) { [rise = CGFloat(max(limit.value, 0) / top) * height] _ in rise + 1 }
    .frame(maxWidth: .infinity, alignment: .trailing)
  }

  private var spoken: String {
    (amounts.bars.map { "\(LessonRichText.spoken($0.label)): \(money($0.value))" }
      + [amounts.limit.map { "\(LessonRichText.spoken($0.label)): \(money($0.value))" }]
      .compactMap(\.self)).joinedSentences()
  }

  private struct Line: Shape {
    func path(in rect: CGRect) -> Path {
      Path {
        $0.move(to: CGPoint(x: rect.minX, y: rect.midY))
        $0.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
      }
    }
  }
}

/// One case as a short record, so two cases differ where the eye can see it.
private struct GuideFactsView: View {
  let facts: GuideBlock.Facts

  var body: some View {
    VStack(spacing: 0) {
      ForEach(Array(facts.facts.enumerated()), id: \.offset) { index, fact in
        if index > 0 { Divider() }
        row(fact)
      }
    }
    .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
    .panel()
  }

  private func row(_ fact: GuideBlock.Facts.Fact) -> some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .firstTextBaseline, spacing: 16) {
        label(fact).fixedSize()
        Spacer(minLength: 0)
        value(fact).fixedSize()
      }
      VStack(alignment: .leading, spacing: 2) {
        label(fact)
        value(fact).frame(maxWidth: .infinity, alignment: .trailing)
      }
    }
    .typeStyle(.lessonText)
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background { fact.state.tint }
    .opacity(fact.state == .dim ? 0.5 : 1)
    .accessibilityElement(children: .combine)
    .guideLit(fact.state == .now)
  }

  private func label(_ fact: GuideBlock.Facts.Fact) -> some View {
    LessonRichText(fact.label)
      .foregroundStyle(fact.state == .plain ? .mutedForeground : Color(.foreground))
  }

  @ViewBuilder
  private func value(_ fact: GuideBlock.Facts.Fact) -> some View {
    // The text font has no marks like these, and the one that does writes them by hand.
    if let symbol = ["✓": "checkmark", "✗": "xmark"][fact.value] {
      Image(systemName: symbol)
        .imageScale(.small)
        .fontWeight(.semibold)
        .accessibilityLabel(Text(verbatim: fact.value))
    } else {
      LessonRichText(fact.value).typeWeight(.semibold).multilineTextAlignment(.trailing)
    }
  }
}

extension ShapeStyle where Self == Color {
  /// What to look at, on the highlighter that lessons mark their new terms with.
  fileprivate static var highlighter: Color { .warning.opacity(0.25) }
}

extension GuidePartState {
  /// Behind a part that isn't pressed.
  fileprivate var tint: Color {
    switch self {
    case .done: .vizAccentSoft
    case .now: .highlighter
    case .wrong: Color.destructive.opacity(0.09)
    case .dim, .plain: .clear
    }
  }

  /// What VoiceOver adds to the part that was looked for, which shows as a color.
  static var found: Text {
    Text(
      "Correct", tableName: "Player",
      comment: "[word-status] VoiceOver: a checked word in its right place")
  }

  /// What VoiceOver adds to a part whose state shows as a color.
  var verdict: Text {
    self == .wrong ? Text("Incorrect", tableName: "Player") : Text(verbatim: "")
  }
}

/// Up to this many characters a text is the whole drawing, such as an equation, and is drawn large.
private let shortText = 48

/// Things one after another: a sequence being put together, a line of reasoning, lines to choose
/// from. A row alone is what the turn is about: a word to match, a problem to solve.
private struct GuideRowsView: View {
  @ScaledMetric(relativeTo: .body) private var iconRoom = 24.0

  let rows: GuideBlock.Rows
  let later: [GuideBlock.Rows]
  let taps: GuideTaps

  var body: some View {
    if rows.join == .none, rows.rows.count == 1, later.allSatisfy({ $0.rows.count <= 1 }),
      let text = rows.rows[0].text
    {
      LessonRichText(text)
        .typeStyle(text.utf16.count <= shortText ? .spokenSentence : .lessonText)
        .frame(maxWidth: .infinity, alignment: .leading)
    } else {
      VStack(spacing: 8) {
        ForEach(Array(rows.rows.enumerated()), id: \.element.id) { index, row in
          if rows.join == .arrow, index > 0 {
            Image(systemName: "arrow.down")
              .imageScale(.small)
              .foregroundStyle(.mutedForeground)
              .accessibilityHidden(true)
          }
          pressable(row, number: rows.join == .number ? index + 1 : nil)
        }
      }
    }
  }

  @ViewBuilder
  private func pressable(_ row: GuideBlock.Rows.Row, number: Int?) -> some View {
    let canTap = taps.canTap(row.id)
    let state = taps.shown(row.id, row.state)
    let face = face(row, state: state, number: number)

    if canTap {
      Button {
        taps.press(row.id)
      } label: {
        face
      }
      .buttonStyle(GuidePartStyle(state: state))
      .nudged(taps.isNudged)
      .accessibilityValue(state.verdict)
    } else {
      // The one found this turn. A row core sends as settled was there from the start.
      let isFound = taps.found.contains(row.id)

      face
        .foregroundStyle(isFound ? Color.vizAccentText : Color(.foreground))
        // Found is the news, even when what was looked for is a mistake.
        .guideFrame(state: isFound ? .done : state, fill: isFound ? .vizAccentSoft : .clear)
        .opacity(state == .dim ? 0.5 : 1)
        .accessibilityElement(children: .combine)
        .accessibilityValue(isFound ? GuidePartState.found : state.verdict)
        .guideLit(row.state == .now)
    }
  }

  private func face(_ row: GuideBlock.Rows.Row, state: GuidePartState, number: Int?) -> some View {
    HStack(spacing: 12) {
      if let number {
        Text(number, format: .number)
          .typeStyle(.body.weight(.semibold).monospacedDigit())
          .foregroundStyle(row.state == .now ? Color.vizAccentText : Color(.foreground))
          .frame(minWidth: 24, minHeight: 24)
          .background(row.state == .now ? Color.vizAccentSoft : .muted, in: .capsule)
      }
      if let symbol = ProcessIcons.symbol(for: row.icon) {
        Image(systemName: symbol)
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)
          // Symbols differ in width, and the words beside them line up.
          .frame(width: iconRoom)
      }
      VStack(alignment: .leading, spacing: 2) {
        Room(
          text: row.text,
          later: later.compactMap { $0.rows.first { $0.id == row.id }?.text }
        ) { LessonRichText($0).typeStyle(.snugReading) }
        if let note = row.note {
          LessonRichText(note).typeStyle(.body).foregroundStyle(.mutedForeground)
        }
      }
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.horizontal, 14)
    .padding(.vertical, 12)
    .frame(minHeight: 52)
  }
}

extension View {
  /// The box a part of a drawing sits in, its line in what the part's state says. One that can be
  /// pressed has the strongest line on the screen.
  fileprivate func guideFrame(
    state: GuidePartState, fill: Color = .clear, isPressable: Bool = false
  ) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
    let line: Color =
      switch state {
      case .wrong: .destructive
      case .now: .vizAccent
      default: isPressable ? Color(.foreground).opacity(0.7) : .border
      }

    return
      background(state == .wrong ? Color.destructive.opacity(0.09) : fill, in: shape)
      .background(.card, in: shape)
      .overlay {
        shape.strokeBorder(line, lineWidth: isPressable || line != .border ? 1.5 : 1)
          .allowsHitTesting(false)
      }
      .contentShape(shape)
  }
}

private struct GuidePartStyle: ButtonStyle {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  let state: GuidePartState

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .foregroundStyle(Color(.foreground))
      .guideFrame(state: state, isPressable: true)
      .opacity(configuration.isPressed && reduceMotion ? 0.8 : 1)
      .scaleEffect(configuration.isPressed && !reduceMotion ? 0.98 : 1)
      .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
  }
}

/// A small table. The whole of it, or one of its columns, can be the thing to press.
private struct GuideTableView: View {
  let table: GuideBlock.Table
  let later: [GuideBlock.Table]
  let taps: GuideTaps

  /// More columns than this need smaller words to fit a phone.
  private static let roomyColumns = 3
  private static let edge: CGFloat = 10
  /// Between a cell's line and the box that marks it.
  private static let inset: CGFloat = 4

  private var isSmall: Bool { table.isCode || table.columns.count > Self.roomyColumns }

  var body: some View {
    let state = taps.shown(table.id, table.state)

    if taps.canTap(table.id) {
      Button {
        taps.press(table.id)
      } label: {
        board
      }
      .buttonStyle(GuidePartStyle(state: state))
      .nudged(taps.isNudged)
      .accessibilityValue(state.verdict)
    } else {
      board.guideFrame(state: state == .done ? .now : state)
        .guideLit(GuideBlock.table(table).litShare != nil, as: GuideLit.block)
    }
  }

  private var board: some View {
    VStack(alignment: .leading, spacing: 0) {
      if let title = table.title {
        words(title)
          .typeStyle(.body.weight(.semibold))
          .padding(.horizontal, Self.edge)
          .padding(.top, Self.edge)
          .frame(maxWidth: .infinity, alignment: .leading)
          .background { Color.muted }
      }

      TableScroll(columns: table.columns.count) { cells }
    }
    .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
  }

  private var cells: some View {
    Grid(alignment: .topLeading, horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow(alignment: .bottom) {
        ForEach(Array(table.columns.enumerated()), id: \.element.id) { index, column in
          heading(column, at: index).tableHeader()
        }
      }
      ForEach(Array(table.rows.enumerated()), id: \.offset) { _, row in
        Divider()

        GridRow {
          ForEach(Array(row.enumerated()), id: \.element.id) { index, cell in
            self.cell(cell, at: index)
          }
        }
      }
    }
    // Each row as tall as its own longest cell, which the row's other cells then fill.
    .fixedSize(horizontal: false, vertical: true)
    .tableHeaderBand()
    .overlayPreferenceValue(GuideColumnBounds.self) { bounds in
      GeometryReader { place in
        ForEach(table.columns) { column in
          if let parts = bounds[column.id]?.map({ place[$0] }), let first = parts.first {
            mark(column, in: parts.dropFirst().reduce(first) { $0.union($1) })
          }
        }
      }
    }
  }

  /// A column that's pressed, or that a press marked, takes a line around all its cells.
  @ViewBuilder
  private func mark(_ column: GuideBlock.Table.Column, in rect: CGRect) -> some View {
    let state = taps.shown(column.id, column.state)
    let shape = RoundedRectangle(cornerRadius: Radius.md, style: .continuous)

    if taps.canTap(column.id) {
      Button {
        taps.press(column.id)
      } label: {
        shape.strokeBorder(
          state == .wrong ? Color.destructive : Color(.foreground).opacity(0.7), lineWidth: 1.5
        )
        .contentShape(shape)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(Text(verbatim: plain(column.text)))
      .accessibilityValue(state.verdict)
      .frame(width: rect.width, height: rect.height)
      .position(x: rect.midX, y: rect.midY)
    } else if state == .now || state == .done || state == .wrong {
      shape.strokeBorder(state == .wrong ? Color.destructive : .vizAccent, lineWidth: 1.5)
        .frame(width: rect.width, height: rect.height)
        .position(x: rect.midX, y: rect.midY)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
  }

  private func alignment(at index: Int) -> Alignment {
    let isNumbers =
      index > 0 && !table.rows.isEmpty
      && table.rows.allSatisfy { !$0.indices.contains(index) || $0[index].isNumber }
    return isNumbers ? .topTrailing : .topLeading
  }

  private func heading(_ column: GuideBlock.Table.Column, at index: Int) -> some View {
    words(column.text)
      .typeStyle(
        table.isCode
          ? TypeStyle.meta.monospaced()
          : (isSmall ? TypeStyle.body : .snugReading).weight(.semibold)
      )
      .foregroundStyle(table.isCode ? .mutedForeground : Color(.foreground))
      .fixedSize(horizontal: false, vertical: true)
      .padding(Self.edge)
      .frame(maxWidth: .infinity, alignment: alignment(at: index))
      .accessibilityHidden(!table.rows.isEmpty)
      .anchorPreference(key: GuideColumnBounds.self, value: .bounds) { [column.id: [$0]] }
  }

  private func cell(_ cell: GuideBlock.Table.Cell, at index: Int) -> some View {
    let given = taps.shown(cell.id, cell.state)
    // A space still to fill has nothing to mark but that it's the one asked.
    let state = cell.text == nil && given != .now ? .plain : given
    let shape = RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
    let column = table.columns.indices.contains(index) ? table.columns[index] : nil

    return Room(
      alignment: alignment(at: index), text: cell.text,
      later: later.compactMap { $0.rows.joined().first { $0.id == cell.id }?.text },
      words: words
    )
    .typeStyle((isSmall ? .body : TypeStyle.snugReading).monospacedDigit())
    .typeWeight(state == .done ? .medium : .regular)
    .foregroundStyle(state == .done ? Color.vizAccentText : Color(.foreground))
    .fixedSize(horizontal: false, vertical: true)
    .padding(.horizontal, Self.edge - Self.inset)
    .padding(.vertical, 8)
    .frame(
      maxWidth: .infinity, minHeight: 36, maxHeight: .infinity, alignment: alignment(at: index)
    )
    .background(state == .now ? .clear : state.tint, in: shape)
    .overlay {
      if state == .now || state == .wrong {
        shape.strokeBorder(state == .wrong ? Color.destructive : .vizAccent, lineWidth: 1.5)
      }
    }
    .opacity(state == .dim ? 0.5 : 1)
    .padding(Self.inset)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        verbatim: [column?.text, cell.text].compactMap { $0.map(plain) }.filter { !$0.isEmpty }
          .joined(separator: ": "))
    )
    .accessibilityValue(state.verdict)
    .anchorPreference(key: GuideColumnBounds.self, value: .bounds) { bounds in
      column.map { [$0.id: [bounds]] } ?? [:]
    }
    .guideLit(cell.state == .now)
  }

  @ViewBuilder
  private func words(_ text: String) -> some View {
    if table.isCode { Text(verbatim: text) } else { LessonRichText(text) }
  }

  private func plain(_ text: String) -> String {
    table.isCode ? text : LessonRichText.spoken(text)
  }
}

private struct GuideColumnBounds: PreferenceKey {
  static let defaultValue: [String: [Anchor<CGRect>]] = [:]

  static func reduce(
    value: inout [String: [Anchor<CGRect>]], nextValue: () -> [String: [Anchor<CGRect>]]
  ) {
    value.merge(nextValue()) { $0 + $1 }
  }
}

/// A program, a query or a pattern, with the part the learner fills.
private struct GuideCodeView: View {
  /// The least room for what goes in a line, in characters.
  private static let gapRoom = 7

  let code: GuideBlock.Code
  let later: [GuideBlock.Code]

  var body: some View {
    let lines = code.lines.enumerated().map { tokens($1, at: $0) }
    let deepest = lines.map { CodeLineText($0).indent }.max() ?? 0

    VStack(alignment: .leading, spacing: 8) {
      VStack(alignment: .leading, spacing: 2) {
        if let label = code.label {
          Text(verbatim: label)
            .typeStyle(.meta.weight(.medium))
            .foregroundStyle(.mutedForeground)
        }

        if lines.count == 1 {
          // One line has nothing to count, so it's set larger and has no number.
          Text(CodeLineText(lines[0]).drawn(breaks: true))
            .typeStyle(.lessonText.monospaced())
            .environment(\.layoutDirection, .leftToRight)
            .accessibilityLabel(Text(verbatim: spoken(code.lines[0])))
        } else {
          CodeFrame {
            ForEach(Array(zip(code.lines, lines).enumerated()), id: \.offset) { index, line in
              CodeLine(
                number: index + 1, digits: String(lines.count).count,
                tone: line.0.state == .now ? .editable : .plain,
                spoken: SpokenCode.line(spoken(line.0), number: index + 1)
              ) {
                CodeText(tokens: line.1, deepest: deepest)
              }
              .opacity(line.0.state == .dim ? 0.55 : 1)
              .guideLit(line.0.state == .now)
            }
          }
        }
      }

      if !code.values.isEmpty { values }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 14)
    .padding(.vertical, 12)
    .activityBox()
  }

  private func tokens(_ line: GuideBlock.Code.Line, at index: Int) -> [CodeHighlight.Token] {
    func highlighted(_ text: String) -> [CodeHighlight.Token] {
      text.isEmpty ? [] : CodeHighlight.lines(of: text, language: code.language).first ?? []
    }
    func blank(_ count: Int) -> [CodeHighlight.Token] {
      count > 0
        ? [CodeHighlight.Token(kind: .plain, text: String(repeating: "\u{a0}", count: count))] : []
    }

    guard let gap = line.gap else { return highlighted(line.text) }
    let cut = String.Index(utf16Offset: min(gap.at, line.text.utf16.count), in: line.text)
    // As wide as the longest that can go there, so the line holds still when it does.
    let longest =
      later.compactMap { $0.lines.indices.contains(index) ? $0.lines[index].gap?.text?.count : nil }
      .max() ?? 0
    let rest = highlighted(String(line.text[cut...]))
    let spare = max(longest, Self.gapRoom) - (gap.text?.count ?? 0)
    // Nothing after it can move at a line's end, where the last spaces would lose their underline.
    let room = rest.isEmpty && gap.text != nil ? 0 : spare
    var filled = blank(room / 2) + (gap.text.map(highlighted) ?? []) + blank(room - room / 2)
    for index in filled.indices {
      filled[index].gap = line.state == .wrong ? .wrong : gap.text == nil ? .open : .filled
    }
    return highlighted(String(line.text[..<cut])) + filled + rest
  }

  private func spoken(_ line: GuideBlock.Code.Line) -> String {
    guard let gap = line.gap else { return line.text }
    let cut = String.Index(utf16Offset: min(gap.at, line.text.utf16.count), in: line.text)
    return line.text[..<cut] + (gap.text ?? "…") + line.text[cut...]
  }

  /// What each name holds now, under the program that sets it.
  private var values: some View {
    FlowLayout(spacing: 8) {
      ForEach(code.values, id: \.name) { value in
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Text(verbatim: value.name).typeStyle(.code)
          Text(verbatim: value.value ?? "…").typeStyle(.body.weight(.semibold))
        }
        .foregroundStyle(value.state == .now ? Color.vizAccentText : Color(.foreground))
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .background(
          value.state == .now ? Color.vizAccentSoft : .muted,
          in: .rect(cornerRadius: Radius.md, style: .continuous)
        )
        .accessibilityElement(children: .combine)
      }
    }
  }
}

/// What the person using a program sees, apart from its code.
private struct GuideScreenView: View {
  let screen: GuideBlock.Screen

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let label = screen.label {
        Text(verbatim: label).typeStyle(.meta.weight(.medium)).foregroundStyle(.mutedForeground)
      }
      VStack(alignment: .leading, spacing: 4) {
        ForEach(Array(screen.lines.enumerated()), id: \.offset) { _, line in
          Text(verbatim: line.isEmpty ? " " : line).typeStyle(.reading)
        }
      }
    }
    .padding(.horizontal, 14)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, minHeight: 108, alignment: .topLeading)
    .background(.muted, in: .rect(cornerRadius: Radius.xl, style: .continuous))
    .accessibilityElement(children: .combine)
    .announcesStatus(screen.lines.joined(separator: "\n"))
  }
}

/// A text to read, with the parts that can be pressed underlined as links are.
private struct GuidePassageView: View {
  let passage: GuideBlock.Passage
  let taps: GuideTaps

  var body: some View {
    let by = [passage.title, passage.author].compactMap(\.self).joined(separator: " · ")
    let isMarking = taps.isLive || !taps.found.isEmpty
    let isShort = passage.text.utf16.count <= shortText

    VStack(alignment: .leading, spacing: 4) {
      if !by.isEmpty {
        Text(verbatim: by).typeStyle(.body.weight(.medium)).foregroundStyle(.mutedForeground)
      }
      TappableText(pieces: pieces)
        .typeStyle(isShort ? shortStyle(isMarking) : isMarking ? .markedPassage : .lessonText)
    }
    .padding(.leading, 14)
    .frame(maxWidth: .infinity, alignment: .leading)
    .overlay(alignment: .leading) { Rectangle().fill(.vizAccent).frame(width: 3) }
    .guideLit(GuideBlock.passage(passage).litShare != nil, as: GuideLit.block)
  }

  /// Words to press need room between their lines.
  private func shortStyle(_ isMarking: Bool) -> TypeStyle {
    var style = TypeStyle.spokenSentence
    if isMarking { style.lineHeight = 1.5 }
    return style
  }

  private var pieces: [TappableText.Piece] {
    let text = passage.text
    let place = { (offset: Int) in
      String.Index(utf16Offset: min(max(offset, 0), text.utf16.count), in: text)
    }
    var pieces: [TappableText.Piece] = []
    var end = text.startIndex

    for mark in passage.marks.sorted(by: { $0.start < $1.start }) {
      let start = max(place(mark.start), end)
      let stop = max(place(mark.end), start)
      if start > end { pieces.append(.init(text: AttributedString(text[end..<start]))) }
      pieces.append(piece(mark, String(text[start..<stop])))
      end = stop
    }

    if end < text.endIndex { pieces.append(.init(text: AttributedString(text[end...]))) }
    return pieces
  }

  private func piece(_ mark: GuideBlock.Passage.Mark, _ words: String) -> TappableText.Piece {
    let state = taps.shown(mark.id, mark.state)
    var text = AttributedString(words)

    switch state {
    case .done:
      text.swiftUI.backgroundColor = .vizAccentSoft
      text.swiftUI.foregroundColor = .vizAccentText
    case .now: text.swiftUI.backgroundColor = .highlighter
    case .wrong:
      text.swiftUI.backgroundColor = Color.destructive.opacity(0.15)
      text.swiftUI.strikethroughStyle = Text.LineStyle(pattern: .solid, color: .destructive)
    case .dim: text.swiftUI.foregroundColor = Color(.foreground).opacity(0.5)
    case .plain: break
    }

    guard taps.canTap(mark.id) else { return .init(text: text) }
    if state != .wrong {
      text.swiftUI.underlineStyle = Text.LineStyle(
        pattern: .solid, color: Color(.foreground).opacity(0.6))
    }
    let name = taps.places.first { $0.id == mark.id }.map { LessonRichText.spoken($0.text) }
    return .init(
      text: text,
      press: .init(label: Text(verbatim: name ?? words), value: state.verdict) {
        taps.press(mark.id)
      })
  }
}
