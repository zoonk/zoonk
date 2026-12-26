private let minContrast = 20.0

/// Of the 6 cells along a side: a thumb can cover one of the frame, and two thumbs the paper.
private let minFrame = 5
private let minPaper = 4
private let minBrightCells = 5

/// How much light falls where on a mark. `cells` are its 16 inner ones from -1, ink, to 1, paper.
struct Light {
  let cells: [Double]
  private let level: (_ brightness: Double, _ column: Double, _ row: Double) -> Double

  init(
    _ seen: [Double],
    level: @escaping (_ brightness: Double, _ column: Double, _ row: Double) -> Double
  ) {
    cells = sharpen(
      seen.indices.map { level(seen[$0], Double($0 % span), Double($0 / span)) })
    self.level = level
  }

  /// The same for any brightness, `column` and `row` cells from the middle of the first paper.
  func level(_ brightness: Double, _ column: Double, _ row: Double) -> Double {
    level(brightness, column, row)
  }

  /// Light that's even or fades across the mark. Nil when there's no frame around it.
  static func even(_ seen: [Double]) -> Light? {
    let ink = median(framePlaces.map { seen[$0] })
    let light = brightInside(seen)
    guard light - ink >= minContrast else { return nil }
    let limit = ink + (light - ink) / 2
    // Glare can wipe out a whole row, and the frame then seems to start one cell late. The row it
    // would start from shows as ink where that side's paper should be.
    let isWhole = markSides.allSatisfy { side in
      side.frame.count { seen[$0] < limit } >= minFrame
        && side.paper.count { seen[$0] > limit } >= minPaper
    }
    guard isWhole else { return nil }

    let inkPlane = Plane(fitting: framePlaces.filter { seen[$0] < limit }, seen)
    let above = seen.indices.map {
      seen[$0] - inkPlane.at(Double($0 % span), Double($0 / span))
    }
    let white = brightInside(above)
    let bright = (insidePlaces + paperPlaces).filter {
      above[$0] > white * 0.65 && above[$0] < white * 1.35
    }
    guard bright.count >= minBrightCells else { return nil }
    let paperPlane = Plane(fitting: bright, above)

    return Light(seen) { brightness, column, row in
      2 * (brightness - inkPlane.at(column, row)) / max(paperPlane.at(column, row), 10) - 1
    }
  }

  /// A sunbeam or a projector can end in the middle of a card, so one limit can't tell ink from paper.
  /// Paper on both ends of a row, or of a column, then says how much light falls between them.
  static func across(_ seen: [Double], isByRow: Bool) -> Light? {
    let sides = markSides.map { side in
      (0..<markCells).map { i in
        let bright = seen[side.paper[i]]
        let next = max(
          i > 0 ? seen[side.paper[i - 1]] : 0, i < markCells - 1 ? seen[side.paper[i + 1]] : 0)
        return EdgeCell(
          ink: seen[side.frame[i]], paper: bright, isPaperFine: bright > next * 0.75)
      }
    }
    let all = sides.flatMap(\.self)
    let inkShare = median(all.map { $0.ink / max($0.paper, 1) })
    let isWhole = sides.allSatisfy { side in
      let faults = side.filter {
        !(1 - $0.ink / max($0.paper, 1) > (1 - inkShare) * minStepShare)
      }
      let ofFrame = faults.count { $0.isPaperFine }
      return ofFrame <= maxFrameFaults && faults.count - ofFrame <= maxPaperFaults
    }
    guard isWhole, median(all.map { $0.paper - $0.ink }) >= minContrast else { return nil }

    let papers = sides.map { $0.map(\.paper) }
    let first = isByRow ? papers[3] : papers[0]
    let last = isByRow ? papers[1] : papers[2]

    return Light(seen) { brightness, column, row in
      let across = isByRow ? column : row
      let along = isByRow ? row : column
      let place = (roundUp(along) - 1).clamped(0, markCells - 1)
      let share = across / Double(span - 1)
      let paper = max(first[place] * (1 - share) + last[place] * share, 1)
      return 2 * (brightness / paper - inkShare) / (1 - inkShare) - 1
    }
  }
}

private let minStepShare = 0.5
private let maxFrameFaults = 1
private let maxPaperFaults = 2

private struct EdgeCell {
  let ink: Double
  let paper: Double
  let isPaperFine: Bool
}

/// Every pattern has at least 6 paper cells, so the middle of the 6 brightest is paper.
private func brightInside(_ levels: [Double]) -> Double {
  let inside = insidePlaces.map { levels[$0] }.sorted(by: >)
  return (inside[2] + inside[3]) / 2
}

private let spread = 0.2
/// The paper around a mark can be thinner than a cell, so it's read close to the frame.
private let paperAway = 0.35

func readCells(_ image: GrayImage, _ matrix: Homography) -> [Double] {
  places.map { at in
    let x = paperCenter(at % span)
    let y = paperCenter(at / span)
    var sum = 0.0

    for i in -1...1 {
      for j in -1...1 {
        let point = matrix.map(x + Double(j) * spread, y + Double(i) * spread)
        sum += image.sample(point.x, point.y)
      }
    }

    return sum / 9
  }
}

private func paperCenter(_ index: Int) -> Double {
  switch index {
  case 0: -paperAway
  case span - 1: Double(markCells) + paperAway
  default: Double(index) - 0.5
  }
}

func median(_ values: [Double]) -> Double { values.sorted()[values.count >> 1] }

private let sharpening = 0.25

/// Blur mixes a small cell with the four beside it. This takes part of that back out.
private func sharpen(_ levels: [Double]) -> [Double] {
  (0..<(innerCells * innerCells)).map {
    let at = ($0 / innerCells + 2) * span + $0 % innerCells + 2
    let value = levels[at]
    let around = levels[at - 1] + levels[at + 1] + levels[at - span] + levels[at + span]
    return (value + sharpening * (value - around / 4)).clamped(-1, 1)
  }
}
