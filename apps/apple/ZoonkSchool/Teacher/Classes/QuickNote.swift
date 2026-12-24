import Observation
import SwiftUI
import ZoonkSchoolsAPI

/// What a note says happened: the school's own words, or ours.
struct NoteKind: Hashable, Identifiable {
  let id: String
  let name: String
  let isSerious: Bool

  init(key: String, name: String?, isSerious: Bool) {
    id = key
    self.name = name ?? Self.word(for: key)
    self.isSerious = isSerious
  }

  private static func word(for key: String) -> String {
    switch key {
    case "helped": String(localized: "Helped someone", table: "Teacher")
    case "hurtSomeone": String(localized: "Hurt someone", table: "Teacher")
    case "leftTheRoom": String(localized: "Left the room", table: "Teacher")
    case "onThePhone": String(localized: "On the phone", table: "Teacher")
    case "workedHard": String(localized: "Worked hard", table: "Teacher")
    default: key
    }
  }
}

extension NoteKind {
  init(_ kind: SeenClass.NoteKindsPayloadPayload) {
    self.init(key: kind.key, name: kind.name, isSerious: kind.isSerious)
  }

  init(_ kind: StudentNotes.KindsPayloadPayload) {
    self.init(key: kind.key, name: kind.name, isSerious: kind.isSerious)
  }

  init(_ kind: StudentNotes.NotesPayloadPayload.KindPayload) {
    self.init(key: kind.key, name: kind.name, isSerious: kind.isSerious)
  }
}

/// A page's notes: the one being written, then the one just saved, until the chance to take it back
/// has passed.
@MainActor
@Observable
final class NoteWriting {
  struct About: Identifiable, Hashable {
    let personID: String
    let name: String
    let kinds: [NoteKind]
    var id: String { personID }
  }

  struct Saved: Hashable {
    let personID: String
    let noteID: String
  }

  var about: About?
  fileprivate(set) var saved: Saved?
  let removing = OneChange()

  func start(_ about: About) {
    saved = nil
    removing.forgetProblem()
    self.about = about
  }
}

extension View {
  func writesNotes(_ notes: NoteWriting) -> some View { modifier(WritesNotes(notes: notes)) }
}

private struct WritesNotes: ViewModifier {
  @Environment(SchoolDependencies.self) private var dependencies

  @Bindable var notes: NoteWriting

  func body(content: Content) -> some View {
    content
      .bottomBar(note: note) {}
      .sheet(item: $notes.about) { QuickNote(about: $0, notes: notes) }
      .task(id: notes.saved) {
        guard notes.saved != nil, (try? await Task.sleep(for: .seconds(8))) != nil else { return }
        if notes.removing.running == nil { notes.saved = nil }
      }
      .onVisitEnd { notes.removing.leave() }
  }

  private var note: BarNote? {
    if notes.removing.problem != nil {
      return BarNote(
        LocalizedStringResource("The note is still there. Try again.", table: "Teacher"))
    }

    return notes.saved.map { saved in
      BarNote(
        LocalizedStringResource(
          "Saved", table: "Teacher", comment: "[item-status] What someone just changed was saved."),
        tone: .status,
        action: BarNote.Action(
          label: Text("Undo", tableName: "Teacher"), isBusy: notes.removing.running != nil
        ) {
          let classes = dependencies.teacher.classes
          notes.removing.run("remove", saved) { key in
            await classes.remove(note: saved.noteID, of: saved.personID, key: key)
          } then: { _ in
            notes.saved = nil
          }
        }, reports: nil)
    }
  }
}

/// What happened with somebody, for their teachers and, if the writer says so, their family.
private struct QuickNote: View {
  private static let mostWords = 1000

  @Environment(SchoolDependencies.self) private var dependencies
  @State private var kind: NoteKind?
  @State private var words = ""
  @State private var familySees = false
  @State private var change = OneChange()

  let about: NoteWriting.About
  let notes: NoteWriting

  var body: some View {
    let more = Text("Say more", tableName: "Teacher")

    DetailsSheet(title: Text(verbatim: about.name), note: note) {
      ChipChoices(title: Text("What happened?", tableName: "Teacher")) {
        ForEach(about.kinds) { one in
          ToggleChip(isOn: one == kind, kind: .one) {
            kind = one
          } label: {
            Text(verbatim: one.name)
          }
        }
      }
      .listBlock()

      WritingField(text: $words, limit: Self.mostWords, prompt: more)
        .listBlock()

      ChipChoices(title: Text("Who can read it", tableName: "Teacher")) {
        ToggleChip(isOn: !familySees, kind: .one) {
          familySees = false
        } label: {
          Text(
            "Their teachers", tableName: "Teacher",
            comment: "Who can read a note about a student: only the people who teach them.")
        }
        ToggleChip(isOn: familySees, kind: .one) {
          familySees = true
        } label: {
          Text(
            "Their family too", tableName: "Teacher",
            comment: "Who can read a note about a student: their teachers and their family.")
        }
      }
      .listBlock()
    } footer: {
      BusyButton(isBusy: change.running != nil, action: save) {
        Text("Save", tableName: "Teacher")
      }
      .buttonStyle(.mainAction)
      .disabled(kind == nil)
    }
    .onDisappear { change.leave() }
  }

  private var note: BarNote? {
    if change.problem != nil {
      return BarNote(LocalizedStringResource("That didn’t save. Try again.", table: "Teacher"))
    }

    return kind?.isSerious == true
      ? BarNote(
        LocalizedStringResource("The school’s contact is told too", table: "Teacher"),
        tone: .status, reports: nil) : nil
  }

  private func save() {
    guard let kind else { return }
    let note = NewNote(
      personID: about.personID, kind: kind.id,
      words: words.trimmingCharacters(in: .whitespacesAndNewlines), familySees: familySees)
    let classes = dependencies.teacher.classes

    change.run("save", note) { key in
      await classes.save(note, key: key)
    } then: { id in
      notes.saved = .init(personID: note.personID, noteID: id)
      notes.about = nil
    }
  }
}
