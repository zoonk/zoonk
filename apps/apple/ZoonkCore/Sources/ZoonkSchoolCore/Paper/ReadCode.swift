private struct Move {
  let x: Double
  let y: Double
}

/// Under half a cell, so a part never lands on its neighbor.
private let partReach = 0.75
private let partStep = 0.25
private let step = 0.5
private let farthest = 2.0

/// A curled page moves the code. One cell off looks just as crisp, and only its checks can tell.
private let tries = moves(within: farthest, by: step).enumerated().sorted {
  let (one, other) = (
    hypotenuse($0.element.x, $0.element.y), hypotenuse($1.element.x, $1.element.y)
  )
  return one == other ? $0.offset < $1.offset : one < other
}.map(\.element)
private let near = moves(within: partReach, by: partStep)
private let cells = Array(0..<(codeColumns * codeRows))

/// A fold can run through the code, so each quarter of it is lined up again on its own.
private let parts = (0..<4).map { part in cells.filter { partOf($0) == part } }

private struct CodeLook {
  let image: GrayImage
  let box: PaperBox
  let toPicture: PageMap

  func cell(_ at: Int, _ move: Move, _ spots: [Double]) -> Double {
    var sum = 0.0

    for across in spots {
      for down in spots {
        let point = toPicture.at(
          box.x + move.x + (Double(at % codeColumns) + across) * (box.width / Double(codeColumns)),
          box.y + move.y + (Double(at / codeColumns) + down) * (box.height / Double(codeRows)))
        sum += image.sample(point.x, point.y)
      }
    }

    return sum / Double(spots.count * spots.count)
  }
}

func readCode(_ image: GrayImage, _ box: PaperBox, _ toPicture: PageMap) -> SheetCode? {
  let look = CodeLook(image: image, box: box, toPicture: toPicture)

  for move in tries {
    let own = parts.map { bestNear(look, $0, move) }
    if let code = decodeSheetCode(findInk(cells.map { look.cell($0, own[partOf($0)], fullLook) })) {
      return code
    }
  }

  return nil
}

private func partOf(_ at: Int) -> Int {
  (at % codeColumns >= codeColumns / 2 ? 1 : 0) + (at / codeColumns >= codeRows / 2 ? 2 : 0)
}

private func moves(within reach: Double, by step: Double) -> [Move] {
  let steps = roundUp(reach / step)
  let width = 2 * steps + 1
  return (0..<(width * width)).map {
    Move(x: Double($0 % width - steps) * step, y: Double($0 / width - steps) * step)
  }
}

private func bestNear(_ look: CodeLook, _ cells: [Int], _ move: Move) -> Move {
  var best = move
  var bestSpread = -Double.infinity

  for one in near {
    let moved = Move(x: move.x + one.x, y: move.y + one.y)
    let spread = spread(look, cells, moved)

    if spread > bestSpread {
      bestSpread = spread
      best = moved
    }
  }

  return best
}

private let quickLook = [0.2, 0.8]
private let fullLook = [0.3, 0.5, 0.7]

private func spread(_ look: CodeLook, _ cells: [Int], _ move: Move) -> Double {
  let values = cells.map { look.cell($0, move, quickLook) }
  let mean = values.reduce(0, +) / Double(values.count)
  return values.reduce(0) { $0 + ($1 - mean) * ($1 - mean) }
}

private let reach = 3

private func findInk(_ values: [Double]) -> [Bool] {
  values.indices.map { at in
    let (column, row) = (at % codeColumns, at / codeColumns)
    var least = values[at]
    var most = values[at]

    for y in max(0, row - reach)...min(codeRows - 1, row + reach) {
      for x in max(0, column - reach)...min(codeColumns - 1, column + reach) {
        least = min(least, values[y * codeColumns + x])
        most = max(most, values[y * codeColumns + x])
      }
    }

    return values[at] < (least + most) / 2
  }
}
