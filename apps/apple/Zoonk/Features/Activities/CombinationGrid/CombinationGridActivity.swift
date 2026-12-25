import SwiftUI

extension ActivityRenderer {
  static let combinationGrid = ActivityRenderer(
    template: "combinationGrid",
    expected: {
      .grid(CombinationGrid.cells($0))
    },
    question: { fields, work in
      guard CombinationGrid.isFillable(fields) else { return .ready }
      guard let fill: [String?] = work.value("fill"), !fill.contains(nil) else { return .filling }
      let active: Int? = work.value("activeCell")
      return active == nil ? .filled : .editing
    },
    canvas: { context, fields in
      CombinationGridCanvas(fields: fields, context: context)
    })
}

private struct CombinationGridCanvas: View {
  let fields: CombinationGridFields
  let context: ActivityCanvasContext

  @ActivityState private var fill: [String?]
  @ActivityState private var activeCell: Int?
  @Environment(\.hasHardwareKeyboard) private var hasKeyboard
  @State private var paletteWidth: CGFloat = 0

  init(fields: CombinationGridFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context

    let right = CombinationGrid.cells(fields)
    let isReadOnly = context.phase == .explore || !CombinationGrid.isFillable(fields)
    let answered = context.answer?.cells.flatMap { $0.count == right.count ? $0 : nil }
    let fill: [String?] = isReadOnly ? right : answered ?? Array(repeating: nil, count: right.count)
    _fill = ActivityState(wrappedValue: fill, "fill", accepts: { $0.count == right.count })
    _activeCell = ActivityState(
      wrappedValue: CombinationGrid.nextEmpty(fill, after: nil), "activeCell")
  }

  private var right: [String] { CombinationGrid.cells(fields) }
  private var isReadOnly: Bool { context.phase == .explore || !CombinationGrid.isFillable(fields) }
  private var isLocked: Bool { context.phase.isChecked || isReadOnly }
  private var output: String? { CombinationGrid.output(fields, check: context.check) }
  private var isAllele: Bool { fields.rule == .alleles }
  private var isCompact: Bool { fields.columns.values.count > 3 }

  /// Cells the check's question counts, marked once checked (none for a filled-in grid, which is
  /// graded cell by cell).
  private var counted: Set<Int> {
    guard context.phase.isChecked, let output, !isInteraction else {
      return []
    }

    return Set(right.indices.filter { CombinationGrid.cellMatches(right[$0], output: output) })
  }

  private var isInteraction: Bool {
    if case .interaction = context.check { true } else { false }
  }

  var body: some View {
    let caption = caption(checked: context.phase.isChecked)

    VStack(alignment: .leading, spacing: 16) {
      board
        .accessibilityValue(caption.map { Text(verbatim: $0) } ?? Text(verbatim: ""))

      if !isReadOnly, let activeCell {
        palette(activeCell)
          .accessibilityHidden(context.phase.isChecked)
      }
    }
    .announcesStatus(caption)
  }

  private var board: some View {
    let columns = fields.columns.values
    let lit = isLocked ? nil : activeCell

    return Grid(horizontalSpacing: 8, verticalSpacing: 8) {
      GridRow {
        Color.clear.gridCellUnsizedAxes([.horizontal, .vertical])
        Text(fields.columns.label)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
          .multilineTextAlignment(.center)
          .frame(maxWidth: .infinity)
          .gridCellColumns(columns.count)
      }

      GridRow {
        Text(fields.rows.label)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
          .multilineTextAlignment(.center)
          .lineLimit(2)
          .minimumScaleFactor(0.7)
          .frame(maxWidth: .infinity)
        ForEach(Array(columns.enumerated()), id: \.offset) { index, value in
          header(value, isLit: lit.map { $0 % columns.count == index } ?? false)
        }
      }

      ForEach(Array(fields.rows.values.enumerated()), id: \.offset) { rowIndex, rowValue in
        GridRow {
          header(rowValue, isLit: lit.map { $0 / columns.count == rowIndex } ?? false)
          ForEach(columns.indices, id: \.self) { columnIndex in
            cell(
              rowIndex * columns.count + columnIndex, row: rowValue, column: columns[columnIndex])
          }
        }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(description)
  }

  private func header(_ value: String, isLit: Bool) -> some View {
    GridCellValue(
      value: value, isAllele: isAllele,
      style: isAllele ? .section : isCompact ? .body : .wideAnswer
    )
    .foregroundStyle(!isAllele && !isLit ? Color.mutedForeground : Color(.foreground))
    .underline(isLit, color: .vizAccent)
    .lineLimit(1)
    .minimumScaleFactor(0.5)
    .frame(maxWidth: .infinity, minHeight: 44)
    .accessibilityHidden(true)
  }

  /// Checked, a square shows its right value, with a wrong answer struck under it, as main's does.
  /// Every square holds a filled one's room and that struck line's, so filling or checking it
  /// moves nothing at any text size.
  private func cell(_ index: Int, row: String, column: String) -> some View {
    let learner = isReadOnly ? nil : fill[index]
    let shown = context.phase.isChecked ? right[index] : fill[index]
    let isWrong =
      context.phase.isChecked && learner.map { !CombinationGrid.same($0, right[index]) } ?? false
    let isRight = context.phase.isChecked && learner != nil && !isWrong
    let sample = CombinationGrid.options(fields).first ?? right[index]
    let isActive = !isLocked && activeCell == index
    let shape = RoundedRectangle(
      cornerRadius: isCompact ? Radius.lg : Radius.xl, style: .continuous)
    let line: (color: Color, width: CGFloat, dash: [CGFloat]) =
      if isActive {
        (.vizAccent, 2, [])
      } else if isWrong {
        (Color.destructive.opacity(0.6), 1, [])
      } else if isRight {
        (Color.success.opacity(0.6), 1, [])
      } else {
        (.border, 1, shown == nil && !isLocked ? [4, 3] : [])
      }
    let tint: Color =
      if isActive {
        .vizAccentSoft
      } else if counted.contains(index) {
        Color.success.opacity(0.1)
      } else if isWrong {
        Color.destructive.opacity(0.05)
      } else {
        .boxBackground
      }

    let square = VStack(spacing: 2) {
      GridCellValue(
        value: shown ?? sample, isAllele: isAllele,
        style: isCompact ? .body : .wideAnswer
      )
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      .opacity(shown == nil ? 0 : 1)
      if let traits = fields.traits {
        GridTrait(traits: traits, value: shown ?? sample)
          .opacity(shown == nil ? 0 : 1)
      }
      if !isReadOnly {
        Text(learner ?? sample)
          .strikethrough()
          .typeStyle(.meta)
          .foregroundStyle(.destructiveText)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
          .opacity(isWrong ? 1 : 0)
      }
    }
    .padding(.horizontal, 4)
    .padding(.vertical, isCompact ? 4 : 8)
    .frame(maxWidth: .infinity, minHeight: isCompact ? 44 : 72)
    .background(tint, in: shape)
    .overlay {
      shape.strokeBorder(line.color, style: StrokeStyle(lineWidth: line.width, dash: line.dash))
    }
    .contentShape(shape)
    return Group {
      if isLocked {
        square.accessibilityElement(children: .ignore)
      } else {
        Button {
          activeCell = index
        } label: {
          square
        }
        .buttonStyle(.plain)
      }
    }
    .accessibilityLabel(
      cellLabel(index, row: row, column: column, shown: shown, wrong: isWrong ? learner : nil)
    )
    .accessibilityValue(
      context.phase.isChecked && learner != nil
        ? (isWrong ? ActivityTileMark.wrong : ActivityTileMark.right).verdict ?? Text(verbatim: "")
        : Text(verbatim: "")
    )
    .accessibilityAddTraits(isActive ? .isSelected : [])
  }

  private func cellLabel(
    _ index: Int, row: String, column: String, shown: String?, wrong learner: String?
  ) -> Text {
    guard let shown else {
      return Text(
        "Square \(index + 1), \(row) and \(column): empty", tableName: "Activities",
        comment: "VoiceOver: an empty square of a grid, with its row and column values")
    }

    if let learner {
      return Text(
        "Square \(index + 1), \(row) and \(column): \(shown). Your answer: \(learner)",
        tableName: "Activities",
        comment:
          "VoiceOver after the check: a square the learner filled wrong, its row and column values, the right value, then the learner's"
      )
    }

    return Text(
      "Square \(index + 1), \(row) and \(column): \(shown)", tableName: "Activities",
      comment: "VoiceOver: a filled square of a grid, its row and column values, then its value")
  }

  private var description: Text {
    let rows = fields.rows.values.joined(separator: ", ")
    let columns = fields.columns.values.joined(separator: ", ")

    switch fields.rule {
    case .alleles:
      return Text(
        "A Punnett square for \(fields.title): \(fields.rows.label) (\(fields.rows.values.joined())) down the side, \(fields.columns.label) (\(fields.columns.values.joined())) across the top.",
        tableName: "Activities")
    case .sum:
      return Text(
        "\(fields.title): \(fields.rows.label) (\(rows)) down the side, \(fields.columns.label) (\(columns)) across the top, each square their sum.",
        tableName: "Activities")
    case .product:
      return Text(
        "\(fields.title): \(fields.rows.label) (\(rows)) down the side, \(fields.columns.label) (\(columns)) across the top, each square their product.",
        tableName: "Activities")
    }
  }

  private func countCaption(output: String) -> String {
    let count = right.filter { CombinationGrid.cellMatches($0, output: output) }.count
    let what =
      fields.traits.map { traits in
        output == "dominant" ? traits.dominant : output == "recessive" ? traits.recessive : output
      } ?? output

    return String(
      localized: "Squares showing \(what): \(count) of \(fill.count)", table: "Activities",
      locale: .appLanguage,
      comment:
        "How many squares of the grid show one result, such as \"Squares showing 7: 6 of 36\". {what} is that result."
    )
  }

  /// What the caption says before the check or after it.
  private func caption(checked: Bool) -> String? {
    let total = fill.count

    if checked, let output, !isInteraction {
      return countCaption(output: output)
    }

    if isReadOnly {
      return nil
    }

    if checked {
      let rightCount = fill.indices.filter { index in
        fill[index].map { CombinationGrid.same($0, right[index]) } ?? false
      }.count
      return String(
        localized: "\(rightCount) of \(total) squares right", table: "Activities",
        locale: .appLanguage,
        comment: "After the check: how many squares of a grid the learner filled right")
    }

    guard let traits = fields.traits else {
      return String(
        localized: "\(fill.compactMap(\.self).count) of \(total) squares filled",
        table: "Activities", locale: .appLanguage,
        comment: "How many squares of a grid the learner filled")
    }

    let filled = fill.compactMap(\.self)
    let dominant = filled.filter(CombinationGrid.isDominant).count

    return String(
      localized:
        "\(traits.dominant): \(dominant) of \(total)\u{00A0}· \(traits.recessive): \(filled.count - dominant) of \(total)",
      table: "Activities", locale: .appLanguage,
      comment: "The tally of each trait under a Punnett square")
  }

  private func palette(_ activeCell: Int) -> some View {
    let options = CombinationGrid.options(fields)
    let minimum: CGFloat = isAllele ? 68 : 56
    let count = max(1, min(options.count, Int((paletteWidth + 8) / (minimum + 8))))

    return VStack(alignment: .leading, spacing: 8) {
      Text(
        "What goes in the highlighted square?", tableName: "Activities",
        comment: "Above the values to put in a grid's highlighted square"
      )
      .activityCheckQuestion()
      .opacity(context.phase.isChecked ? 0 : 1)

      let columns = fields.columns.values
      let row = fields.rows.values[activeCell / columns.count]
      let column = columns[activeCell % columns.count]
      let symbol = fields.rule == .sum ? "+" : "×"
      Text(verbatim: "\(row) \(symbol) \(column)")
        .typeStyle(.reading.weight(.semibold))
        .opacity(context.phase.isChecked ? 0 : 1)

      LazyVGrid(
        columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: count), spacing: 8
      ) {
        ForEach(Array(options.enumerated()), id: \.element) { index, option in
          Button {
            pick(option)
          } label: {
            VStack(spacing: 2) {
              GridCellValue(value: option, isAllele: isAllele, style: .reading)
              if let traits = fields.traits {
                GridTrait(traits: traits, value: option)
              }
              if hasKeyboard && index < 10 {
                KeyMarker(number: (index + 1) % 10).opacity(context.phase.isChecked ? 0 : 1)
              }
            }
            .padding(.vertical, 4)
            .frame(maxWidth: .infinity, minHeight: 56)
            .activityBox()
            .contentShape(.rect)
          }
          .buttonStyle(.plain)
          .modifier(PickKey(index: index))
        }
      }
      .onGeometryChange(for: CGFloat.self) {
        $0.size.width
      } action: {
        paletteWidth = $0
      }
      .disabled(context.phase.isChecked)
      .opacity(context.phase.isChecked ? 0.6 : 1)
    }
  }

  private func pick(_ value: String) {
    guard !context.phase.isChecked, let activeCell, fill.indices.contains(activeCell) else {
      return
    }

    fill[activeCell] = value
    self.activeCell = CombinationGrid.nextEmpty(fill, after: activeCell)

    switch context.check {
    case .numeric:
      context.setAnswer(
        output.flatMap { CombinationGrid.share(fill, output: $0) }.map(ActivityAnswer.numeric))
    case .interaction:
      let cells = fill.compactMap(\.self)
      context.setAnswer(cells.count == fill.count ? .grid(cells) : nil)
    default:
      break
    }
  }
}

private struct GridCellValue: View {
  let value: String
  let isAllele: Bool
  let style: TypeStyle

  var body: some View {
    Text(attributed)
      .typeStyle(style.weight(.semibold).monospacedDigit())
      .tracking(0.4)
  }

  private var attributed: AttributedString {
    var text = AttributedString(value)

    guard isAllele else {
      return text
    }

    for index in text.characters.indices where text.characters[index].isUppercase {
      text[index..<text.characters.index(after: index)].foregroundColor = .vizAccent
    }

    return text
  }
}

private struct GridTrait: View {
  let traits: CombinationGridFields.Traits
  let value: String

  var body: some View {
    let isDominant = CombinationGrid.isDominant(value)

    HStack(spacing: 4) {
      Circle()
        .fill(isDominant ? Color(.foreground) : .clear)
        .overlay {
          if !isDominant {
            Circle().strokeBorder(Color.mutedForeground, lineWidth: 1)
          }
        }
        .frame(width: 8, height: 8)
        .accessibilityHidden(true)

      Text(isDominant ? traits.dominant : traits.recessive)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
  }
}
