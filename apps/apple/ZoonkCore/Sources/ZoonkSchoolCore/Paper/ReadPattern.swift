private let turns = 4
private let unitSquare = [
  PaperPoint(0, 0), PaperPoint(Double(markCells), 0),
  PaperPoint(Double(markCells), Double(markCells)), PaperPoint(0, Double(markCells)),
]

/// Each pattern turned four ways.
struct PatternBook: Sendable {
  let entries: [Turned]

  init(_ patterns: [Int]) {
    entries = patterns.flatMap { pattern in (0..<turns).map { Turned(turned(pattern, $0)) } }
  }
}

private func turned(_ pattern: Int, _ turn: Int) -> [Double] {
  let last = innerCells - 1

  return (0..<(innerCells * innerCells)).map {
    let column = $0 % innerCells
    let row = $0 / innerCells
    let isInk =
      switch turn {
      case 1: isBlack(pattern, column: row, row: last - column)
      case 2: isBlack(pattern, column: last - column, row: last - row)
      case 3: isBlack(pattern, column: last - row, row: column)
      default: isBlack(pattern, column: column, row: row)
      }
    return isInk ? -1 : 1
  }
}

/// In rendered rooms 98 of 100 right readings stay under this, and every wrong one is over 0.16.
private let maxMismatch = 0.13

func readPattern(_ book: PatternBook, _ corners: [PaperPoint], _ image: GrayImage) -> Mark? {
  guard let matrix = Homography(from: unitSquare, to: corners) else { return nil }
  let cells = readCells(image, matrix)

  guard
    let found = readUnder(book, image, .even(cells), matrix)
      ?? readUnder(book, image, .across(cells, isByRow: true), matrix)
      ?? readUnder(book, image, .across(cells, isByRow: false), matrix)
  else {
    return nil
  }

  let turn = found.entry % turns
  return Mark(
    corners: (0..<4).map { corners[($0 + turn) % turns] }, index: found.entry / turns,
    sureness: found.sureness)
}

private struct Match {
  let entry: Int
  let sureness: Double
}

private func readUnder(
  _ book: PatternBook, _ image: GrayImage, _ light: Light?, _ matrix: Homography
) -> Match? {
  guard let light, let found = match(book, light.cells) else { return nil }
  return mismatch(image, light, matrix, book.entries[found.entry]) <= maxMismatch ? found : nil
}

/// Any two patterns differ in 6 cells, so a perfect reading leads the next best by 12.
private let fullLead = 12.0

/// One wrong cell leaves a lead of 8 at most. No wrong reading of a hidden card came near this.
private let minLead = 10.5

private func match(_ book: PatternBook, _ cells: [Double]) -> Match? {
  var best = -Double.infinity
  var second = -Double.infinity
  var entry = 0

  for (i, pattern) in book.entries.enumerated() {
    var score = 0.0
    for cell in cells.indices { score += pattern.cells[cell] * cells[cell] }

    if score > best {
      second = best
      best = score
      entry = i
    } else if score > second {
      second = score
    }
  }

  return best - second < minLead
    ? nil : Match(entry: entry, sureness: min((best - second) / fullLead, 1))
}
