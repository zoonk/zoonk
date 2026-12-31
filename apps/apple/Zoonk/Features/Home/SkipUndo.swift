import SwiftUI

/// Main's notice after a lesson or its whole topic is skipped: "Lesson skipped" with Undo, in the bar
/// of wherever the learner lands, which brings back what left the path in one tap.
@MainActor
enum SkipUndo {
  /// `undo` is the screen's, so how it ended belongs to its visit; `then` runs once the lesson is
  /// back, for a screen that draws what's next itself.
  static func note(
    home: LearnStore, plans: PlanStore, undo: VisitRequest<Bool>,
    then: @escaping @MainActor () async -> Void = {}
  ) -> BarNote? {
    if undo.outcome == false {
      return BarNote(.didntSave)
    }

    guard let skipped = home.undoableSkip else {
      return nil
    }

    return BarNote(
      skipped.topic
        ? LocalizedStringResource(
          "Topic skipped", table: "Home",
          comment:
            "A short notice after the learner skipped all the lessons on a topic they already know, beside an Undo button."
        )
        : LocalizedStringResource(
          "Lesson skipped", table: "Home",
          comment: "A short notice after the learner skipped a lesson, beside an Undo button."),
      tone: .status,
      action: BarNote.Action(
        label: Text("Undo", tableName: "Home", comment: "Brings back the lesson just skipped"),
        isBusy: undo.isRunning
      ) {
        undo.run {
          switch await plans.addBack(
            goalId: skipped.place.goalID, key: skipped.place.stopKey, topic: skipped.topic)
          {
          case .done(true):
            home.forgetSkip()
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
