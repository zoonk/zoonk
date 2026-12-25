import SwiftUI
import ZoonkSchoolsAPI

/// What became of a class.
enum HowItWent: Hashable {
  case taught
  /// It happened, and there's more of its topic to teach.
  case started
  case skipped
}

/// One line for the class diary, in the last minutes of the class.
struct HowItWentPage: SchoolPage {
  let meeting: TeacherMeeting

  var failureScreen: FailureScreen { .today }
  var screen: some View { HowItWentSheet(meeting: meeting) }
}

private struct HowItWentSheet: View {
  private static let mostWords = 1000

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @State private var picked = HowItWent.taught
  @State private var note = ""
  @State private var change = OneChange()

  let meeting: TeacherMeeting

  var body: some View {
    let next = Text("For next class", tableName: "Today")

    DetailsSheet(
      title: Text(verbatim: meeting.className),
      note: change.problem.map { _ in
        BarNote(LocalizedStringResource("That didn’t save. Try again.", table: "Today"))
      }
    ) {
      Section {
        TapChips {
          chip(Text("We had class", tableName: "Today"), .taught)
          if !meeting.plans.isEmpty {
            chip(
              Text(
                "We didn’t finish", tableName: "Today",
                comment: "The class happened and there's more of its topic to teach."), .started)
          }
          chip(Text("No class today", tableName: "Today"), .skipped)
        }
        .listBlock()
      }

      Section {
        WritingField(text: $note, limit: Self.mostWords, prompt: next)
          .listBlock()
      }
    } footer: {
      BusyButton(isBusy: change.running != nil, action: save) {
        Text("Save", tableName: "Today")
      }
      .buttonStyle(.mainAction)
    }
    .onDisappear { change.leave() }
  }

  private func chip(_ words: Text, _ how: HowItWent) -> some View {
    ToggleChip(isOn: picked == how, kind: .one) {
      picked = how
    } label: {
      words
    }
  }

  private func save() {
    let how = picked
    let words = note.trimmingCharacters(in: .whitespacesAndNewlines)
    let (client, cache, today, meeting) = (
      dependencies.client, dependencies.cache, dependencies.today, meeting
    )
    guard let subject = meeting.classSubjectId else { return }

    change.run("save", [AnyHashable(how), words]) { key in
      await cache.change(invalidating: [.today, .classes]) { session in
        try await client.change(session, key: key) { client, key in
          _ = try await client.sayHowItWent(
            headers: .init(idempotencyKey: key),
            body: .json(
              .init(
                classSubjectId: subject, day: meeting.day, isFinished: how == .taught, note: words,
                slot: meeting.sessionSlot, state: how == .skipped ? .skipped : .taught))
          ).ok
        }
        today.said(how, of: meeting)
      }
    } then: { _ in
      dismiss()
    }
  }
}
