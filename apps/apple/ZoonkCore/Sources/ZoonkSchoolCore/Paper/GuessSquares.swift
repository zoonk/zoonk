private let minSide = 10.0
private let maxStretch = 2.2

/// Every place in an outline where a square's side could be: a straight piece with a corner at each
/// end. One whole side is enough, so a thumb over the others, or a dark sleeve joined to them, still
/// leaves a guess. Corners go clockwise from the start of the side.
func guessSquares(_ outline: [PaperPoint]) -> [[PaperPoint]] {
  let points = joinStraightPieces(outline)
  let count = points.count
  guard count >= 4 else { return [] }

  if count == 4 {
    let isSquare = (0..<4).allSatisfy {
      isCorner(points[($0 + 3) % 4], points[$0], points[($0 + 1) % 4])
    }
    return isSquare && distance(points[0], points[1]) >= minSide ? [points] : []
  }

  return (0..<count).flatMap {
    guessFromSide(
      points[($0 + count - 1) % count], points[$0], points[($0 + 1) % count],
      points[($0 + 2) % count])
  }
}

private func guessFromSide(
  _ before: PaperPoint, _ start: PaperPoint, _ end: PaperPoint, _ after: PaperPoint
) -> [[PaperPoint]] {
  let side = distance(start, end)
  guard side >= minSide, isCorner(before, start, end), isCorner(start, end, after) else {
    return []
  }

  let left = distance(start, before)
  let right = distance(end, after)
  let leftFits = left < side * maxStretch && left * maxStretch > side
  let rightFits = right < side * maxStretch && right * maxStretch > side

  if leftFits, rightFits, max(left, right) < 1.35 * min(left, right) {
    return [[start, end, after, before]]
  }

  let other =
    leftFits || rightFits ? max(leftFits ? left : 0, rightFits ? right : 0) : side

  return (other == side ? [side] : [side, other]).map { depth in
    [start, end, along(end, depth, toward: after), along(start, depth, toward: before)]
  }
}

private func along(_ from: PaperPoint, _ length: Double, toward: PaperPoint) -> PaperPoint {
  let scale = length / distance(from, toward)
  return PaperPoint(from.x + (toward.x - from.x) * scale, from.y + (toward.y - from.y) * scale)
}

@inline(__always)
func distance(_ a: PaperPoint, _ b: PaperPoint) -> Double { hypotenuse(a.x - b.x, a.y - b.y) }

private func isCorner(_ before: PaperPoint, _ at: PaperPoint, _ after: PaperPoint) -> Bool {
  cross(before, at, after) > abs(dot(before, at, after))
}

private func cross(_ before: PaperPoint, _ at: PaperPoint, _ after: PaperPoint) -> Double {
  (at.x - before.x) * (after.y - at.y) - (at.y - before.y) * (after.x - at.x)
}

private func dot(_ before: PaperPoint, _ at: PaperPoint, _ after: PaperPoint) -> Double {
  (at.x - before.x) * (after.x - at.x) + (at.y - before.y) * (after.y - at.y)
}

/// Undoes what blur and bent paper do: a corner cut into two small turns, a side with a kink.
private func joinStraightPieces(_ outline: [PaperPoint]) -> [PaperPoint] {
  let count = outline.count
  let sharp = outline.indices.compactMap { i -> PaperPoint? in
    let point = outline[i]
    let before = outline[(i + count - 1) % count]
    let next = outline[(i + 1) % count]
    let after = outline[(i + 2) % count]
    // Of an outline with one corner, the one before the last is itself.
    let earlier = outline[(i + 2 * count - 2) % count]
    if isCutCorner(before, point, next, after) {
      return crossing(before, point, next, after) ?? point
    }
    return isCutCorner(earlier, before, point, next) ? nil : point
  }

  return sharp.indices.filter { i in
    let before = sharp[(i + sharp.count - 1) % sharp.count]
    let point = sharp[i]
    let next = sharp[(i + 1) % sharp.count]
    let cross = cross(before, point, next)
    let dot = dot(before, point, next)
    let length = distance(before, next)
    return !(dot > 0 && abs(cross) < 0.3 * dot && abs(cross) < 0.05 * length * length)
  }.map { sharp[$0] }
}

private func isCutCorner(
  _ before: PaperPoint, _ start: PaperPoint, _ end: PaperPoint, _ after: PaperPoint
) -> Bool {
  distance(start, end) * 4 < min(distance(before, start), distance(end, after))
}

private func crossing(
  _ before: PaperPoint, _ start: PaperPoint, _ end: PaperPoint, _ after: PaperPoint
) -> PaperPoint? {
  let ux = start.x - before.x
  let uy = start.y - before.y
  let vx = after.x - end.x
  let vy = after.y - end.y
  let cross = ux * vy - uy * vx
  guard abs(cross) >= 0.3 * hypotenuse(ux, uy) * hypotenuse(vx, vy) else { return nil }
  let scale = ((end.x - before.x) * vy - (end.y - before.y) * vx) / cross
  return PaperPoint(before.x + ux * scale, before.y + uy * scale)
}
