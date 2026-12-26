/// Row-major 3 by 3, with the last number fixed at 1.
struct Homography {
  private let a, b, c, d, e, f, g, h: Double

  @inline(__always)
  func map(_ x: Double, _ y: Double) -> PaperPoint {
    let under = g * x + h * y + 1
    return PaperPoint((a * x + b * y + c) / under, (d * x + e * y + f) / under)
  }

  /// Least squares over four or more pairs, so extra corners average their errors out.
  init?(from: [PaperPoint], to: [PaperPoint]) {
    var rows = [[Double]](repeating: [Double](repeating: 0, count: 9), count: 8)

    func add(_ row: [Double]) {
      for i in 0..<8 { for j in 0..<9 { rows[i][j] += row[i] * row[j] } }
    }

    for (point, target) in zip(from, to) {
      let (x, y) = (point.x, point.y)
      add([x, y, 1, 0, 0, 0, -x * target.x, -y * target.x, target.x])
      add([0, 0, 0, x, y, 1, -x * target.y, -y * target.y, target.y])
    }

    for column in 0..<8 {
      var pivot = column
      for row in stride(from: column + 1, to: 8, by: 1)
      where abs(rows[row][column]) > abs(rows[pivot][column]) {
        pivot = row
      }
      rows.swapAt(pivot, column)
      let pivotRow = rows[column]
      guard abs(pivotRow[column]) >= 1e-9 else { return nil }

      for row in 0..<8 where row != column {
        let factor = rows[row][column] / pivotRow[column]
        for at in column..<9 { rows[row][at] -= factor * pivotRow[at] }
      }
    }

    let found = (0..<8).map { rows[$0][8] / rows[$0][$0] }
    (a, b, c, d) = (found[0], found[1], found[2], found[3])
    (e, f, g, h) = (found[4], found[5], found[6], found[7])
  }
}
