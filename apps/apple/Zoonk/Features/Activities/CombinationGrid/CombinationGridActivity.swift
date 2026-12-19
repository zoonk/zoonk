import SwiftUI

extension ActivityRenderer {
  static let combinationGrid = ActivityRenderer(
    template: "combinationGrid",
    expected: {
      .grid(CombinationGrid.cells($0))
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
  @ScaledMetric(relativeTo: .body) private var cellSize = 56.0
  @Environment(\.hasHardwareKeyboard) private var hasKeyboard
  @ScaledMetric(relativeTo: .body) private var optionWidth = 68.0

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
  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }
  private var isLocked: Bool { isChecked || isReadOnly }
  private var output: String? { CombinationGrid.output(fields, check: context.check) }

  /// Cells the check's question counts, marked once checked (none for a filled-in grid, which is
  /// graded cell by cell).
  private var counted: Set<Int> {
    guard isChecked, let output, !isInteraction else {
      return []
    }

    return Set(right.indices.filter { CombinationGrid.cellMatches(right[$0], output: output) })
  }

  private var isInteraction: Bool {
    if case .interaction = context.check { true } else { false }
  }

  var body: some View {
    let caption = caption(checked: isChecked)
    // The caption holds the room of what it says before and after the check, so the check moves
    // nothing under it at any text size, and balances its lines so a count never ends alone.
    let room = [false, true].compactMap { self.caption(checked: $0) }

    VStack(alignment: .leading, spacing: 12) {
      Text(fields.title)
        .typeStyle(.body.weight(.semibold))

      board

      if !room.isEmpty {
        ZStack(alignment: .topLeading) {
          ForEach(Array(room.enumerated()), id: \.offset) { _, words in
            ActivityCaption(Text(words))
              .balancedLines()
              .opacity(0)
              .accessibilityHidden(true)
          }

          if let caption {
            ActivityCaption(Text(caption))
              .balancedLines()
          }
        }
      }

      if !isReadOnly {
        palette
          .accessibilityHidden(isChecked)
      }
    }
    .announcesStatus(caption)
  }

  private var board: some View {
    let columns = fields.columns.values

    return VStack(alignment: .leading, spacing: 4) {
      Grid(horizontalSpacing: 6, verticalSpacing: 6) {
        // The columns' name stands centered over them, so it never reads as the rows' name.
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
            .lineLimit(2)
            .minimumScaleFactor(0.7)
            .frame(maxWidth: .infinity)
          ForEach(Array(columns.enumerated()), id: \.offset) { _, value in
            header(value)
          }
        }

        ForEach(Array(fields.rows.values.enumerated()), id: \.offset) { rowIndex, rowValue in
          GridRow {
            header(rowValue)
            ForEach(columns.indices, id: \.self) { columnIndex in
              cell(
                rowIndex * columns.count + columnIndex, row: rowValue, column: columns[columnIndex])
            }
          }
        }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(description)
  }

  private func header(_ value: String) -> some View {
    Text(value)
      .typeStyle(.body.weight(.semibold).monospaced())
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      .frame(maxWidth: .infinity, minHeight: cellSize * 0.6)
      .accessibilityHidden(true)
  }

  /// Checked, a square shows its right value, with a wrong answer struck under it, as main's does.
  /// Every square holds a filled one's room and that struck line's, so filling or checking it
  /// moves nothing at any text size.
  private func cell(_ index: Int, row: String, column: String) -> some View {
    let learner = isReadOnly ? nil : fill[index]
    let shown = isChecked ? right[index] : fill[index]
    let isWrong = isChecked && learner.map { !CombinationGrid.same($0, right[index]) } ?? false
    let sample = CombinationGrid.options(fields).first ?? right[index]
    let isActive = !isLocked && activeCell == index
    let mark: ActivityTileMark =
      if isChecked, let learner {
        CombinationGrid.same(learner, right[index]) ? .right : .wrong
      } else if counted.contains(index) {
        .right
      } else {
        isActive ? .selected : .plain
      }

    return Button {
      activeCell = index
    } label: {
      VStack(spacing: 2) {
        Text(shown ?? sample)
          .lineLimit(1)
          .minimumScaleFactor(0.5)
          .typeStyle(.body.weight(.semibold).monospaced())
          .opacity(shown == nil ? 0 : 1)
        if let traits = fields.traits {
          Text(CombinationGrid.isDominant(shown ?? sample) ? traits.dominant : traits.recessive)
            .typeStyle(.small)
            .foregroundStyle(.mutedForeground)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .opacity(shown == nil ? 0 : 1)
        }
        if !isReadOnly {
          Text(learner ?? sample)
            .strikethrough()
            .typeStyle(.data)
            .foregroundStyle(.destructiveText)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .opacity(isWrong ? 1 : 0)
        }
      }
      .frame(maxWidth: .infinity, minHeight: cellSize)
    }
    .buttonStyle(
      ActivityTileStyle(
        mark: mark, isCompact: true,
        cornerRadius: fields.columns.values.count > 3 ? Radius.lg : Radius.xl)
    )
    .disabled(isLocked)
    .accessibilityLabel(
      cellLabel(index, row: row, column: column, shown: shown, wrong: isWrong ? learner : nil)
    )
    .accessibilityValue(mark.verdict ?? Text(verbatim: ""))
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
    case "alleles":
      return Text(
        "A Punnett square for \(fields.title): \(fields.rows.label) (\(fields.rows.values.joined())) down the side, \(fields.columns.label) (\(fields.columns.values.joined())) across the top.",
        tableName: "Activities")
    case "sum":
      return Text(
        "\(fields.title): \(fields.rows.label) (\(rows)) down the side, \(fields.columns.label) (\(columns)) across the top, each square their sum.",
        tableName: "Activities")
    default:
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

  private var palette: some View {
    VStack(alignment: .leading, spacing: 8) {
      Group {
        if let activeCell {
          if fields.isAllele {
            Text(
              "Which genotype goes in square \(activeCell + 1)?", tableName: "Activities",
              comment: "Above the genotypes to put in a Punnett square's square")
          } else {
            Text(
              "What goes in square \(activeCell + 1)?", tableName: "Activities",
              comment: "Above the values to put in a grid's square")
          }
        } else {
          Text(
            "Every square is filled. Choose one to change it.", tableName: "Activities")
        }
      }
      .typeStyle(.body.weight(.medium))
      .opacity(isChecked ? 0 : 1)

      if let activeCell {
        let columns = fields.columns.values
        let row = fields.rows.values[activeCell / columns.count]
        let column = columns[activeCell % columns.count]
        let symbol = fields.rule == "sum" ? "+" : "×"
        Text(verbatim: "\(row) \(symbol) \(column)")
          .typeStyle(.body.weight(.semibold))
          .opacity(isChecked ? 0 : 1)

        LazyVGrid(
          columns: [GridItem(.adaptive(minimum: optionWidth), spacing: 8)], alignment: .leading,
          spacing: 8
        ) {
          ForEach(Array(CombinationGrid.options(fields).enumerated()), id: \.element) {
            index, option in
            Button {
              pick(option)
            } label: {
              VStack(spacing: 2) {
                Text(option)
                  .typeStyle(.body.weight(.semibold).monospaced())
                if let traits = fields.traits {
                  Text(CombinationGrid.isDominant(option) ? traits.dominant : traits.recessive)
                    .typeStyle(.small)
                    .foregroundStyle(.mutedForeground)
                }
                if hasKeyboard && index < 10 {
                  KeyMarker(number: (index + 1) % 10).opacity(isChecked ? 0 : 1)
                }
              }
              .frame(maxWidth: .infinity)
            }
            .buttonStyle(ActivityTileStyle(mark: .plain))
            .modifier(PickKey(index: index))
          }
        }
        .disabled(isChecked)
        .opacity(isChecked ? 0.6 : 1)
      }
    }
  }

  private func pick(_ value: String) {
    guard !isChecked, let activeCell, fill.indices.contains(activeCell) else {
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
