import SwiftUI

/// What each thing the board marks got, and why, in the exam's order (main's `WritingCriteria`).
struct WritingCriteriaSection: View {
  let grade: WritingResult
  let step: WritingNextStep

  /// A zeroed answer's criteria don't count, and one too short to grade has none marked.
  private var isMarked: Bool {
    switch step {
    case .short, .zero: false
    case .criterion, .done, .limit: !grade.criteria.isEmpty
    }
  }

  var body: some View {
    if isMarked {
      let scores = grade.criteria.map { WritingScore(grade: grade, criterion: $0) }

      Section {
        ForEach(grade.criteria) { criterion in
          VStack(alignment: .leading, spacing: 12) {
            if !grade.isUmbrella {
              ScoredName(
                name: criterion.name, level: criterion.level,
                score: WritingScore(grade: grade, criterion: criterion), scores: scores,
                isStacked: ScoredName.stacks(grade.criteria.map(\.name)))
            }

            CriterionFeedback(criterion: criterion, step: step)

            if let items = criterion.items, !items.isEmpty {
              CriterionItems(items: items)
                .padding(.top, grade.isUmbrella ? 12 : 0)
            }
          }
          // A list offers a row less than its wrapped lines need, which cuts them short.
          .fixedSize(horizontal: false, vertical: true)
          .rowInsets(.all, 16)
          .rowInsets(.top, criterion.id == grade.criteria.first?.id ? 8 : 16)
        }
      } header: {
        SectionTitle(Text("Grading criteria", tableName: "Essay"))
      }
    }
  }
}

/// What the grader said of a criterion and, short of full marks, the passage it's about and how it
/// could read. The criterion the next step is about shows those there, not twice.
private struct CriterionFeedback: View {
  let criterion: WritingResult.Criterion
  let step: WritingNextStep

  private var focus: String? {
    if case .criterion(criterion.id, _, let text, _, _) = step { text } else { nil }
  }

  var body: some View {
    let isWorked = focus == nil && criterion.level != .complete

    if !criterion.comment.isEmpty, criterion.comment != focus {
      Text(criterion.comment)
        .typeStyle(.body)
    }

    Group {
      if let limit = criterion.limit {
        Text(limit)
      }

      if isWorked, let quote = criterion.quote {
        QuotedPassage(quote)
      }

      if isWorked, let example = criterion.example {
        Text(WritingLabels.example(example))
      }
    }
    .typeStyle(.body)
    .foregroundStyle(.mutedForeground)
  }
}

/// The answer key's items, in its order: one with steps shows them, one made or not is a mark.
private struct CriterionItems: View {
  let items: [WritingResult.Item]

  var body: some View {
    let steps = items.filter { $0.met != nil }
    let scores = items.map { WritingScore(item: $0) }

    VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(items.enumerated()), id: \.offset) { index, item in
        let isFirst = index == 0

        if item.met == nil {
          MarkedLine(
            item.description, label: WritingLabels.level(item.level),
            mark: ItemMark(place: item.level == .complete ? .made : .open),
            isMuted: item.level != .complete
          )
          .padding(.top, isFirst ? 0 : 10)
        } else {
          VStack(alignment: .leading, spacing: 12) {
            ScoredName(
              name: item.description, level: item.level, score: WritingScore(item: item),
              scores: scores, isStacked: ScoredName.stacks(steps.map(\.description)))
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

/// Where the answer is on an item's steps, then what a full answer does.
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
    /// What a full answer does, over the step reached.
    case full
    case made
    /// A point the answer doesn't make yet.
    case open
    /// The learner's place: short of full.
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

/// A line led by a mark, which VoiceOver hears as `label`.
private struct MarkedLine: View {
  let text: String
  let label: String
  let mark: ItemMark
  let isMuted: Bool

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility

  init(_ text: String, label: String, mark: ItemMark, isMuted: Bool = false) {
    self.text = text
    self.label = label
    self.mark = mark
    self.isMuted = isMuted
  }

  var body: some View {
    let capHeight = TypeStyle.body.uiFont(dynamicTypeSize, legibility: legibility).capHeight

    HStack(alignment: .firstTextBaseline, spacing: MarkColumnMetrics.gap) {
      mark
        .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + capHeight / 2 }

      Text(text)
        .typeStyle(.body)
    }
    .foregroundStyle(isMuted ? Color.mutedForeground : Color(.foreground))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: "\(label): \(text)"))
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

/// What was marked, then what it got: beside its name, or under it on a phone where one name of the
/// list is long. The values of a list share one width, so the meters before them line up.
private struct ScoredName: View {
  let name: String
  let level: WritingResult.Level
  let score: WritingScore?
  let scores: [WritingScore?]
  let isStacked: Bool

  @Environment(\.horizontalSizeClass) private var horizontalSizeClass
  @Environment(\.stacksContent) private var stacksContent

  /// A name this long leaves no room for its score beside it on a phone.
  static func stacks(_ names: [String]) -> Bool {
    names.contains { $0.count > 32 }
  }

  var body: some View {
    let isUnder = stacksContent || (isStacked && horizontalSizeClass == .compact)
    let layout =
      isUnder
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6))
      : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 16))

    layout {
      Text(name)
        .typeStyle(.rowTitle)
        .frame(maxWidth: .infinity, alignment: .leading)

      HStack(spacing: 12) {
        if let score {
          ScoreMeter(score: score)
            .frame(width: horizontalSizeClass == .compact ? 64 : 80)
          value(score.label, widest: scores.compactMap { $0?.label }, isUnder: isUnder)
            .typeStyle(.data)
        } else {
          LevelCells(level: level)
          value(
            WritingLabels.level(level),
            widest: [.complete, .strong, .partial, .missing].map(WritingLabels.level),
            isUnder: isUnder
          )
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
        }
      }
      .fixedSize()
      .capitalsLevel(score == nil ? .meta : .data, with: .rowTitle)
    }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
  }

  private func value(_ value: String, widest: [String], isUnder: Bool) -> some View {
    ZStack(alignment: isUnder ? .leading : .trailing) {
      if !isUnder {
        ForEach(Array(Set(widest)), id: \.self) { Text($0).hidden().accessibilityHidden(true) }
      }

      Text(value)
    }
  }
}

/// The points in ink: what's surely earned, then what may be, then the rest.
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

/// Four cells, filled by how fully a criterion is met.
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
