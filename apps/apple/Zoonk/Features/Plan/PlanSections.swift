import SwiftUI

func planDurationText(minutes: Double) -> String {
  progressLearningTime(Int((minutes * 60).rounded()))
}

/// The plan's test of what the learner knows, and the places a phone lists nowhere else: the
/// lessons done, the mind maps and the exam's page.
struct PlanMoreSection: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.tabBarPlacement) private var tabBarPlacement

  let goal: LearnerGoal
  var testRow: PlanTestRow?
  /// Worlds with something still running, such as installments.
  var worlds: [SituationWorld] = []

  var body: some View {
    let places = learner.summary.value?.places
    let hasPlaces =
      places?.lessons == true || places?.mindMaps == true || goal.kind == .exam
    // A sidebar that lists the study places leaves only the test here.
    let listsPlaces = tabBarPlacement?.listsStudyPlaces != true && hasPlaces

    if listsPlaces || testRow != nil || !worlds.isEmpty {
      PageSection {
        ForEach(worlds, id: \.worldId) { world in
          WorldRow(world: world)
        }

        testRow

        if listsPlaces, goal.kind == .exam {
          PageLink(route: .mockChooser) {
            ListRow(Text(AppTab.mockExam.title)) {
              Image(systemName: AppTab.mockExam.systemImage)
            }
          }
        }

        if listsPlaces {
          PlanStudyPlaceRows()
        }

        if listsPlaces, goal.kind == .exam {
          PageLink(route: .exam()) {
            ListRow(Text(AppTab.exam.title)) {
              RowSymbol(AppTab.exam.systemImage)
            }
          }
        }
      } header: {
        if listsPlaces || !worlds.isEmpty {
          SectionTitle(
            Text(
              "More", tableName: "Plan",
              comment: "[other-options] Section of other places the Plan leads to"))
        }
      }
    }
  }
}

/// Under the empty Plan, on a phone, which lists the study places nowhere else: the way to Mind maps,
/// which every learner has, with or without a plan.
struct PlanNoGoalMoreSection: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.tabBarPlacement) private var tabBarPlacement

  var body: some View {
    if tabBarPlacement?.listsStudyPlaces != true, learner.summary.value?.places.mindMaps == true {
      PageSection {
        PlanStudyPlaceRows()
      } header: {
        SectionTitle(
          Text(
            "More", tableName: "Plan",
            comment: "[other-options] Section of other places the Plan leads to"))
      }
    }
  }
}
