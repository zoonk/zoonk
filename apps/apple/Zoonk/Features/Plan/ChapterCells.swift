import SwiftUI

struct ChapterCells: View {
  let cells: [PlanChapter.Cell]

  var body: some View {
    let done = cells.filter { $0 == .done || $0 == .known }.count

    Text(
      "\(done) of \(cells.count) lessons done", tableName: "Plan",
      comment: "Lessons done in the current chapter"
    )
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
  }
}
