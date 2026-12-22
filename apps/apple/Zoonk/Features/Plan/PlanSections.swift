import SwiftUI

func planDurationText(minutes: Double) -> String {
  progressLearningTime(Int((minutes * 60).rounded()))
}

/// The plan's test of what the learner knows, and the places a phone lists nowhere else: the
/// lessons done, the mind maps and the exam's page.
struct PlanMoreSection: View {
  @Environment(\.tabBarPlacement) private var tabBarPlacement

  let goal: LearnerGoal
  var testRow: PlanTestRow?

  var body: some View {
    // A sidebar that lists the study places leaves only the test here.
    let listsPlaces = tabBarPlacement?.listsStudyPlaces != true

    if listsPlaces || testRow != nil {
      PageSection {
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

        if listsPlaces {
          PlanBrandsRow()
        }
      } header: {
        if listsPlaces {
          SectionTitle(
            Text(
              "More", tableName: "Plan",
              comment: "[other-options] Section of other places the Plan leads to"))
        }
      }
    }
  }
}

/// The way to Brands, last in "More" as on main.
private struct PlanBrandsRow: View {
  var body: some View {
    PageLink(route: .brands) {
      ListRow(Text(AppTab.brands.title)) {
        RowSymbol(AppTab.brands.systemImage)
      }
    }
  }
}

/// Under the empty Plan, on a phone, which lists the study places nowhere else: the way to the ones
/// every learner has, with or without a plan.
struct PlanNoGoalMoreSection: View {
  @Environment(\.tabBarPlacement) private var tabBarPlacement

  var body: some View {
    if tabBarPlacement?.listsStudyPlaces != true {
      PageSection {
        PlanStudyPlaceRows()
        PlanBrandsRow()
      } header: {
        SectionTitle(
          Text(
            "More", tableName: "Plan",
            comment: "[other-options] Section of other places the Plan leads to"))
      }
    }
  }
}
