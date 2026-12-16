import SwiftUI

/// Main's `ChapterCells`: the chapter the learner is in, as its lessons done, like 1/4.
struct ChapterCells: View {
  let cells: [PlanChapter.Cell]

  var body: some View {
    let done = cells.filter { $0 == .done || $0 == .known }.count

    Text(verbatim: "\(done)/\(cells.count)")
      .typeStyle(.meta)
      .monospacedDigit()
      .foregroundStyle(.mutedForeground)
      .accessibilityLabel(
        Text(
          "\(done) of \(cells.count) lessons done", tableName: "Plan",
          comment: "Spoken for the current chapter's cells: lessons done of its lessons"))
  }
}
