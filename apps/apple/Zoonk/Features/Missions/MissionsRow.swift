import SwiftUI

/// Main's `MissionsRow`: the day's missions as the buddy's ring and how many are done, with the
/// missions in the sheet it opens.
struct MissionsRow: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @ScaledMetric(relativeTo: .body) private var markSize = MarkColumnMetrics.width

  static let title = Text(
    "Missions", tableName: "Home", comment: "Learn's row of the day's missions")

  let missions: [StudyMission]
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      ListRow(
        Self.title,
        description: missions.first(where: { !$0.isDone }).map {
          Text(verbatim: $0.name(buddy: learner.buddyDisplayName))
        }
      ) {
        MissionsFace(done: missions.count(where: \.isDone), total: missions.count, size: markSize)
      } trailing: {
        Text(
          "\(missions.count(where: \.isDone)) of \(missions.count)", tableName: "DesignSystem")
      }.disclosureChevron().paddedAsDividedRow()
    }.tint(.primary).padsItselfAsDividedRow()
  }
}

struct MissionsSheet: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let missions: [StudyMission]
  var busy: StudyMission.Kind?
  var startsEnabled = true
  var failed: StudyMission.Kind?
  /// Closes the sheet, then opens what the mission does.
  let go: (StudyMission) -> Void

  var body: some View {
    DetailsSheet(title: MissionsRow.title) {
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
