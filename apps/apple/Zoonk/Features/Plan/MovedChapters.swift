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
    let hidden = titles.count - named.count

    return hidden > 0 ? named + [MovedChapterRow(move: move, content: .more(hidden))] : named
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
    case more(Int)
  }

  let move: Move
  let content: Content

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: MarkColumnMetrics.gap) {
      switch content {
      case .chapter(let title):
        mark
          .frame(width: MarkColumnMetrics.width)
          .markColumn()
        Text(verbatim: title)
      case .more(let count):
        mark.markColumn().hidden()
        Text(
          "\(count) more chapters", tableName: "Plan",
          comment: "Shows the stage's chapters left out around the next one")
      }
    }
    .typeStyle(isNextChapter ? .body.weight(.medium) : .body)
    .foregroundStyle(isNextChapter ? Color(.foreground) : Color(.mutedForeground))
    .padding(.vertical, 8)
    .accessibilityElement(children: .combine)
  }

  private var isNextChapter: Bool {
    if case .chapter = content { return move == .next }
    return false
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
