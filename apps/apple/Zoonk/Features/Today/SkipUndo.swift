import SwiftUI

/// Main's notice after a lesson is skipped: "Lesson skipped" with Undo, in the bar of wherever the
/// learner lands, which brings the lesson back to its place on the path in one tap.
@MainActor
enum SkipUndo {
  /// `undo` is the screen's, so how it ended belongs to its visit; `then` runs once the lesson is
  /// back, for a screen that draws what's next itself.
  static func note(
    today: TodayStore, plans: PlanStore, undo: VisitRequest<Bool>,
    then: @escaping @MainActor () async -> Void = {}
  ) -> BarNote? {
    if undo.outcome == false {
      return BarNote(
        LocalizedStringResource(
          "That didn’t save. Try again.", table: "Today", comment: "A change couldn't be saved"))
    }

    guard let skipped = today.undoableSkip else {
      return nil
    }

    return BarNote(
      LocalizedStringResource(
        "Lesson skipped", table: "Today",
        comment: "A short notice after the learner skipped a lesson, beside an Undo button."),
      tone: .status,
      action: BarNote.Action(
        label: Text("Undo", tableName: "Today", comment: "Brings back the lesson just skipped"),
        isBusy: undo.isRunning
      ) {
        undo.run {
          switch await plans.addBack(goalId: skipped.place.goalID, key: skipped.place.stopKey) {
          case .done(true):
            today.forgetSkip(skipped)
            await then()
            return nil
          case .obsolete:
            return nil
          case .done(false), .failed:
            return false
          }
        }
      },
      reports: nil)
  }
}
