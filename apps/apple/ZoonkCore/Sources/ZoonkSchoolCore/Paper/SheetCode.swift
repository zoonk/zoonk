/// What a printed sheet says about itself. None of it names a student.
public struct SheetCode: Hashable, Sendable {
  public let test: Int
  public let student: Int
  public let version: Int
  public let page: Int
  public let paper: PaperSize

  public init(test: Int, student: Int, version: Int, page: Int, paper: PaperSize) {
    self.test = test
    self.student = student
    self.version = version
    self.page = page
    self.paper = paper
  }
}

private let dataBytes = 11
private let repairBytes = 8
private let length = dataBytes + 2 + repairBytes
private let maxRepairs = repairBytes / 2

/// The code's cells row by row, true for ink. Up to 4 of its 21 bytes can be hidden or stained.
func decodeSheetCode(_ cells: [Bool]) -> SheetCode? {
  let received = (0..<length).map { byte in
    (byte * 8..<byte * 8 + 8).reduce(0) { $0 * 2 + (cells[$1] != isFlipped($1) ? 1 : 0) }
  }
  guard let whole = repair(received),
    checksum(whole) == whole[dataBytes] * 256 + whole[dataBytes + 1]
  else {
    return nil
  }

  func number(_ bytes: Range<Int>) -> Int { bytes.reduce(0) { $0 * 256 + whole[$1] } }

  return SheetCode(
    test: number(0..<6), student: number(6..<9), version: whole[9], page: whole[10] >> 1,
    paper: whole[10] % 2 == 1 ? .letter : .a4)
}

/// Breaks up runs of zeros, so the code never has a large empty or solid part.
private func isFlipped(_ at: Int) -> Bool { (at % codeColumns + at / codeColumns) % 2 == 0 }

/// CRC-16/CCITT over the data.
private func checksum(_ whole: [Int]) -> Int {
  var sum = 0xffff

  for at in 0..<dataBytes {
    sum ^= whole[at] << 8
    for _ in 0..<8 { sum = ((sum << 1) ^ (sum & 0x8000 == 0 ? 0 : 0x1021)) & 0xffff }
  }

  return sum
}

/// Reed-Solomon over bytes, with the field QR codes use.
private enum Field {
  private static let tables: (exponents: [Int], logarithms: [Int]) = {
    var exponents = [Int](repeating: 0, count: 512)
    var logarithms = [Int](repeating: 0, count: 256)
    var value = 1

    for i in 0..<255 {
      exponents[i] = value
      exponents[i + 255] = value
      logarithms[value] = i
      value = value & 128 != 0 ? (value << 1) ^ 285 : value << 1
    }

    return (exponents, logarithms)
  }()

  static func power(_ of: Int) -> Int { tables.exponents[of] }

  static func multiply(_ a: Int, _ b: Int) -> Int {
    a == 0 || b == 0 ? 0 : tables.exponents[tables.logarithms[a] + tables.logarithms[b]]
  }

  static func inverse(_ a: Int) -> Int { tables.exponents[255 - tables.logarithms[a]] }

  /// Highest power first.
  static func evaluate(_ polynomial: [Int], _ x: Int) -> Int {
    polynomial.reduce(0) { multiply($0, x) ^ $1 }
  }
}

/// Tries every way the bytes could be wrong in up to 4 places (Peterson, Gorenstein, Zierler).
private func repair(_ received: [Int]) -> [Int]? {
  let syndromes = (0..<repairBytes).map { Field.evaluate(received, Field.power($0)) }
  if syndromes.allSatisfy({ $0 == 0 }) { return received }

  for count in stride(from: maxRepairs, to: 0, by: -1) {
    if let locator = solve((0..<count).map { Array(syndromes[$0...($0 + count)]) }) {
      return repair(received, at: locator, syndromes)
    }
  }

  return nil
}

private func repair(_ received: [Int], at locator: [Int], _ syndromes: [Int]) -> [Int]? {
  // The locator's roots are the powers of the wrong places, counted from the last byte.
  let polynomial = [1] + locator.reversed()
  let places = (0..<length).filter { Field.evaluate(polynomial, Field.power($0)) == 0 }
  guard places.count == locator.count,
    let sizes = solve(
      places.indices.map { row in
        places.map { Field.power($0 * row % 255) } + [syndromes[row]]
      })
  else {
    return nil
  }

  var whole = received
  for (i, power) in places.enumerated() { whole[length - 1 - power] ^= sizes[i] }
  return (0..<repairBytes).allSatisfy { Field.evaluate(whole, Field.power($0)) == 0 } ? whole : nil
}

private func solve(_ rows: [[Int]]) -> [Int]? {
  var table = rows

  for column in table.indices {
    guard let pivot = (column..<table.count).first(where: { table[$0][column] != 0 }) else {
      return nil
    }

    let scale = Field.inverse(table[pivot][column])
    let pivotRow = table[pivot].map { Field.multiply($0, scale) }
    table[pivot] = table[column]
    table[column] = pivotRow

    for i in table.indices where i != column && table[i][column] != 0 {
      let factor = table[i][column]
      for at in table[i].indices { table[i][at] ^= Field.multiply(pivotRow[at], factor) }
    }
  }

  return table.compactMap(\.last)
}
