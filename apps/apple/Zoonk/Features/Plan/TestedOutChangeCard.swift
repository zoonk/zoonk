import SwiftUI

struct TestedOutChangeCard: View {
  enum Undo {
    case failed
    case refused
    case restored
  }

  let change: GoalPlan.Change
  let undo: Undo?
  let isSaving: Bool
  let onUndo: () -> Void

  @AccessibilityFocusState private var restoredFocused: Bool

  private var isUndone: Bool { undo == .restored }

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        if isUndone || change.status == "undone" {
          Text(PlacementTestCopy.lessonsRestored(change.lessonsKnown))
            .typeStyle(.body)
            .accessibilityFocused($restoredFocused)
        } else {
          let title = Text(PlanChangeWords.skippedSentence(change.lessonsKnown))
          if let titles = change.skippedLessons {
            QuietDisclosure(label: title) {
              ForEach(Array(titles.enumerated()), id: \.offset) { _, title in
                Text(verbatim: title).typeStyle(.meta).foregroundStyle(.mutedForeground)
              }
            }
          } else {
            title.typeStyle(.body.weight(.semibold))
            PlanEffectDiff(effect: change.effect, summary: false)
          }

          if undo == .refused {
            UndoRefusedLine()
          } else if change.canUndo {
            BusyButton(isBusy: isSaving, icon: .undo, action: onUndo) {
              Text("Undo", tableName: "Plan")
            }
            .buttonStyle(.outline)
            .controlSize(.small)
          }
        }

        if undo == .failed {
          FailureLine(message: .didntSave)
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
