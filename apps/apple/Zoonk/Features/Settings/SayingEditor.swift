import SwiftUI

extension TextEditing {
  nonisolated static let howYouLearn = LocalizedStringResource(
    "How you learn", table: "Settings",
    comment:
      "The About you group with what helps the learner learn, how the app addresses them and the conditions lessons adapt to."
  )

  /// The sheet that adds one of the learner's sentences about how they learn, or rewrites `saying`.
  @MainActor
  static func saying(_ saying: LearnerSaying?, store: SettingsStore) -> TextEditing {
    TextEditing(
      title: saying == nil
        ? Text("How do you learn best?", tableName: "AboutYou", comment: "About you question")
        : Text(
          "Edit", tableName: "Settings",
          comment:
            "Title of the sheet where the learner rewrites one sentence about how they learn."),
      label: Text(howYouLearn),
      prompt: saying == nil
        ? Text(
          "Explain with football examples", tableName: "Settings",
          comment: "An example the learner could write about how they learn best.") : nil,
      limit: ProfileDraft.sayingLimit, multiline: true, value: saying?.text ?? ""
    ) { text in
      if let saying {
        return await store.editSaying(id: saying.id, text: text)
      }
      return await store.addSaying(text)
    }
  }
}
