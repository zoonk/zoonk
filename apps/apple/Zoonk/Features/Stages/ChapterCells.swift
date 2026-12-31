import SwiftUI

/// Main's `ChapterCells`: the current chapter's lessons in this stage as a cell each, done in blue,
/// the next one outlined, the rest as lessons ahead, which hold on the current row's fill, and
/// one not written yet dashed.
struct ChapterCells: View {
  let cells: [PlanChapter.Cell]

  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    let done = cells.filter { $0 == .done || $0 == .known }.count

    HStack(spacing: 3) {
      ForEach(Array(cells.enumerated()), id: \.offset) { _, cell in
        let shape = RoundedRectangle(cornerRadius: 2, style: .continuous)

        switch cell {
        case .done, .known:
          shape.fill(.success).frame(width: 8, height: 8)
        case .next:
          shape.strokeBorder(.success, lineWidth: 1.5).frame(width: 8, height: 8)
        case .todo:
          shape.fill(Color.studyTrack(contrast)).frame(width: 8, height: 8)
        case .writing:
          shape
            .strokeBorder(
              Color.mutedForeground, style: StrokeStyle(lineWidth: 1, dash: [2, 1.5])
            )
            .frame(width: 8, height: 8)
        }
      }
    }
    .accessibilityElement()
    .accessibilityLabel(
      Text(
        "\(done) of \(cells.count) lessons done", tableName: "Plan",
        comment: "Spoken for the current chapter's cells: lessons done of its lessons"))
  }
}
