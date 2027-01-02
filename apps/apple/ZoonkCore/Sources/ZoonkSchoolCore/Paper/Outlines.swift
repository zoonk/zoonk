private let isDark: UInt8 = 1
private let isSeen: UInt8 = 2
private let minSteps = 24

/// Corner points as x, y pairs. The list is reused from one outline to the next.
struct Outline {
  private(set) var list: [Int32] = []

  var count: Int { list.count / 2 }

  init() { list.reserveCapacity(1 << 16) }

  @inline(__always)
  func x(_ index: Int) -> Int { Int(list[2 * index]) }
  @inline(__always)
  func y(_ index: Int) -> Int { Int(list[2 * index + 1]) }

  @inline(__always)
  mutating func add(_ x: Int, _ y: Int) {
    list.append(Int32(truncatingIfNeeded: x))
    list.append(Int32(truncatingIfNeeded: y))
  }

  mutating func clear() { list.removeAll(keepingCapacity: true) }
}

/// Walks every border between dark and light once, keeping dark on the right.
func walkOutlines(
  _ pixels: [UInt8], width: Int, height: Int, onOutline: (borrowing Outline) -> Void
) {
  var pixels = pixels
  var outline = Outline()

  pixels.withUnsafeMutableBufferPointer { dark in
    for y in 1..<(height - 1) {
      let line = y * width

      for at in (line + 1)..<(line + width) where dark[at] == isDark && dark[at - 1] & isDark == 0 {
        walkOne(dark, width: width, startX: at - line, startY: y, &outline)
        if outline.count >= minSteps { onOutline(outline) }
      }
    }
  }
}

private func walkOne(
  _ dark: UnsafeMutableBufferPointer<UInt8>, width: Int, startX: Int, startY: Int,
  _ outline: inout Outline
) {
  outline.clear()
  var x = startX
  var y = startY + 1
  var dx = 0
  var dy = -1

  repeat {
    outline.add(x, y)
    if dy == -1 { dark[(y - 1) * width + x] |= isSeen }
    x += dx
    y += dy
    // The two pixels ahead: `right` touches the dark side, `left` the light side.
    let right = (y + ((dy + dx - 1) >> 1)) * width + x + ((dx - dy - 1) >> 1)
    let left = (y + ((dy - dx - 1) >> 1)) * width + x + ((dx + dy - 1) >> 1)
    let turned = dx

    if dark[right] & isDark == 0 {
      dx = -dy
      dy = turned
    } else if dark[left] & isDark != 0 {
      dx = dy
      dy = -turned
    }
  } while x != startX || y != startY + 1 || dy != -1 || dx != 0
}

private let tolerance = 1.6

func simplify(_ outline: borrowing Outline) -> [PaperPoint] {
  let first = farthest(outline, from: 0)
  let second = farthest(outline, from: first)
  let start = min(first, second)
  let end = max(first, second)
  var kept = [start]
  splitBetween(outline, start, end, &kept)
  kept.append(end)
  splitBetween(outline, end, start + outline.count, &kept)
  let count = outline.count
  var points: [PaperPoint] = []
  points.reserveCapacity(kept.count)
  for at in kept {
    points.append(
      PaperPoint(Double(outline.x(at % count)) - 0.5, Double(outline.y(at % count)) - 0.5))
  }
  return points
}

private func farthest(_ outline: borrowing Outline, from: Int) -> Int {
  let x = outline.x(from)
  let y = outline.y(from)
  var best = from
  var bestDistance = -1

  for i in 0..<outline.count {
    let away = outline.x(i) - x
    let down = outline.y(i) - y
    let distance = away * away + down * down

    if distance > bestDistance {
      bestDistance = distance
      best = i
    }
  }

  return best
}

private func splitBetween(
  _ outline: borrowing Outline, _ start: Int, _ end: Int, _ kept: inout [Int]
) {
  guard end - start >= 2 else { return }
  let count = outline.count
  let ax = outline.x(start % count)
  let ay = outline.y(start % count)
  let dx = outline.x(end % count) - ax
  let dy = outline.y(end % count) - ay
  let length = hypotenuse(Double(dx), Double(dy))
  var farthest = -1
  var distance = tolerance * (length == 0 ? 1 : length)

  for i in (start + 1)..<end {
    let at = i >= count ? i - count : i
    let px = outline.x(at) - ax
    let py = outline.y(at) - ay
    let away =
      length == 0 ? hypotenuse(Double(px), Double(py)) : Double(abs(px * dy - py * dx))

    if away > distance {
      distance = away
      farthest = i
    }
  }

  if farthest != -1 {
    splitBetween(outline, start, farthest, &kept)
    kept.append(farthest)
    splitBetween(outline, farthest, end, &kept)
  }
}

@inline(__always)
func hypotenuse(_ x: Double, _ y: Double) -> Double { (x * x + y * y).squareRoot() }
