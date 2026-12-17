import SwiftUI

/// Main's `RevealPathParts`: a plan just made, drawn as the Plan draws it every day, its first stage
/// open on its chapters, the next two, then the rest behind their count. Nothing opens from here:
/// Start does.
struct RevealStructure: View {
  let plan: GoalPlan
  var titled = false

  var body: some View {
    if !plan.stages.isEmpty {
      PageSection {
        PathStageRows(rows: PathStageRow.list(plan.stages), context: nil)
      } header: {
        if titled {
          SectionTitle(
            Text(
              "Your path", tableName: "Plan", comment: "Section of the plan's phases and chapters"))
        }
      }
    }
  }
}
