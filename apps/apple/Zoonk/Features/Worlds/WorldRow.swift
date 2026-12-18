import SwiftUI

/// Main's `WorldRow`: a world the learner has something running in, at a lesson's end and in the
/// Plan's "More"; its first running record shows as dots. It opens on the Plan, which its Back
/// returns to, wherever it was tapped.
struct WorldRow: View {
  @Environment(AppRouter.self) private var router

  let world: SituationWorld

  var body: some View {
    Button {
      router.open(.world(worldId: world.worldId))
    } label: {
      ListRow(Text(verbatim: world.title)) {
        RowSymbol("house")
      } trailing: {
        if let record = world.pending.first {
          WorldRecordDots(done: record.count - record.remaining, total: record.count)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .disclosureChevron()
      .paddedAsDividedRow()
    }
    .padsItselfAsDividedRow()
  }
}

/// A record's turns as dots: filled for each one done, empty for each still to run.
struct WorldRecordDots: View {
  let done: Int
  let total: Int

  var body: some View {
    HStack(spacing: 6) {
      ForEach(0..<max(total, 0), id: \.self) { index in
        Circle()
          .fill(index < done ? Color(.foreground) : .muted)
          .frame(width: 10, height: 10)
      }
    }
    .accessibilityElement()
    .accessibilityLabel(
      Text(
        "\(done) of \(total)", tableName: "Player",
        comment: "How many turns of a running record are done"))
  }
}
