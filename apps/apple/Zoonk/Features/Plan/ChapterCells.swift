import SwiftUI

struct ChapterCells: View {
  let cells: [PlanChapter.Cell]

  var body: some View {
    let done = cells.filter { $0 == .done || $0 == .known }.count

    HStack(spacing: 6) {
      GoalRing(share: cells.isEmpty ? 0 : Double(done) / Double(cells.count), size: 16) {
        EmptyView()
      }
      .accessibilityHidden(true)
      Text(
        "\(done) of \(cells.count) lessons done", tableName: "Plan",
        comment: "Lessons done in the current chapter"
      )
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
    }
  }
}
