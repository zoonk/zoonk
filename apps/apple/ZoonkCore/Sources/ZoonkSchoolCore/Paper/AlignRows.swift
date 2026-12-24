import Foundation

struct AlignedRow {
  let column: Int
  /// Circles stand where none was printed, so the row could be its neighbor.
  let isLost: Bool
  let spots: [Spot]
}

private struct Shift {
  let clarity: Double
  let x: Double
  let y: Double
}

private let farthest = 3.0
private let starts = [0, -2 * farthest, 2 * farthest]
private let maxChange = 2.0
private let firstStep = 0.5
private let fineStep = 0.12
private let fineSteps = 5
private let ownStep = 0.35
private let ownSteps = 4
private let angles = 12
private let circle = (0..<angles).map {
  PaperPoint(cos(2 * .pi * Double($0) / Double(angles)), sin(2 * .pi * Double($0) / Double(angles)))
}

/// Folds move bubbles too, so each row is found by its own printed circles.
func alignRows(_ image: GrayImage, _ rows: [BubbleRow], _ toPicture: PageMap) -> [AlignedRow] {
  let spots = rows.map { row in row.bubbles.map { Spot(toPicture, $0.x, $0.y) } }
  let columns = rows.map(columnOf)
  var shifts = [Shift](repeating: Shift(clarity: 0, x: 0, y: 0), count: rows.count)

  for column in Set(columns) {
    let places = rows.indices.filter { columns[$0] == column }
    for (at, shift) in alignColumn(image, places.map { spots[$0] }).enumerated() {
      shifts[places[at]] = shift
    }
  }

  let lost = lostColumns(image, rows, shifts, toPicture)
  return rows.indices.map {
    AlignedRow(
      column: columns[$0], isLost: lost.contains(columns[$0]),
      spots: alignBubbles(image, spots[$0], shifts[$0]))
  }
}

/// Paper bends little from one row to the next, so each row's search starts where the row above was
/// found. A fold can move a whole column by a row, so the first row tries three places, and the column
/// goes where the most printed circles line up.
private func alignColumn(_ image: GrayImage, _ rows: [[Spot]]) -> [Shift] {
  var best: [Shift] = []
  var bestClarity = -Double.infinity

  for startDown in starts {
    var shifts: [Shift] = []

    for row in rows {
      let around = shifts.last ?? Shift(clarity: 0, x: 0, y: startDown)
      let steps = roundUp((shifts.isEmpty ? farthest : maxChange) / firstStep)
      let rough = bestShift(image, row, around, step: firstStep, steps: steps)
      shifts.append(bestShift(image, row, rough, step: fineStep, steps: fineSteps))
    }

    let clarity = shifts.reduce(0) { $0 + $1.clarity }

    if clarity > bestClarity {
      bestClarity = clarity
      best = shifts
    }
  }

  return best
}

/// A fold can bend one row in the middle. The bubble that shows best holds the row's place, and each
/// one beside it starts from the one before.
private func alignBubbles(_ image: GrayImage, _ row: [Spot], _ around: Shift) -> [Spot] {
  func align(_ spot: Spot, from start: Shift) -> Shift {
    let rough = bestShift(image, [spot], start, step: ownStep, steps: ownSteps)
    return bestShift(image, [spot], rough, step: fineStep, steps: 2)
  }

  var own = row.map { align($0, from: around) }
  var clearest = 0
  for i in own.indices where own[i].clarity > own[clearest].clarity { clearest = i }
  for i in stride(from: clearest + 1, to: row.count, by: 1) {
    own[i] = clearer(own[i], align(row[i], from: own[i - 1]))
  }
  for i in stride(from: clearest - 1, through: 0, by: -1) {
    own[i] = clearer(own[i], align(row[i], from: own[i + 1]))
  }

  return zip(row, own).map { spot, shift in
    Spot(across: spot.across, down: spot.down, middle: spot.point(shift.x, shift.y))
  }
}

private func clearer(_ one: Shift, _ other: Shift) -> Shift {
  other.clarity > one.clarity ? other : one
}

private func columnOf(_ row: BubbleRow) -> Int { roundUp(row.bubbles[0].x) }

/// A column read one row or one choice off still looks right, except at its ends: a printed circle is
/// left over where the page has none.
private func lostColumns(
  _ image: GrayImage, _ rows: [BubbleRow], _ shifts: [Shift], _ toPicture: PageMap
) -> Set<Int> {
  let printed = rows.flatMap(\.bubbles)

  return Set(
    rows.indices.filter { i in
      let row = rows[i].bubbles
      let left = row[0]
      let right = row[row.count - 1]
      let beside = [
        PaperPoint(left.x - bubbleStep, left.y), PaperPoint(right.x + bubbleStep, right.y),
      ]
      let over = row.flatMap {
        [PaperPoint($0.x, $0.y - rowHeight), PaperPoint($0.x, $0.y + rowHeight)]
      }

      return (beside + over)
        .filter { place in !printed.contains { distance($0, place) < 2 * bubbleRadius } }
        .contains { isCircle(image, shifts[i], Spot(toPicture, $0.x, $0.y)) }
    }.map { columnOf(rows[$0]) })
}

private let circleReach = 0.8
private let minCircleSides = 11
private let minCircleStep = 12.0

private func isCircle(_ image: GrayImage, _ shift: Shift, _ spot: Spot) -> Bool {
  for i in -2...2 {
    for j in -2...2 {
      let x = shift.x + Double(j) / 2 * circleReach
      let y = shift.y + Double(i) / 2 * circleReach
      let sides = circle.count { stepAt(image, spot, $0, x, y) > minCircleStep }
      if sides >= minCircleSides { return true }
    }
  }

  return false
}

private func bestShift(
  _ image: GrayImage, _ row: [Spot], _ around: Shift, step: Double, steps: Int
) -> Shift {
  var best = Shift(clarity: -.infinity, x: around.x, y: around.y)

  for i in -steps...steps {
    for j in -steps...steps {
      let x = around.x + Double(j) * step
      let y = around.y + Double(i) * step
      var clarity = 0.0
      for spot in row { for side in circle { clarity += stepAt(image, spot, side, x, y) } }
      if clarity > best.clarity { best = Shift(clarity: clarity, x: x, y: y) }
    }
  }

  return best
}

private let justOutside = bubbleRadius + 0.7

@inline(__always)
private func stepAt(_ image: GrayImage, _ spot: Spot, _ side: PaperPoint, _ x: Double, _ y: Double)
  -> Double
{
  let on = spot.point(x + side.x * bubbleRadius, y + side.y * bubbleRadius)
  let off = spot.point(x + side.x * justOutside, y + side.y * justOutside)
  return image.sample(off.x, off.y) - image.sample(on.x, on.y)
}
