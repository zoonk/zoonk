import SwiftUI

/// Main's `SetMeter`: one equal part per stop of a block. A done or known one is filled, the next one a
/// ring that fills as it's answered, and the rest are on the track. A skipped stop has no part, so it
/// never reads as something left to do. The day's review isn't a stop of the block, so while it comes
/// next the ring stays on the stop after it.
struct SetMeter: View {
  @Environment(\.colorSchemeContrast) private var contrast

  let next: StudyNext
  /// 6 in a page, 4 over a task.
  var height = 6.0

  var body: some View {
    let counted = next.block.stops.filter { $0.status != .skipped }

    if counted.count > 1 {
      let done = counted.count(where: \.isOver)

      MeterParts(
        parts: counted.map { stop in
          if stop.isOver {
            return MeterParts.Part(fill: .color(.success))
          }
          if stop.key == next.placeKey {
            return MeterParts.Part(fill: .share(stop.answeredShare), ringed: true)
          }
          return MeterParts.Part(fill: .color(.studyTrack(contrast)))
        }, height: height
      )
      .accessibilityElement()
      .accessibilityLabel(
        Text(
          "\(done) of \(counted.count) done", tableName: "Session",
          comment: "[session-progress] How far the learner is in a few lessons and their practice"))
    }
  }
}
