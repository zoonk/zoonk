/// From millimeters on the page to pixels in the picture.
///
/// Each corner mark says where it is and also how it leans, so a curled page is mapped by a smooth
/// surface that passes through all of them (a bicubic Hermite patch), not as if it were flat.
public struct PageMap: Sendable {
  private struct Bend {
    var perX = PaperPoint(0, 0)
    var perY = PaperPoint(0, 0)
    var shift = PaperPoint(0, 0)
  }

  private let place: @Sendable (Double, Double) -> PaperPoint

  /// For a page that's known to lie flat, as a test's drawing does.
  public init(_ place: @escaping @Sendable (_ x: Double, _ y: Double) -> PaperPoint) {
    self.place = place
  }

  init?(_ corners: [PaperBox], _ found: [Mark]) {
    let places = found.flatMap { cornersOf(corners[$0.index]) }
    let seen = found.flatMap(\.corners)
    guard let flat = Homography(from: places, to: seen),
      let back = Homography(from: seen, to: places)
    else {
      return nil
    }

    let bends = corners.enumerated().map { index, box in
      found.first { $0.index == index }.flatMap { Self.bend(back, box, $0) } ?? Bend()
    }
    let start = middle(corners[0])
    let end = middle(corners[2])
    let width = end.x - start.x
    let height = end.y - start.y

    place = { x, y in
      let across = ((x - start.x) / width).clamped(0, 1)
      let down = ((y - start.y) / height).clamped(0, 1)
      var shiftX = 0.0
      var shiftY = 0.0

      for index in bends.indices {
        let bend = bends[index]
        let isRight = index == 1 || index == 2
        let isLow = index >= 2
        let value = curveValue(across, isRight) * curveValue(down, isLow)
        let slopeX = curveSlope(across, isRight) * curveValue(down, isLow) * width
        let slopeY = curveValue(across, isRight) * curveSlope(down, isLow) * height
        shiftX += bend.shift.x * value + bend.perX.x * slopeX + bend.perY.x * slopeY
        shiftY += bend.shift.y * value + bend.perX.y * slopeX + bend.perY.y * slopeY
      }

      return flat.map(x + shiftX, y + shiftY)
    }
  }

  @inline(__always)
  public func at(_ x: Double, _ y: Double) -> PaperPoint { place(x, y) }

  private static func bend(_ back: Homography, _ box: PaperBox, _ corner: Mark) -> Bend? {
    guard let own = Homography(from: cornersOf(box), to: corner.corners) else { return nil }

    func shift(_ x: Double, _ y: Double) -> PaperPoint {
      let seen = own.map(x, y)
      let flat = back.map(seen.x, seen.y)
      return PaperPoint(flat.x - x, flat.y - y)
    }

    let center = middle(box)
    let reach = box.width / 2
    return Bend(
      perX: slope(
        shift(center.x - reach, center.y), shift(center.x + reach, center.y), box.width),
      perY: slope(
        shift(center.x, center.y - reach), shift(center.x, center.y + reach), box.width),
      shift: shift(center.x, center.y))
  }
}

private func curveValue(_ t: Double, _ isEnd: Bool) -> Double {
  isEnd ? t * t * (1 + 2 * (1 - t)) : (1 - t) * (1 - t) * (1 + 2 * t)
}

private func curveSlope(_ t: Double, _ isEnd: Bool) -> Double {
  isEnd ? -t * t * (1 - t) : t * (1 - t) * (1 - t)
}

private func slope(_ before: PaperPoint, _ after: PaperPoint, _ length: Double) -> PaperPoint {
  PaperPoint((after.x - before.x) / length, (after.y - before.y) / length)
}

private func middle(_ box: PaperBox) -> PaperPoint {
  PaperPoint(box.x + box.width / 2, box.y + box.height / 2)
}

private func cornersOf(_ box: PaperBox) -> [PaperPoint] {
  [
    PaperPoint(box.x, box.y), PaperPoint(box.x + box.width, box.y),
    PaperPoint(box.x + box.width, box.y + box.height), PaperPoint(box.x, box.y + box.height),
  ]
}

/// A place on the page and which way its millimeters run in the picture.
struct Spot {
  private static let reach = 3.0

  let across: PaperPoint
  let down: PaperPoint
  let middle: PaperPoint

  init(across: PaperPoint, down: PaperPoint, middle: PaperPoint) {
    self.across = across
    self.down = down
    self.middle = middle
  }

  init(_ toPicture: PageMap, _ x: Double, _ y: Double) {
    let reach = Self.reach
    across = slope(toPicture.at(x - reach, y), toPicture.at(x + reach, y), 2 * reach)
    down = slope(toPicture.at(x, y - reach), toPicture.at(x, y + reach), 2 * reach)
    middle = toPicture.at(x, y)
  }

  @inline(__always)
  func point(_ x: Double, _ y: Double) -> PaperPoint {
    PaperPoint(
      middle.x + across.x * x + down.x * y, middle.y + across.y * x + down.y * y)
  }
}
