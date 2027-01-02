/// The mark, in shares of a card’s side.
public let cardMarkShare = 0.82

/// How much of a card's side is cut off its corner to the left of the A, so a hand can tell the sides
/// apart.
public let cardCut = 0.1

/// What's black on a card with its A up, each box in shares of its side.
public func cardInk(_ number: Int) -> [PaperBox] {
  let pattern = cardPatterns[number - 1]
  let cell = cardMarkShare / Double(markCells)
  let edge = (1 - cardMarkShare) / 2

  return (0..<markCells).flatMap { row in
    (0..<markCells).filter { isInk(pattern, $0 - 1, row - 1) }.map {
      PaperBox(
        x: edge + Double($0) * cell, y: edge + Double(row) * cell, width: cell, height: cell)
    }
  }
}

private func isInk(_ pattern: Int, _ column: Int, _ row: Int) -> Bool {
  !(0..<innerCells).contains(column) || !(0..<innerCells).contains(row)
    || isBlack(pattern, column: column, row: row)
}
