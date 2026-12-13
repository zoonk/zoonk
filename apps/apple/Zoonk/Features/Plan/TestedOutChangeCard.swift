import SwiftUI

struct TestedOutChangeCard: View {
  let change: GoalPlan.Change
  let isUndone: Bool
  let isSaving: Bool
  let failed: Bool
  let onUndo: () -> Void

  @AccessibilityFocusState private var restoredFocused: Bool

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        if isUndone || change.status == "undone" {
          Text(PlacementTestCopy.lessonsRestored(change.lessonsKnown))
            .typeStyle(.body)
            .accessibilityFocused($restoredFocused)
        } else {
          Text(PlanChangeWords.skippedSentence(change.lessonsKnown))
            .typeStyle(.body.weight(.semibold))

          PlanEffectDiff(effect: change.effect, summary: false)

          if change.canUndo {
            BusyButton(isBusy: isSaving, icon: .undo, action: onUndo) {
              Text("Undo", tableName: "Plan")
            }
            .buttonStyle(.outline)
            .controlSize(.small)
          }
        }

        if failed {
          FailureLine(message: SuggestionSaveError.message)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(12)
      .panel()
      .listRowSeparator(.hidden)
    }
    .onChange(of: isUndone) { restoredFocused = isUndone }
  }
}
