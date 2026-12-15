import SwiftUI

/// Main's `ChapterCells`: the chapter the learner is in, a cell per lesson: done filled, the next
/// one outlined, the rest on the track.
struct ChapterCells: View {
  let cells: [PlanChapter.Cell]

  @ScaledMetric(relativeTo: .body) private var size = 8.0

  var body: some View {
    let done = cells.filter { $0 == .done || $0 == .known }.count

    FlowLayout(spacing: 3) {
      ForEach(Array(cells.enumerated()), id: \.offset) { _, cell in
        let shape = RoundedRectangle(cornerRadius: 2, style: .continuous)

        switch cell {
        case .done, .known:
          shape.fill(Color.success).frame(width: size, height: size)
        case .next:
          shape.strokeBorder(Color.success, lineWidth: 1).frame(width: size, height: size)
        case .todo:
          shape.fill(Color.surface3).frame(width: size, height: size)
        }
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "\(done) of \(cells.count) lessons done", tableName: "Plan",
        comment: "Spoken for the current chapter's cells: lessons done of its lessons"))
  }
}
