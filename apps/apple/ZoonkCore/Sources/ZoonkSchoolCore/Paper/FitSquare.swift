private let maxSamples = 16
private let minShare = 0.3

/// Of 4, for sides that are straight edges from end to end.
private let minTotalShare = 3.0
private let edgeShare = 0.4
private let minStep = 10.0

private struct Line {
  let share: Double
  let x: Double
  let y: Double
  let dx: Double
  let dy: Double
}

/// Moves a rough square onto the black frame's outer edge. Each side is the line most of its edge
/// points agree on, so the ones a finger covers don't pull it.
func fitSquare(_ image: GrayImage, _ square: [PaperPoint]) -> [PaperPoint]? {
  guard let contrast = contrastInside(image, square),
    let rough = fitOnce(image, contrast, reach: 0.13, square)
  else {
    return nil
  }

  return fitOnce(image, contrast, reach: 0.07, rough)
}

private let outside = 0.055
private let insideEdge = 0.083
private let looksPerSide = 5

/// Every pattern has 6 to 10 paper cells. A rough square can miss a few.
private let minBright = 4
private let maxBright = 14
private let minLooks = 13
private let minLookStep = 10.0

/// How much brighter paper is than ink here. Nil when the square isn't mostly darker just inside its
/// edge than outside, which ends most guesses.
private func contrastInside(_ image: GrayImage, _ square: [PaperPoint]) -> Double? {
  let (topLeft, topRight, bottomRight, bottomLeft) = (square[0], square[1], square[2], square[3])

  func brightness(_ across: Double, _ down: Double) -> Double {
    let topX = topLeft.x + (topRight.x - topLeft.x) * across
    let topY = topLeft.y + (topRight.y - topLeft.y) * across
    let bottomX = bottomLeft.x + (bottomRight.x - bottomLeft.x) * across
    let bottomY = bottomLeft.y + (bottomRight.y - bottomLeft.y) * across
    return image.sample(topX + (bottomX - topX) * down, topY + (bottomY - topY) * down)
  }

  var looks = 0
  var ink = 0.0

  for i in 0..<looksPerSide {
    let along = (Double(i) + 0.5) / Double(looksPerSide)
    let top = brightness(along, insideEdge)
    let bottom = brightness(along, 1 - insideEdge)
    let left = brightness(insideEdge, along)
    let right = brightness(1 - insideEdge, along)
    ink += top + bottom + left + right
    if brightness(along, -outside) - top >= minLookStep { looks += 1 }
    if brightness(along, 1 + outside) - bottom >= minLookStep { looks += 1 }
    if brightness(-outside, along) - left >= minLookStep { looks += 1 }
    if brightness(1 + outside, along) - right >= minLookStep { looks += 1 }
  }

  guard looks >= minLooks else { return nil }
  let usualInk = ink / Double(4 * looksPerSide)
  var bright = 0
  var sum = 0.0

  for at in 0..<(innerCells * innerCells) {
    let value = brightness(
      (Double(at % innerCells) + 1.5) / Double(markCells),
      (Double(at / innerCells) + 1.5) / Double(markCells))

    if value > usualInk + minLookStep {
      bright += 1
      sum += value
    }
  }

  return (minBright...maxBright).contains(bright) ? sum / Double(bright) - usualInk : nil
}

private func fitOnce(
  _ image: GrayImage, _ contrast: Double, reach: Double, _ square: [PaperPoint]
) -> [PaperPoint]? {
  let lines = (0..<4).map {
    fitSide(image, contrast, reach: reach, from: square[$0], to: square[($0 + 1) % 4])
  }
  guard lines.reduce(0, { $0 + $1.share }) >= minTotalShare else { return nil }
  var corners: [PaperPoint] = []

  for i in 0..<4 {
    guard let corner = meet(lines[(i + 3) % 4], lines[i]) else { return nil }
    corners.append(corner)
  }

  return isSquarish(corners) ? corners : nil
}

private func fitSide(
  _ image: GrayImage, _ contrast: Double, reach: Double, from start: PaperPoint, to end: PaperPoint
) -> Line {
  let side = distance(start, end)
  let dx = (end.x - start.x) / side
  let dy = (end.y - start.y) / side
  let samples = roundUp(side / 1.5).clamped(8, maxSamples)
  let range = max(2, side * reach)
  var found: [(along: Double, offset: Double)] = []
  found.reserveCapacity(samples)

  for i in 0..<samples {
    let along = side * (0.06 + 0.88 * (Double(i) + 0.5) / Double(samples))

    // Clockwise with y down, outside is to the left of the direction of travel.
    if let offset = findEdge(
      image, contrast, nx: dy, ny: -dx, range: range, x: start.x + dx * along,
      y: start.y + dy * along)
    {
      found.append((along, offset))
    }
  }

  guard let line = agree(found, tolerance: max(0.6, side * 0.012)),
    Double(line.count) >= Double(samples) * minShare
  else {
    return Line(share: 0, x: start.x, y: start.y, dx: dx, dy: dy)
  }

  let slope = hypotenuse(1, line.slope)
  return Line(
    share: Double(line.count) / Double(samples), x: start.x + dy * line.base,
    y: start.y - dx * line.base, dx: (dx + dy * line.slope) / slope,
    dy: (dy - dx * line.slope) / slope)
}

private func findEdge(
  _ image: GrayImage, _ contrast: Double, nx: Double, ny: Double, range: Double, x: Double,
  y: Double
) -> Double? {
  let step = max(0.5, range / 12)
  let steps = Int((range / step).rounded(.up))
  let gap = max(1, roundUp(1 / step))

  // About 30 numbers for each of a side's samples: on the stack, a guess costs no memory.
  return withUnsafeTemporaryAllocation(of: Double.self, capacity: 2 * (steps + gap) + 1) { values in
    for at in 0..<(2 * (steps + gap) + 1) {
      let i = Double(at - steps - gap)
      values[at] = image.sample(x + nx * i * step, y + ny * i * step)
    }

    let count = 2 * steps + 1
    func rise(_ at: Int) -> Double { values[at + 2 * gap] - values[at] }

    // Past the thin paper edge, a bright window can be a far steeper rise than ink to paper is.
    var highest = rise(0)
    for at in 1..<count { highest = max(highest, rise(at)) }
    let enough = max(min(highest, contrast) * edgeShare, minStep)

    for at in 0..<count {
      let best = rise(at)
      guard best >= enough, best >= (at > 0 ? rise(at - 1) : 0),
        best >= (at + 1 < count ? rise(at + 1) : 0)
      else {
        continue
      }

      let before = at > 0 ? rise(at - 1) : best
      let after = at + 1 < count ? rise(at + 1) : best
      let bend = before - 2 * best + after
      let shift = bend < 0 ? 0.5 * (before - after) / bend : 0
      return (Double(at - steps) + shift) * step
    }

    return nil
  }
}

private struct Agreed {
  var base = 0.0
  var count = 0
  var slope = 0.0
}

private func agree(_ found: [(along: Double, offset: Double)], tolerance: Double) -> Agreed? {
  var best = Agreed()

  for i in found.indices {
    for j in stride(from: i + 2, to: found.count, by: 1) {
      let slope = (found[j].offset - found[i].offset) / (found[j].along - found[i].along)
      guard abs(slope) < 0.35 else { continue }
      let base = found[i].offset - slope * found[i].along
      var count = 0
      for one in found where abs(one.offset - base - slope * one.along) < tolerance { count += 1 }
      if count > best.count { best = Agreed(base: base, count: count, slope: slope) }
    }
  }

  return best.count < 3 ? nil : leastSquares(found, best, tolerance: tolerance)
}

private func leastSquares(
  _ found: [(along: Double, offset: Double)], _ best: Agreed, tolerance: Double
) -> Agreed {
  var sumX = 0.0
  var sumY = 0.0
  var sumXX = 0.0
  var sumXY = 0.0

  for (x, y) in found where abs(y - best.base - best.slope * x) < tolerance {
    sumX += x
    sumY += y
    sumXX += x * x
    sumXY += x * y
  }

  let count = Double(best.count)
  let spread = count * sumXX - sumX * sumX
  guard spread >= 1e-6 else { return best }
  let slope = (count * sumXY - sumX * sumY) / spread
  return Agreed(base: (sumY - slope * sumX) / count, count: best.count, slope: slope)
}

private func meet(_ a: Line, _ b: Line) -> PaperPoint? {
  let cross = a.dx * b.dy - a.dy * b.dx
  guard abs(cross) >= 0.4 else { return nil }
  let along = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / cross
  return PaperPoint(a.x + a.dx * along, a.y + a.dy * along)
}

private func isSquarish(_ corners: [PaperPoint]) -> Bool {
  let sides = corners.indices.map { distance(corners[$0], corners[($0 + 1) % 4]) }
  guard let shortest = sides.min(), let longest = sides.max() else { return false }
  return shortest > 8 && longest < 3 * shortest
}
