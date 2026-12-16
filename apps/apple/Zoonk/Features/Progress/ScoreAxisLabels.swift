import SwiftUI

struct ScoreAxisLabel: Equatable {
  let index: Int
  let anchor: UnitPoint
}

/// As many evenly spread points as have room for their label, both ends included. An end's label
/// sits wholly inside the plot, so it takes half a label more than one centered on its point.
func scoreAxisLabels(count: Int, width: Double, labelWidth: Double) -> [ScoreAxisLabel] {
  guard count > 1 else { return count == 1 ? [ScoreAxisLabel(index: 0, anchor: .topLeading)] : [] }

  let step = width / Double(count - 1)

  func spread(_ slots: Int) -> [Int] {
    (0..<slots).map { Int((Double($0) * Double(count - 1) / Double(slots - 1)).rounded()) }
  }

  func fits(_ indices: [Int]) -> Bool {
    zip(indices, indices.dropFirst()).allSatisfy { previous, next in
      let ends = (previous == 0 ? 0.5 : 0) + (next == count - 1 ? 0.5 : 0)
      return Double(next - previous) * step >= labelWidth * (1 + ends)
    }
  }

  let indices = (2...count).reversed().map(spread).first(where: fits) ?? [0, count - 1]

  return indices.map { index in
    ScoreAxisLabel(
      index: index,
      anchor: index == 0 ? .topLeading : index == count - 1 ? .topTrailing : .top)
  }
}
