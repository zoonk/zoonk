import SwiftUI

struct PatternTableFields: Decodable, Hashable, Sendable {
  struct Row: Decodable, Hashable, Sendable {
    let label: String
    let labelMeaning: String?
    let model: String
    let answer: String
    let blank: Bool
  }

  let choices: [String]
  let modelWord: String
  let modelMeaning: String?
  let newWord: String
  let newMeaning: String?
  let rows: [Row]

  var blanks: [Int] { rows.indices.filter { rows[$0].blank } }

  /// Core's `patternEnding`: the longest offered ending the answer ends with.
  func ending(of answer: String) -> String? {
    choices.filter { answer.hasSuffix($0) }.max { $0.count < $1.count }
  }

  /// Each blank's ending by its row index, the interaction core expects.
  var expected: [String: String] {
    Dictionary(uniqueKeysWithValues: blanks.map { (String($0), ending(of: rows[$0].answer) ?? "") })
  }

  func stem(_ row: Row) -> String {
    String(row.answer.dropLast(ending(of: row.answer)?.count ?? 0))
  }

  static func commonStem(_ words: [String]) -> String {
    guard let first = words.first else {
      return ""
    }

    let characters = Array(first)
    let length =
      characters.indices.first { index in
        words.dropFirst().contains { word in
          let other = Array(word)
          return index >= other.count || other[index] != characters[index]
        }
      } ?? characters.count

    return String(characters.prefix(length))
  }

  func nextOpenBlank(after current: Int?, filled: [String: String]) -> Int? {
    let start = current.flatMap { blanks.firstIndex(of: $0).map { $0 + 1 } } ?? 0
    let ordered =
      Array(blanks[min(start, blanks.count)...]) + Array(blanks[..<min(start, blanks.count)])
    return ordered.first { filled[String($0)] == nil }
  }

  /// Core's assignment grading: every blank holds its ending.
  func grade(_ answer: ActivityAnswer) -> Bool {
    guard let assignment = try? answer.decode(as: PatternTableAnswer.self),
      assignment.kind == "assignment"
    else {
      return false
    }

    return assignment.pairs.count == expected.count
      && expected.allSatisfy { assignment.pairs[$0.key] == $0.value }
  }
}

struct PatternTableAnswer: Codable, Hashable, Sendable {
  var kind = "assignment"
  let pairs: [String: String]
}

struct PatternTableCanvas: View {
  @Environment(\.dynamicTypeSize) private var textSize
  @Environment(\.legibilityWeight) private var legibility

  let context: ActivityCanvasContext
  let fields: PatternTableFields

  @ActivityState private var filled: [String: String]
  @ActivityState private var active: Int?

  init(context: ActivityCanvasContext, fields: PatternTableFields) {
    self.context = context
    self.fields = fields

    let filled =
      (context.answer.flatMap { try? $0.decode(as: PatternTableAnswer.self) })?.pairs ?? [:]
    _filled = ActivityState(wrappedValue: filled, "filled")
    _active = ActivityState(
      wrappedValue: fields.nextOpenBlank(after: nil, filled: filled), "active")
  }

  var body: some View {
    let modelStem = PatternTableFields.commonStem(fields.rows.map(\.model))
    let newStem = PatternTableFields.commonStem(fields.rows.map(\.answer))

    ChartsCanvas {
      Grid(alignment: .leading, horizontalSpacing: 16, verticalSpacing: 0) {
        GridRow {
          if !textSize.isAccessibilitySize {
            Color.clear.gridCellUnsizedAxes([.horizontal, .vertical])
          }
          header(fields.modelWord, meaning: fields.modelMeaning)
          header(fields.newWord, meaning: fields.newMeaning)
        }
        .padding(.bottom, 8)

        ForEach(Array(fields.rows.enumerated()), id: \.offset) { index, row in
          rowLine

          if textSize.isAccessibilitySize {
            rowLabel(row).gridCellColumns(2).padding(.top, 8)
          }
          GridRow(alignment: .firstTextBaseline) {
            if !textSize.isAccessibilitySize { rowLabel(row) }
            form(row.model, stem: modelStem)

            Group {
              if !row.blank {
                form(row.answer, stem: newStem)
              } else {
                blank(index, row: row)
              }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
          }
          .padding(.vertical, 8)
        }
      }
      .padding(12)
      .background(.boxBackground, in: .rect(cornerRadius: Radius.xl, style: .continuous))

      // Checked, the endings stay, dimmed, so the board keeps its size.
      if let active, fields.rows.indices.contains(active) {
        let row = fields.rows[active]

        Text(
          "Which ending does \(row.label) take?", tableName: "ActivitiesCharts"
        )
        .activityCheckQuestion()
        .opacity(context.phase.isChecked ? 0.6 : 1)
        .accessibilityHidden(context.phase.isChecked)

        LazyVGrid(columns: [GridItem(.adaptive(minimum: 88), spacing: 8)], spacing: 8) {
          ForEach(fields.choices, id: \.self) { choice in
            Button {
              choose(choice)
            } label: {
              Text(verbatim: "-\(choice)")
            }
            .buttonStyle(
              ChartsChoiceStyle(state: filled[String(active)] == choice ? .selected : .plain)
            )
            .accessibilityAddTraits(filled[String(active)] == choice ? .isSelected : [])
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(
          Text(
            "Endings for \(row.label)", tableName: "ActivitiesCharts")
        )
        .disabled(context.phase.isChecked)
        .opacity(context.phase.isChecked ? 0.6 : 1)
        .accessibilityHidden(context.phase.isChecked)
      }
    }
  }

  /// Main's line between the table's rows, across the whole card. It takes the width it's offered,
  /// so the table fills the card as main's `w-full` table does.
  private var rowLine: some View {
    RowDivider()
      .padding(.horizontal, -12)
  }

  private func rowLabel(_ row: PatternTableFields.Row) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(verbatim: row.label).typeStyle(.note.weight(.medium))
      if let meaning = row.labelMeaning {
        Text(verbatim: meaning).typeStyle(.meta).foregroundStyle(.mutedForeground)
      }
    }
  }

  private func header(_ word: String, meaning: String?) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(verbatim: word).typeStyle(.body.weight(.semibold))
      if let meaning {
        Text(verbatim: meaning).typeStyle(.meta).foregroundStyle(.mutedForeground)
      }
    }
  }

  private func form(_ word: String, stem: String) -> some View {
    let parts =
      !stem.isEmpty && word.hasPrefix(stem) && word.count > stem.count
      ? (stem, String(word.dropFirst(stem.count))) : (word, "")

    return Text(
      "\(Text(verbatim: parts.0))\(Text(verbatim: parts.1).foregroundStyle(.vizAccent).typeWeight(.bold, legibility: legibility))"
    )
    .typeStyle(.body)
  }

  private func openBlank(_ index: Int, row: PatternTableFields.Row) -> some View {
    let chosen = filled[String(index)]
    let isActive = active == index
    let stem = fields.stem(row)

    return Button {
      active = index
    } label: {
      Group {
        if let chosen {
          form(stem + chosen, stem: stem)
        } else {
          HStack(spacing: 2) {
            Text(verbatim: stem)
            RoundedRectangle(cornerRadius: 2)
              .fill(isActive ? Color.vizAccentSoft : .clear)
              .overlay(alignment: .bottom) {
                Rectangle().fill(isActive ? Color.vizAccent : Color.mutedForeground)
                  .frame(height: 2)
              }
              .frame(width: 36, height: 20)
          }
          .environment(\.layoutDirection, stem.isRightToLeft ? .rightToLeft : .leftToRight)
        }
      }
      // The ring and the 44-point target reach past the word, so the word keeps its column's edge
      // and its row the table's rhythm.
      .overlay {
        RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
          .strokeBorder(isActive ? Color.vizAccent : .clear, lineWidth: 2)
          .padding(.horizontal, -8)
          .padding(.vertical, -6)
      }
      .contentShape(.rect.inset(by: -12))
    }
    .buttonStyle(.plain)
    .accessibilityLabel(
      Text(
        "\(row.label): \(stem + (chosen ?? "…")), choose the ending", tableName: "ActivitiesCharts")
    )
    .accessibilityAddTraits(isActive ? .isSelected : [])
  }

  private func blank(_ index: Int, row: PatternTableFields.Row) -> some View {
    let chosen = filled[String(index)]
    let expected = fields.expected[String(index)]
    let stem = fields.stem(row)
    let isRight = chosen != nil && chosen == expected

    let picked = stem + (chosen ?? "…")
    var line = Self.stemmed(stem, ending: chosen ?? "…")
    line.foregroundColor = isRight ? .successText : .destructiveText
    line.strikethroughStyle = !isRight && chosen != nil ? .single : nil
    var right = AttributedString(" ") + Self.stemmed(stem, ending: expected ?? "")
    right.foregroundColor = .successText
    let label =
      isRight
      ? picked
      : picked + ", "
        + String(
          localized: "Correct answer: \(row.answer)", table: "ActivitiesCharts")

    // Hold room for both forms even on a right answer, so the row never gives the verdict away.
    return ZStack(alignment: Alignment(horizontal: .leading, vertical: .firstTextBaseline)) {
      Text(line + right, strong: .semibold, legibility: legibility).hidden()
      if context.phase.isChecked {
        Text(isRight ? line : line + right, strong: .semibold, legibility: legibility)
          .accessibilityLabel(Text(verbatim: label))
      } else {
        openBlank(index, row: row)
      }
    }
    .typeStyle(.body)
  }

  /// A form with its ending strong, as main's `<b>` draws it.
  private static func stemmed(_ stem: String, ending: String) -> AttributedString {
    var strong = AttributedString(ending)
    strong.inlinePresentationIntent = .stronglyEmphasized
    return AttributedString(stem) + strong
  }

  private func choose(_ ending: String) {
    guard let current = active else {
      return
    }

    var next = filled
    next[String(current)] = ending
    filled = next
    active = fields.nextOpenBlank(after: current, filled: next) ?? current

    let isComplete = fields.blanks.allSatisfy { next[String($0)] != nil }
    context.setAnswer(
      isComplete ? try? ActivityAnswer(encoding: PatternTableAnswer(pairs: next)) : nil)
  }
}
