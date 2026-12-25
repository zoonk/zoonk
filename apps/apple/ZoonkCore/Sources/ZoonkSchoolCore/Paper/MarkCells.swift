/// A mark is a black square frame, one cell thick, around 4 by 4 cells that say its number.
let innerCells = 4
let markCells = 6

/// 60 patterns of 16 cells, the first cell the highest bit, read left to right and top to bottom.
/// Schools keep printed cards for years, so they never change.
// copied-on-purpose: Swift can't read the TypeScript a card is printed from, and what's printed in schools never changes.
let cardPatterns = [
  489, 603, 924, 1127, 1490, 1713, 1834, 2292, 2355, 2735, 2886, 3102, 3461, 3965, 4157, 4518, 4805,
  5259, 5452, 5886, 6250, 6623, 6802, 6921, 7249, 7716, 8163, 9091, 9663, 10_393, 10_540, 11_258,
  11_595, 11_991, 12_531, 12_570, 13_167, 14_297, 15_285, 15_597, 15_931, 16_270, 16_655, 17_399,
  20_379, 21_883, 22_445, 23_289, 23_358, 23_735, 24_143, 25_401, 26_462, 28_745, 29_343, 31_147,
  32_029, 37_819, 40_239, 40_605,
]

/// A sheet's corners: top left, top right, bottom right, bottom left. 4 cells from any card.
let cornerPatterns = [6345, 6997, 17_043, 23_969]

func isBlack(_ pattern: Int, column: Int, row: Int) -> Bool {
  (pattern >> (innerCells * innerCells - 1 - (row * innerCells + column))) & 1 == 1
}

/// The mark with the paper around it, in cells.
let span = markCells + 2
let places = Array(0..<(span * span))
let paperPlaces = places.filter(isPaper)
let framePlaces = places.filter(isFrame)
let insidePlaces = places.filter { !isPaper($0) && !isFrame($0) }

/// The mark's 6 cells along its top, right, bottom and left edge, and the paper beside each.
struct MarkSide {
  let frame: [Int]
  let paper: [Int]
}

let markSides = (0..<4).map {
  MarkSide(frame: alongSide($0, ring: 1), paper: alongSide($0, ring: 0))
}

private func depth(_ at: Int) -> Int {
  let column = at % span
  let row = at / span
  return min(column, row, span - 1 - column, span - 1 - row)
}

private func alongSide(_ side: Int, ring: Int) -> [Int] {
  (0..<markCells).map { i in
    let along = i + 1
    let across = side == 0 || side == 3 ? ring : span - 1 - ring
    return side % 2 == 0 ? across * span + along : along * span + across
  }
}

func isPaper(_ at: Int) -> Bool { depth(at) == 0 }
func isFrame(_ at: Int) -> Bool { depth(at) == 1 }

private let slopeDoubt = 15.0
private let middle = Double(span - 1) / 2

/// Light falls unevenly over a card, so ink and paper each get a slope of their own.
struct Plane {
  let base: Double
  let perColumn: Double
  let perRow: Double

  init(fitting places: [Int], _ values: [Double]) {
    let base = places.reduce(0) { $0 + values[$1] } / Double(places.count)
    var columnTop = 0.0
    var columnBottom = slopeDoubt
    var rowTop = 0.0
    var rowBottom = slopeDoubt

    for at in places {
      let x = Double(at % span) - middle
      let y = Double(at / span) - middle
      columnTop += x * (values[at] - base)
      columnBottom += x * x
      rowTop += y * (values[at] - base)
      rowBottom += y * y
    }

    self.base = base
    perColumn = columnTop / columnBottom
    perRow = rowTop / rowBottom
  }

  /// `column` and `row` count from the middle of the first cell of paper.
  func at(_ column: Double, _ row: Double) -> Double {
    base + perColumn * (column - middle) + perRow * (row - middle)
  }
}
