import Foundation

/// Main's `roundToTotal`: `values` rounded to `digits` so the parts on screen add up to the rounded
/// total written over them (largest remainder, ties to the earlier part), never a "35 min" over rows
/// that add up to 36.
func roundParts(_ values: [Double], digits: Int) -> [Double] {
  let scale = pow(10, Double(digits))
  let scaled = values.map { $0 * scale }
  let floors = scaled.map { $0.rounded(.down) }
  // JavaScript's `Math.round`, as main rounds the total: halves go up.
  let total = (scaled.reduce(0, +) + 0.5).rounded(.down)
  let missing = Int(total - floors.reduce(0, +))
  let bumped = Set(
    scaled.indices.sorted { first, second in
      let (a, b) = (scaled[first] - floors[first], scaled[second] - floors[second])
      return a != b ? a > b : first < second
    }
    .prefix(max(missing, 0)))

  return floors.indices.map { (floors[$0] + (bumped.contains($0) ? 1 : 0)) / scale }
}
