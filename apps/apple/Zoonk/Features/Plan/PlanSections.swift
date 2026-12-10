import SwiftUI

extension PlanPhase {
  /// Exam phases come without a name, so the app names them by what they're for.
  var title: String {
    if let name, !name.isEmpty {
      return name
    }

    switch kind {
    case .foundations:
      return String(
        localized: "Foundations", table: "Plan", comment: "Name of an exam plan's first phase")
    case .gaps:
      return String(
        localized: "Fill the gaps", table: "Plan",
        comment: "Name of an exam plan's phase that fills gaps")
    case .practice:
      return String(
        localized: "Practice", table: "Plan",
        comment: "[noun] Name of an exam plan's practice phase")
    case .learn:
      return placeName
    }
  }

  /// The phase by its place in the plan, "Phase 2".
  var placeName: String { Self.placeName(at: index) }

  /// A phase with no name of its own, by its place in the plan (from 0), wherever it's named: the
  /// plan and a test's result that starts the learner in it.
  static func placeName(at index: Int) -> String {
    String(
      localized: "Phase \(index + 1)", table: "Plan",
      locale: .appLanguage, comment: "Name of an unnamed phase by its number")
  }

}

extension PlanPhase {
  /// Its row on the path says what the learner can do once it's done, where the plan names that.
  var label: String {
    milestone ?? title
  }
}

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

  var body: some View {
    let places = learner.summary.value?.places
    let hasPlaces =
      places?.savedLessons == true || places?.completedLessons == true || places?.mindMaps == true
      || goal.kind == .exam
    // A sidebar that lists the study places leaves only the test here.
    let listsPlaces = tabBarPlacement?.listsStudyPlaces != true && hasPlaces

    if listsPlaces || testRow != nil {
      PageSection {
        testRow

        if listsPlaces, goal.kind == .exam {
          PageLink(route: .mockChooser) {
            ListRow(Text("Mock exams", tableName: "Plan")) {
              Image(systemName: AppTab.mockExam.systemImage)
            }
          }
        }

        if listsPlaces {
          PlanStudyPlaceRows()
        }

        if listsPlaces, goal.kind == .exam {
          PageLink(route: .exam()) {
            ListRow(Text("About the exam", tableName: "Plan", comment: "Opens the exam's page")) {
              RowSymbol(AppTab.exam.systemImage)
            }
          }
        }
      } header: {
        SectionTitle(
          Text(
            "More", tableName: "Plan",
            comment: "[other-options] Section of other places the Plan leads to"))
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
