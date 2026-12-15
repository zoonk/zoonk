import Foundation

/// Main's `roundToTotal`: rows of exact amounts, each rounded so the rows add up to the rounded
/// total a screen writes over them. A total of "12 min" never sits over rows that add up to 11.
public func roundToTotal(_ parts: [Double]) -> [Int] {
  guard !parts.isEmpty else { return [] }
  let sum = parts.reduce(0, +)
  // JavaScript's `Math.round`, as main rounds the total: halves go up.
  let total = Int((sum + 0.5).rounded(.down))
  let exact = parts.map { sum > 0 ? Double(total) * $0 / sum : Double(total) / Double(parts.count) }
  let whole = exact.map { Int($0.rounded(.down)) }
  // Largest remainder, ties to the earlier row, as main's `apportion`.
  let extra = Set(
    exact.indices.sorted { first, second in
      let (a, b) = (exact[first] - Double(whole[first]), exact[second] - Double(whole[second]))
      return a != b ? a > b : first < second
    }
    .prefix(max(total - whole.reduce(0, +), 0)))

  return whole.indices.map { whole[$0] + (extra.contains($0) ? 1 : 0) }
}
