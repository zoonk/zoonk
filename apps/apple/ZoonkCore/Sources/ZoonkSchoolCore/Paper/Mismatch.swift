import Foundation

private let looksPerCell = 3
private let looks = markCells * looksPerCell
private let edgeWidth = 1 / Double(looksPerCell)

/// Not at the very edge, where a bright window behind the card glows over it.
private let lookPlaces = (0..<(looks * looks)).map {
  PaperPoint(
    (Double($0 % looks) + 0.5) / Double(looksPerCell),
    (Double($0 / looks) + 0.5) / Double(looksPerCell))
}.filter {
  min($0.x, $0.y) > edgeWidth && max($0.x, $0.y) < Double(markCells) - edgeWidth
}

private let blurs = [0.12, 0.25, 0.4]

/// One pattern turned one way, as +1 for paper and -1 for ink, and what it looks like in a more and
/// more blurred picture.
struct Turned: Sendable {
  let cells: [Double]
  let looks: [[Double]]

  init(_ cells: [Double]) {
    self.cells = cells
    looks = blurReaches.map { drawBlurred(cells, $0) }
  }
}

/// How far the picture is from what this pattern would look like here, from 0. A card half behind
/// another can show a whole frame that's too short, and read as another card: its cells then end where
/// the pattern's don't.
func mismatch(_ image: GrayImage, _ light: Light, _ matrix: Homography, _ pattern: Turned) -> Double
{
  let seen = lookPlaces.map { place in
    let point = matrix.map(place.x, place.y)
    return light.level(image.sample(point.x, point.y), place.x + 0.5, place.y + 0.5).clamped(-1, 1)
  }

  return pattern.looks.map { expected in
    var sum = 0.0
    for i in seen.indices { sum += abs(seen[i] - expected[i]) }
    return sum / 2 / Double(seen.count)
  }.min() ?? 1
}

/// How much of each cell a look takes in, for each blur: the same for every pattern.
private let blurReaches = blurs.map { blur in
  lookPlaces.map { (across: reach($0.x, blur), down: reach($0.y, blur)) }
}

private func reach(_ x: Double, _ blur: Double) -> [Double] {
  (0..<span).map {
    let from = $0 == 0 ? -10 : Double($0 - 1)
    let to = $0 == span - 1 ? 20 : Double($0)
    return edge((to - x) / blur) - edge((from - x) / blur)
  }
}

private func drawBlurred(_ pattern: [Double], _ reaches: [(across: [Double], down: [Double])])
  -> [Double]
{
  let levels = places.map { at in
    if isPaper(at) { return 1.0 }
    return isFrame(at) ? -1.0 : pattern[(at / span - 2) * innerCells + at % span - 2]
  }

  return reaches.map { across, down in
    var sum = 0.0
    for place in levels.indices { sum += levels[place] * across[place % span] * down[place / span] }
    return sum
  }
}

/// How much of a blurred edge has passed by here: a close stand-in for the Gaussian integral.
private func edge(_ at: Double) -> Double { 1 / (1 + exp(-1.7 * at)) }
