import SwiftUI

/// Main's `MemoryUpdated`: what changed in memory, one line beside memory's mark with Undo closing
/// it. Under the buddy's answer that made the change, and on the Memory page after a deletion.
struct MemoryUpdated: View {
  /// A fact as it is now and as it was: an added fact has no previous, a deleted one no fact.
  struct Change: Equatable {
    let fact: String?
    let previous: String?
  }

  let changes: [Change]
  let status: MemoryUndo?
  let undo: () -> Void

  var body: some View {
    if let first = changes.first {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        Image(systemName: "brain")
          .accessibilityHidden(true)

        VStack(alignment: .leading, spacing: 0) {
          switch status {
          case .undone:
            Text(Self.undone)
          case .changedSince:
            FailureLine(
              message: LocalizedStringResource(
                "Couldn't undo. It changed since.", table: "Settings"), reports: nil)
          case .failed, .undoing, nil:
            SentenceWithAction(
              Self.sentence(first, more: changes.count - 1),
              action: String(
                localized: "Undo", table: "Settings",
                comment: "Undoes a change to what Zoonk remembers about the learner"),
              separator: "\u{00A0}· ", strong: .medium, isBusy: status == .undoing, perform: undo)

            if status == .failed {
              FailureLine(
                message: LocalizedStringResource("Couldn't undo. Try again.", table: "Settings"))
            }
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
      .announcesStatus(status == .undone ? Self.undone : nil)
    }
  }

  /// What VoiceOver says once the change is made, apart from its Undo.
  static func said(_ changes: [Change]) -> String? {
    changes.first.map { String(sentence($0, more: changes.count - 1).characters) }
  }

  private static var undone: String {
    String(localized: "Change undone", table: "Settings")
  }

  /// "Memory updated: <fact> <previous, struck through> and 2 more changes", as main says it.
  private static func sentence(_ change: Change, more: Int) -> AttributedString {
    var value = AttributedString()
    if let fact = change.fact {
      value += RichInline(text: AttributedString(fact)).isolated.text
    }
    if let previous = change.previous {
      if change.fact != nil { value += AttributedString(" ") }
      var struck = AttributedString(previous)
      struck.strikethroughStyle = .single
      value += RichInline(text: struck).isolated.text
    }

    let line = RichInline(
      localized: LocalizedStringResource(
        "Memory updated: \(placeholder: .object)", table: "Settings"),
      inserting: [RichInline(text: value)]
    ) { label in
      label.inlinePresentationIntent = .stronglyEmphasized
      label.foregroundColor = Color(.foreground)
    }
    var sentence = line.text

    if more > 0 {
      sentence += AttributedString(
        " "
          + String(
            localized: "and \(more) more changes", table: "Settings", locale: .appLanguage))
    }

    return sentence
  }
}
