import SwiftUI

/// Main's `MovedChapters`: the chapters a change moves, in the order they'll come: what's next,
/// what waits, what leaves.
struct MovedChapters: View {
  let chapters: PlanEffect.ChaptersMoved

  /// A level brought back whole moves twenty chapters; the first few say which way it goes.
  private static let chaptersNamed = 3

  private var rows: [MovedChapterRow] {
    rows(.next, chapters.next) + rows(.waiting, chapters.waiting) + rows(.out, chapters.out)
  }

  private func rows(_ move: MovedChapterRow.Move, _ titles: [String]) -> [MovedChapterRow] {
    let named = titles.prefix(Self.chaptersNamed).map {
      MovedChapterRow(move: move, content: .chapter($0))
    }
    let rest = Array(titles.dropFirst(named.count))

    return rest.isEmpty ? named : named + [MovedChapterRow(move: move, content: .more(rest))]
  }

  var body: some View {
    let rows = rows

    VStack(alignment: .leading, spacing: 0) {
      ForEach(rows.indices, id: \.self) { index in
        if index > 0 { RowDivider() }
        rows[index]
      }
    }
  }
}

private struct MovedChapterRow: View {
  enum Move {
    case next, waiting, out
  }

  enum Content {
    case chapter(String)
    /// The chapters the rows above leave out.
    case more([String])
  }

  let move: Move
  let content: Content

  var body: some View {
    switch content {
    case .chapter(let title): chapter(title)
    case .more(let titles):
      QuietDisclosure(
        label: Text(
          "\(titles.count) more chapters", tableName: "Plan",
          comment: "Shows the stage's chapters left out around the next one")
      ) {
        ForEach(titles, id: \.self) { title in
          RowDivider()
          chapter(title)
        }
      }
    }
  }

  private func chapter(_ title: String) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: MarkColumnMetrics.gap) {
      mark
        .frame(width: MarkColumnMetrics.width)
        .markColumn()
      Text(verbatim: title)
    }
    .typeStyle(move == .next ? .body.weight(.medium) : .body)
    .foregroundStyle(move == .next ? Color(.foreground) : Color(.mutedForeground))
    .padding(.vertical, 8)
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder
  private var mark: some View {
    switch move {
    case .next:
      Image(systemName: "arrow.up")
        .accessibilityLabel(
          Text(
            "Comes next", tableName: "Plan",
            comment: "Screen reader label of a chapter a plan change puts first"))
    case .waiting:
      Image(systemName: "arrow.down")
        .accessibilityLabel(
          Text(
            "Comes later", tableName: "Plan",
            comment: "Screen reader label of a chapter a plan change puts after others"))
    case .out:
      Image(systemName: "minus.circle")
        .accessibilityLabel(
          Text(
            "Leaves your plan", tableName: "Plan",
            comment: "Screen reader label of a chapter a plan change takes out"))
    }
  }
}
