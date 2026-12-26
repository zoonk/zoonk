private let tile = 4
private let minContrast = 24
private let darkShare = 0.33

/// 1 where a pixel is darker than a third of the way from the darkest to the brightest near it. A flat
/// area counts as light. The cut sits low so paper stays light beside a window, and most hands stay
/// light beside ink.
func findDarkPixels(_ image: GrayImage) -> [UInt8] {
  let (width, height) = (image.width, image.height)
  let columns = width / tile
  let rows = height / tile
  let (low, high) = tileRanges(image, columns, rows)
  let darkest = spread(low, columns, rows) { min($0, $1) }
  let brightest = spread(high, columns, rows) { max($0, $1) }

  return [UInt8](unsafeUninitializedCapacity: width * height) { dark, count in
    count = width * height
    dark.initialize(repeating: 0)

    for row in 0..<rows {
      for column in 0..<columns {
        let at = row * columns + column
        let contrast = brightest[at] - darkest[at]
        let limit = darkest[at] + Int((Double(contrast) * darkShare).rounded(.up))
        if contrast < minContrast || low[at] >= limit { continue }
        let start = row * tile * width + column * tile

        for line in 0..<tile {
          let first = start + line * width
          for pixel in first..<(first + tile) where image[pixel] < limit { dark[pixel] = 1 }
        }
      }
    }

    // An outline never runs off the picture.
    for x in 0..<width {
      dark[x] = 0
      dark[(height - 1) * width + x] = 0
    }
    for y in 0..<height {
      dark[y * width] = 0
      dark[y * width + width - 1] = 0
    }
  }
}

private func tileRanges(_ image: GrayImage, _ columns: Int, _ rows: Int) -> ([Int], [Int]) {
  var low = [Int](repeating: 255, count: columns * rows)
  var high = [Int](repeating: 0, count: columns * rows)

  for y in stride(from: 0, to: rows * tile, by: 2) {
    let line = y * image.width
    let tiles = y / tile * columns

    for column in 0..<columns {
      var (least, most) = (low[tiles + column], high[tiles + column])

      for at in (line + column * tile)..<(line + column * tile + tile) {
        let value = image[at]
        least = min(least, value)
        most = max(most, value)
      }

      low[tiles + column] = least
      high[tiles + column] = most
    }
  }

  return (low, high)
}

@inline(__always)
private func spread(_ tiles: [Int], _ columns: Int, _ rows: Int, pick: (Int, Int) -> Int) -> [Int] {
  var across = tiles

  for i in tiles.indices {
    let column = i % columns
    if column > 0 { across[i] = pick(across[i], tiles[i - 1]) }
    if column < columns - 1 { across[i] = pick(across[i], tiles[i + 1]) }
  }

  var both = across

  for i in tiles.indices {
    if i >= columns { both[i] = pick(both[i], across[i - columns]) }
    if i < (rows - 1) * columns { both[i] = pick(both[i], across[i + columns]) }
  }

  return both
}
