import SwiftUI

extension ActivityRenderer {
  static let matchPairs = ActivityRenderer(
    template: "matchPairs", checksEachPair: true, firstTryCount: MatchPairs.firstTryCount,
    misses: MatchPairs.misses,
    grade: MatchPairs.grade
  ) { context, fields in
    MatchPairsCanvas(fields: fields, context: context)
  }
}

extension MatchPairs {
  @MainActor
  static func misses(_ content: ActivityStepContent, answer: LessonAnswer?) -> MatchMisses? {
    guard let fields = try? content.fields(as: MatchPairsFields.self),
      case .activity(let answer)? = answer
    else { return nil }

    let columns = columns(fields)
    let misses = progress(from: answer).misses.compactMap { miss -> MatchTry? in
      guard let left = columns.left.firstIndex(where: { $0.id == miss.from }),
        let right = columns.right.firstIndex(where: { $0.id == miss.to })
      else { return nil }
      return MatchTry(left: left, right: right)
    }
    // With none, there's nothing for Explain to add to the bar.
    guard !misses.isEmpty else { return nil }

    return MatchMisses(misses) { card in
      let cards = card.side == .left ? columns.left : columns.right
      return cards.indices.contains(card.index)
        ? LessonRichText.typeset(cards[card.index].text) : nil
    }
  }
}

private struct MatchPairsCanvas: View {
  let fields: MatchPairsFields
  let context: ActivityCanvasContext

  @ActivityState private var board: MatchPairs.Board
  private var progress: MatchPairs.Progress { board.progress(fields) }
  @ActivityState("picking") private var picking = MatchPicking()
  @State private var missNote: ToolInBar.Said?

  init(fields: MatchPairsFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context
    _board = ActivityState(
      wrappedValue: MatchPairs.Board(MatchPairs.progress(from: context.answer), fields: fields),
      "board")
  }

  private var pairIds: [String] { fields.pairs.map(\.id) }
  private var isComplete: Bool {
    context.phase.isChecked || progress.matched.count == pairIds.count
  }

  var body: some View {
    let columns = MatchPairs.columns(fields)

    VStack(alignment: .leading, spacing: 16) {
      MatchBoard(
        leftCount: columns.left.count, rightCount: columns.right.count,
        solvedRows: isComplete ? solvedRows(columns) : nil
      ) { ref in
        cardButton(ref, columns: columns)
      }
      .practiceProgress(progress.matched.count, failed: !progress.misses.isEmpty)
      .matchBoardFeedback(
        $picking, locked: progress.matched.count, isPlaying: !context.phase.isChecked
      )
      .overlay {
        if showsHand {
          GeometryReader { box in
            // One card on the left, then one on the right.
            ToolHand(
              through: [.zero, CGPoint(x: box.size.width * 0.52, y: 60)], isChoice: true
            )
            .offset(x: box.size.width / 4, y: 32)
          }
        }
      }
    }
    .toolSaid(context.phase == .answering ? missNote : nil)
  }

  private var showsHand: Bool {
    context.phase == .answering && progress.matched.isEmpty && progress.misses.isEmpty
      && picking.selected == nil
  }

  private func solvedRows(_ columns: (left: [MatchCard], right: [MatchCard])) -> [MatchTry] {
    columns.left.enumerated().compactMap { index, card in
      columns.right.firstIndex { $0.id == card.id }.map { MatchTry(left: index, right: $0) }
    }
  }

  private func cardButton(
    _ ref: MatchCardRef, columns: (left: [MatchCard], right: [MatchCard])
  ) -> some View {
    let card = ref.side == .left ? columns.left[ref.index] : columns.right[ref.index]
    let isMatched = context.phase.isChecked || progress.matched.contains(card.id)
    let others = ref.side == .left ? columns.right : columns.left

    return MatchEntry(
      state: state(of: ref, card: card, columns: columns),
      keyIndex: ref.side == .left ? ref.index : columns.left.count + ref.index,
      partner: isMatched
        ? others.first { $0.id == card.id }.map { LessonRichText.spoken($0.text) } : nil,
      action: context.phase.isChecked ? nil : { tap(ref, columns: columns) }
    ) {
      LessonRichText(card.text)
    }
  }

  private func state(
    of ref: MatchCardRef, card: MatchCard, columns: (left: [MatchCard], right: [MatchCard])
  ) -> MatchEntryState {
    // A pair's two cards share its id.
    if progress.matched.contains(card.id),
      let owner = columns.left.firstIndex(where: { $0.id == card.id })
    {
      return isComplete
        ? .solved(missed: progress.misses.contains { $0.from == card.id })
        : picking.kept(ref, pair: owner + 1)
    }

    if context.phase.isChecked { return .idle }
    if picking.isMissed(ref) {
      return .wrong(picking.missCount)
    }

    return picking.selected == ref ? .selected : .idle
  }

  private func tap(_ ref: MatchCardRef, columns: (left: [MatchCard], right: [MatchCard])) {
    let card = ref.side == .left ? columns.left[ref.index] : columns.right[ref.index]
    guard !progress.matched.contains(card.id) else { return }

    missNote = nil

    guard
      let (attempt, isRight) = picking.tap(
        ref, goesTogether: { columns.left[$0.left].id == columns.right[$0.right].id })
    else {
      return
    }

    let (left, right) = (columns.left[attempt.left], columns.right[attempt.right])
    let next = MatchPairs.recordTry(progress, left: left, right: right)
    board = MatchPairs.Board(next, fields: fields)

    // In a practice, a pair tried on the way to the right one is no mistake.
    let kept = context.isPractice ? MatchPairs.Progress(matched: next.matched) : next

    if let answer = MatchPairs.answer(pairIds: pairIds, progress: kept) {
      context.complete(answer)
    } else {
      context.setAnswer(nil)
    }

    let leftText = LessonRichText.spoken(left.text)
    let rightText = LessonRichText.spoken(right.text)

    if isRight {
      announcePolitely(
        MatchAnnouncement.matched(
          leftText, rightText, matched: next.matched.count, total: pairIds.count))
      return
    }

    let explanation = right.why ?? left.why
    var said = ToolInBar.Said(text: explanation ?? context.lastHint)
    said.attempt = picking.missCount
    missNote = said

    announcePolitely(
      [
        MatchAnnouncement.missed(leftText, rightText),
        explanation.map { LessonRichText.spoken($0) },
      ].compactMap(\.self).joinedSentences())
  }
}
