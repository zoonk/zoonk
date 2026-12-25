import SwiftUI

extension BuddyLook {
  /// Grown and awake for everybody: at school nothing about a buddy is earned or lost.
  static func atSchool(_ kind: BuddyKind) -> BuddyLook { BuddyLook(kind: kind, belt: .black) }
}

extension SchoolPerson.Buddy {
  var look: BuddyLook { .atSchool(BuddyKind(rawValue: kind) ?? .zu) }
  var shownName: String { buddyName(kind: look.kind, name: name) }
}

/// A student's own buddy, by the name they gave it.
struct OwnBuddy: View {
  let buddy: SchoolPerson.Buddy
  let height: CGFloat
  var expression: BuddyExpression?
  var reaction: ActReaction<BuddyAct>?

  var body: some View {
    BuddyFigure(look: buddy.look, height: height, expression: expression, reaction: reaction)
      .accessibilityElement()
      .accessibilityLabel(Text(verbatim: buddy.shownName))
      .accessibilityAddTraits(.isImage)
  }
}

/// Cheers where their work ends, whatever they got right. Nothing for one who hasn't picked theirs.
struct BuddyCheer: View {
  @Environment(SchoolSessions.self) private var sessions

  var body: some View {
    if let buddy = sessions.current?.who.buddy {
      OwnBuddy(buddy: buddy, height: 112, reaction: ActReaction(act: .cheer))
    }
  }
}

/// On a student's Today until they pick one, and never again.
struct PickBuddyCard: View {
  @Environment(SchoolRouter.self) private var router

  var body: some View {
    TopCard {
      HStack(alignment: .bottom, spacing: 8) {
        ForEach(buddyKinds, id: \.self) { kind in
          BuddyFigure(look: .atSchool(kind), height: 52)
        }
      }
      .accessibilityHidden(true)

      Button {
        router.show(sheet: BuddySheet())
      } label: {
        Text("Choose your buddy", tableName: "Study")
      }
      .buttonStyle(.outline)
      .controlSize(.large)
      .buttonSizing(.flexible)
    }
  }
}

/// The shared picker, with nothing to earn in it. It stays open until the choice is saved.
struct BuddySheet: SchoolPage {
  var failureScreen: FailureScreen { .today }
  var screen: some View { BuddyChoosing() }
}

private struct BuddyChoosing: View {
  private struct Choice: Hashable {
    let kind: BuddyKind
    let name: String?
  }

  @Environment(\.dismiss) private var dismiss
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var picked: (kind: BuddyKind, name: String)?
  @State private var saving = OneChange()

  private var own: SchoolPerson.Buddy? { dependencies.sessions.current?.who.buddy }

  private var choice: (kind: BuddyKind, name: String) {
    picked ?? (own?.look.kind ?? .zu, own?.name ?? "")
  }

  var body: some View {
    NavigationStack {
      ZoonkList {
        BuddyPickerSections(
          kind: Binding(get: { choice.kind }, set: { picked = ($0, choice.name) }),
          name: Binding(get: { choice.name }, set: { picked = (choice.kind, $0) }),
          look: .atSchool(choice.kind))
      }
      .navigationTitle(
        Text("Your buddy", tableName: "Buddy", comment: "Title of the buddy editor")
      )
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
      .bottomBar(note: saving.problem == nil ? nil : BarNote(NotSavedLine.words)) {
        BusyButton(isBusy: saving.running != nil, action: save) {
          Text("Save", tableName: "DesignSystem", comment: "Saves the text edited in a sheet")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
    .onVisitEnd { saving.leave() }
  }

  private func save() {
    let name = choice.name.trimmingCharacters(in: .whitespacesAndNewlines)
    let chosen = Choice(kind: choice.kind, name: name.isEmpty ? nil : name)
    let (student, sessions) = (dependencies.student, dependencies.sessions)

    saving.run("save", chosen) { key in
      let saved = await student.pickBuddy(kind: chosen.kind, name: chosen.name, key: key)
      // Theirs stands on every page, which draw who the school says they are.
      if case .done(.done) = saved { await sessions.reread() }
      return saved
    } then: { _ in
      dismiss()
    }
  }
}
