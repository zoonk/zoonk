import SwiftUI

/// A save on a Focus test screen failed; the button that started it tries again.
struct FocusTestSaveFailure: View {
  let failed: Bool

  var body: some View {
    if failed {
      Section {
        FailureLine(
          message: LocalizedStringResource(
            "That didn't save. Try again.", table: "Onboarding",
            comment: "A change couldn't be saved"))
      }
    }
  }
}

/// A sitting that's over and not closed yet: the learner came back to it, or closing it failed.
struct FocusTestEnded: View {
  let isSaving: Bool
  let failed: Bool
  let onFinish: () -> Void

  var body: some View {
    TestOutcome(
      subject: String(localized: FocusTestCopy.name),
      title: Text(
        "Your answers are saved", tableName: "FocusTest",
        comment: "Title once a Focus test sitting has nothing more to ask"),
      continueLabel: Text(FocusTestCopy.seeResult), isSaving: isSaving, failed: failed,
      onContinue: onFinish)
  }
}
