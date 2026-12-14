import SwiftUI

/// Main's `MissionsRow`: the day's missions as the buddy's ring and how many are done, with the
/// missions in the sheet it opens.
struct MissionsRow: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let missions: [StudyMission]
  @Binding var isOpen: Bool
  var busy: StudyMission.Kind?
  var startsEnabled = true
  var failed: StudyMission.Kind?
  var onDismiss: (() -> Void)?
  /// Closes the sheet, then opens what the mission does.
  let go: (StudyMission) -> Void

  var body: some View {
    let done = missions.count(where: \.isDone)

    SheetRow(
      title: Text("Missions", tableName: "Today", comment: "Today's row of the day's missions"),
      isOpen: $isOpen, onDismiss: onDismiss
    ) {
      MissionsFace(missions: missions, size: 20)
        .frame(width: MarkColumnMetrics.width)
    } trailing: {
      HStack(spacing: 6) {
        Image(systemName: "checklist")
          .typeStyle(.note)
          .foregroundStyle(.brain)
          .accessibilityHidden(true)
        Text("\(done) of \(missions.count)", tableName: "DesignSystem")
      }
    } content: {
      Section {
        ForEach(missions, id: \.kind) { mission in
          MissionRow(
            mission: mission, buddyName: learner.buddyDisplayName, isBusy: busy == mission.kind,
            failed: failed == mission.kind
          ) {
            go(mission)
          }
          .disabled(
            !startsEnabled && busy != mission.kind && mission.opens?.stop != nil && !mission.isDone)
        }
      }
    }
  }
}
