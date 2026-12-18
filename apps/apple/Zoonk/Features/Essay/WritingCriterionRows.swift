import SwiftUI

/// Every criterion as a row that opens in place, each with where it stands; or, where one criterion
/// only sums up the question's items, that criterion's own row (its comment and the fix) and then
/// a row per item (main's `WritingCriterionRows`). The focus criterion's row holds the fix, drawn
/// as the walk's fix screen draws it.
struct WritingCriterionRows: View {
  let grade: WritingResult
  @Binding var opened: Set<String>

  var body: some View {
    if grade.isUmbrella, let criterion = grade.criteria.first {
      // Its row is named by the fix it holds, which then leads it.
      let title = grade.focusCriterion?.id == criterion.id ? grade.nextStep?.title : nil

      fold(criterion, titled: title != nil) {
        CriterionLabel(
          name: title ?? criterion.name, level: criterion.level, score: nil,
          improved: Set(grade.progress?.fixed ?? []).contains(criterion.id), standing: false)
      }

      ForEach(Array((criterion.items ?? []).enumerated()), id: \.offset) { index, item in
        ItemRow(item: item, opened: $opened.contains("item-\(index)"))
      }
    } else {
      let improved = Set(grade.progress?.fixed ?? [])

      ForEach(grade.criteria) { criterion in
        fold(criterion) {
          CriterionLabel(
            name: criterion.name, level: criterion.level,
            score: WritingScore(grade: grade, criterion: criterion),
            improved: improved.contains(criterion.id))
        }
      }
    }
  }

  @ViewBuilder
  private func fold(
    _ criterion: WritingResult.Criterion, titled: Bool = false,
    @ViewBuilder label: () -> some View
  ) -> some View {
    let key = criterion.rowKey

    FoldRow(isUnfolded: $opened.contains(key), label: label)

    if opened.contains(key) {
      VStack(alignment: .leading, spacing: 16) {
        CriterionFeedback(criterion: criterion, grade: grade, titled: titled)

        if !grade.isUmbrella, let items = criterion.items, !items.isEmpty {
          CriterionItems(items: items)
        }
      }
      .layoutSectionText()
      .listRowSeparator(.hidden, edges: .top)
    }
  }
}

extension WritingResult.Criterion {
  /// Its row on the full feedback, open or not.
  var rowKey: String { "criterion-\(id)" }
}

/// A criterion's name over where it stands, and a mark where a rewrite improved it.
private struct CriterionLabel: View {
  let name: String
  let level: WritingResult.Level
  let score: WritingScore?
  var improved = false
  /// A one-criterion rubric's row leaves where it stands to the score above it.
  var standing = true

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      VStack(alignment: .leading, spacing: 6) {
        Text(name)
          .typeStyle(.rowTitle)
          .multilineTextAlignment(.leading)
        if standing {
          CriterionStanding(level: level, score: score)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      if improved {
        Image(systemName: "arrow.up")
          .typeStyle(.note)
          .foregroundStyle(.success)
          .accessibilityLabel(
            Text(
              "Better than your last version", tableName: "Essay",
              comment:
                "Read by screen readers beside a criterion a rewrite of a written answer improved."
            ))
      }
    }
    .accessibilityElement(children: .combine)
  }
}

/// Where a criterion stands, on one line: its meter and points, or its level (main's
/// `CriterionStanding`).
struct CriterionStanding: View {
  let level: WritingResult.Level
  let score: WritingScore?

  @Environment(\.horizontalSizeClass) private var horizontalSizeClass

  var body: some View {
    HStack(spacing: 12) {
      if let score {
        ScoreMeter(score: score)
          .frame(width: horizontalSizeClass == .compact ? 64 : 80)
        Text(score.label)
          .typeStyle(.data)
      } else {
        LevelCells(level: level)
        Text(WritingLabels.level(level))
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
    }
    .fixedSize()
  }
}

/// What the grader said of a criterion and, short of full marks, the passage it's about and how it
/// could read. The criterion the next step works on also holds that step, under its title; what the
/// two say alike is drawn once.
private struct CriterionFeedback: View {
  let criterion: WritingResult.Criterion
  let grade: WritingResult
  /// The row is named by the step's title, so the step leads it.
  var titled = false

  var body: some View {
    if titled {
      fix
      said
    } else {
      said
      fix
    }
  }

  private var step: WritingResult.NextStep? {
    grade.focusCriterion?.id == criterion.id ? grade.nextStep : nil
  }

  @ViewBuilder
  private var said: some View {
    let worked = criterion.level != .complete

    WritingFixBody(
      quote: worked ? distinct(criterion.quote, step?.quote) : nil,
      text: distinct(criterion.comment, step?.text),
      example: worked ? distinct(criterion.example, step?.example) : nil, size: .row)

    if let limit = criterion.limit {
      Text(limit)
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
    }
  }

  @ViewBuilder
  private var fix: some View {
    if let step {
      VStack(alignment: .leading, spacing: 12) {
        if let title = step.title, !titled {
          Text(title)
            .typeStyle(.rowTitle)
            .accessibilityAddTraits(.isHeader)
        }

        WritingFixBody(quote: step.quote, text: step.text, example: step.example, size: .row)
      }
    }
  }

  private func distinct(_ own: String?, _ shown: String?) -> String? {
    guard let own, !own.isEmpty,
      own.trimmingCharacters(in: .whitespacesAndNewlines)
        != shown?.trimmingCharacters(in: .whitespacesAndNewlines)
    else { return nil }
    return own
  }
}

/// One item of a criterion that only sums up the question's items: earned whole or not at all, a
/// line with its mark; with steps of credit, a row that opens to them.
private struct ItemRow: View {
  let item: WritingResult.Item
  @Binding var opened: Bool

  var body: some View {
    if item.met == nil {
      MarkedLine(
        item.description, label: WritingLabels.level(item.level),
        mark: ItemMark(place: item.level == .complete ? .made : .open),
        score: WritingScore(item: item)
      )
      .layoutBlock(.readout)
    } else {
      FoldRow(isUnfolded: $opened) {
        VStack(alignment: .leading, spacing: 6) {
          Text(item.description)
            .typeStyle(.rowTitle)
            .multilineTextAlignment(.leading)
          CriterionStanding(level: item.level, score: WritingScore(item: item))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
      }

      if opened {
        ItemSteps(item: item)
          .layoutSectionText()
          .listRowSeparator(.hidden, edges: .top)
      }
    }
  }
}

private struct CriterionItems: View {
  let items: [WritingResult.Item]

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(items.enumerated()), id: \.offset) { index, item in
        let isFirst = index == 0

        if item.met == nil {
          MarkedLine(
            item.description, label: WritingLabels.level(item.level),
            mark: ItemMark(place: item.level == .complete ? .made : .open),
            score: WritingScore(item: item), isMuted: item.level != .complete
          )
          .padding(.top, isFirst ? 0 : 10)
        } else {
          VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 6) {
              Text(item.description)
                .typeStyle(.rowTitle)
              CriterionStanding(level: item.level, score: WritingScore(item: item))
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            ItemSteps(item: item)
          }
          .padding(.top, isFirst ? 0 : 16)
          .padding(.bottom, index == items.count - 1 ? 0 : 16)

          if index < items.count - 1 {
            RowDivider()
          }
        }
      }
    }
  }
}

private struct ItemSteps: View {
  let item: WritingResult.Item

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let met = item.met {
        MarkedLine(
          met,
          label: String(
            localized: "Your answer", table: "Essay", comment: "The box for a written answer"),
          mark: ItemMark(place: item.next == nil ? .made : .reached))
      }

      if let next = item.next {
        MarkedLine(
          next,
          label: String(
            localized: "For full marks", table: "Essay",
            comment:
              "Read by screen readers before what a full answer does for one item of a written question."
          ),
          mark: ItemMark(place: .full), isMuted: true)
      }
    }
  }
}

private struct ItemMark: View {
  enum Place {
    case full
    case made
    case open
    case reached
  }

  let place: Place

  @ScaledMetric(relativeTo: .body) private var openRing = 10.0
  @ScaledMetric(relativeTo: .body) private var reachedRing = 12.0

  var body: some View {
    switch place {
    case .full:
      Image(systemName: "arrow.up")
        .typeStyle(.body)
        .markColumn()
    case .made:
      StatusMark(status: .done)
    case .open:
      Circle()
        .strokeBorder(Color(.foreground).opacity(0.3), lineWidth: 1.5)
        .frame(width: openRing, height: openRing)
        .markColumn()
    case .reached:
      Circle()
        .strokeBorder(.success, lineWidth: 2)
        .frame(width: reachedRing, height: reachedRing)
        .markColumn()
    }
  }
}

private struct MarkedLine: View {
  let text: String
  let label: String
  let mark: ItemMark
  let score: WritingScore?
  let isMuted: Bool

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility

  init(
    _ text: String, label: String, mark: ItemMark, score: WritingScore? = nil,
    isMuted: Bool = false
  ) {
    self.text = text
    self.label = label
    self.mark = mark
    self.score = score
    self.isMuted = isMuted
  }

  var body: some View {
    let capHeight = TypeStyle.body.uiFont(dynamicTypeSize, legibility: legibility).capHeight

    HStack(alignment: .firstTextBaseline, spacing: MarkColumnMetrics.gap) {
      mark
        .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + capHeight / 2 }

      AccessibilityStack(alignment: .firstTextBaseline, spacing: 16, stackedSpacing: 4) {
        Text(text)
          .typeStyle(.body)
          .frame(maxWidth: .infinity, alignment: .leading)

        if let score {
          Text(score.label)
            .typeStyle(.data)
            .fixedSize()
        }
      }
    }
    .foregroundStyle(isMuted ? Color.mutedForeground : Color(.foreground))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(verbatim: ["\(label): \(text)", score?.label].compactMap(\.self).joinedFacts()))
  }
}

struct WritingScore: Hashable {
  let range: WritingRange
  let max: Double
  let decimals: Int?

  init?(grade: WritingResult, criterion: WritingResult.Criterion) {
    guard let points = grade.points, let row = points.rows.first(where: { $0.id == criterion.id })
    else { return nil }

    range = row.range ?? WritingRange(high: row.earned, low: row.earned)
    max = row.max
    decimals = row.decimals ?? points.decimals
  }

  init?(item: WritingResult.Item) {
    guard let points = item.points, points.max > 0 else { return nil }

    range = WritingRange(high: points.earned, low: points.earned)
    max = points.max
    decimals = points.decimals
  }

  var label: String { WritingLabels.range(range, of: max, decimals: decimals) }
}

private struct ScoreMeter: View {
  let score: WritingScore

  var body: some View {
    let low = max(0, min(1, score.range.low / score.max))
    let high = max(low, min(1, score.range.high / score.max))
    let ink = Color(.foreground)

    MeterParts(
      parts: [
        low > 0 ? .init(weight: low, fill: .color(ink)) : nil,
        high > low ? .init(weight: high - low, fill: .color(ink.opacity(0.3))) : nil,
        high < 1 ? .init(weight: 1 - high, fill: .track) : nil,
      ].compactMap { $0 }
    )
    .accessibilityHidden(true)
  }
}

private struct LevelCells: View {
  let level: WritingResult.Level

  var body: some View {
    HStack(spacing: 2) {
      ForEach(0..<4, id: \.self) { index in
        RoundedRectangle(cornerRadius: 2, style: .continuous)
          .fill(index < WritingLabels.cells(level) ? Color.success : Color.surface3)
          .frame(width: 8, height: 8)
      }
    }
    .accessibilityHidden(true)
  }
}
