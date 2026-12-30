import SwiftUI

/// Under the empty Plan, on a phone, which lists the study places nowhere else: the way to the ones
/// every learner has, with or without a plan.
struct PlanNoGoalMoreSection: View {
  @Environment(\.tabBarPlacement) private var tabBarPlacement

  var body: some View {
    if tabBarPlacement?.listsStudyPlaces != true {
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
