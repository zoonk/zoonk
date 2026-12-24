import SwiftUI
import ZoonkSchoolsAPI

/// One student, with `name` drawn at once.
struct StudentPage: SchoolPage {
  let personID: String
  let name: String

  var failureScreen: FailureScreen { .classes }
  var screen: some View { StudentScreen(page: self) }
}

/// How one student is doing, each part only for whoever may see it. What everyone must know comes
/// first, and the family last.
private struct StudentScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions
  @State private var notes = NoteWriting()

  let page: StudentPage

  var body: some View {
    let read = dependencies.teacher.classes.people[page.personID]

    Group {
      switch read.state {
      case .loaded(let person):
        StudentParts(student: person.student, page: page, notes: notes)
      case .failed, .empty: TeacherLoadFailure { await read.refresh() }
      case .idle, .loading:
        // Who it is needs no answer: the list they came from had it.
        ZoonkList {
          Section { StudentName(name: page.name, initials: Face.initials(of: page.name)) }
        }
      }
    }
    .barTitleAfterHero(page.name)
    .toolbar {
      if let person = read.value, let schoolClass = person.student.classes.first,
        mayWrite(at: person.schoolId)
      {
        ToolbarItem(placement: .topBarTrailing) {
          Button {
            router.open(
              NewMessagePage(to: .schoolClass(schoolClass.id), personID: page.personID))
          } label: {
            Label {
              Text("Write to their family", tableName: "Teacher")
            } icon: {
              Image(systemName: "bubble")
            }
          }
        }
      }
    }
    .writesNotes(notes)
    .loads(read)
  }

  private func mayWrite(at school: String) -> Bool {
    sessions.current?.who.schools.first { $0.id == school }?.areas["messages"] == .change
  }
}

private struct StudentName: View {
  let name: String
  let initials: String

  var body: some View {
    PageHeader(name) {
      Face(initials: initials, size: 48)
    } beside: {
      EmptyView()
    } trailing: {
      EmptyView()
    }
    .listBlock()
  }
}

private struct StudentParts: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let student: SeenPerson.StudentPayload
  let page: StudentPage
  let notes: NoteWriting

  var body: some View {
    let store = dependencies.teacher.classes
    let may = student.may
    let knows = may.seeLearning ? store.knows[page.personID] : nil
    let days = may.seeAttendance ? store.days[page.personID] : nil
    let written = may.seeNotes ? store.notes[page.personID] : nil
    let family = may.seeFamily ? store.families[page.personID] : nil
    let reads: [(any CachedResource)?] = [knows, days, written, family]

    ZoonkList {
      Section { StudentName(name: page.name, initials: student.name.initials) }

      if !student.alerts.isEmpty {
        Section {
          ForEach(student.alerts, id: \.self) { AlertLine(words: $0).typeStyle(.rowTitle) }
        } header: {
          SectionTitle(Text("Good to know", tableName: "Teacher"))
        }
      }

      if let knows { StudentPart(read: knows, title: Self.knowsTitle) { Knows(learning: $0) } }
      if let days { StudentPart(read: days, title: Self.daysTitle) { DaysAtSchool($0) } }
      if let written {
        StudentPart(read: written, title: Self.notesTitle) {
          Notes(read: $0, page: page, canWrite: may.writeNotes, notes: notes)
        }
      }
      if let family { StudentPart(read: family, title: Self.familyTitle) { Family(family: $0) } }
    }
    .loads(reads.compactMap(\.self), refreshable: false)
  }

  fileprivate static let knowsTitle = LocalizedStringResource("What they know", table: "Teacher")
  fileprivate static let daysTitle = LocalizedStringResource("Days at school", table: "Places")
  fileprivate static let notesTitle = LocalizedStringResource("Teachers’ notes", table: "Teacher")
  fileprivate static let familyTitle = LocalizedStringResource("Family", table: "Teacher")
}

/// One part of the page, there once it's read. One that couldn't be read says so under its own name,
/// and the rest stays.
private struct StudentPart<Value: Equatable & Sendable, Content: View>: View {
  let read: Resource<Value>
  let title: LocalizedStringResource
  @ViewBuilder let content: (Value) -> Content

  var body: some View {
    switch read.state {
    case .loaded(let value): content(value)
    case .failed:
      Section {
        VStack(alignment: .leading, spacing: 12) {
          Text("This part didn’t load", tableName: "Teacher")
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
          Button {
            Task { await read.refresh() }
          } label: {
            Text("Try again", tableName: "Teacher")
          }
          .buttonStyle(.outline)
          .controlSize(.small)
        }
        .listBlock()
      } header: {
        SectionTitle(Text(title))
      }
    case .empty, .idle, .loading: EmptyView()
    }
  }
}

/// How much of what they met in each subject they know now.
private struct Knows: View {
  @ScaledMetric(relativeTo: .body) private var nameWidth = 112.0

  let learning: StudentLearning

  var body: some View {
    if !learning.subjects.isEmpty {
      Section {
        VStack(spacing: 16) {
          ForEach(learning.subjects, id: \.key) { subject in
            let share = Double(subject.known) / Double(max(subject.met, 1))

            HStack(spacing: 16) {
              Text(
                verbatim: SchoolSubject.name(
                  subject.name.additionalProperties, in: learning.languages)
              )
              .typeStyle(.body)
              .frame(width: nameWidth, alignment: .leading)
              Meter(value: share).accessibilityHidden(true)
              DayDetail(
                words: share.formatted(
                  .percent.precision(.fractionLength(0)).locale(.appLanguage)))
            }
            .accessibilityElement(children: .combine)
          }
        }
        .listBlock()
      } header: {
        SectionTitle(Text(StudentParts.knowsTitle))
      }
    }
  }
}

/// What happened and what was said, newest first.
private struct Notes: View {
  let read: StudentNotes
  let page: StudentPage
  let canWrite: Bool
  let notes: NoteWriting

  var body: some View {
    if canWrite || !read.notes.isEmpty {
      Section {
        ForEach(read.notes, id: \.id) { note in
          let kind = NoteKind(note.kind).name
          let words = note.words.flatMap { $0.isEmpty ? nil : $0 }

          ListRow(
            words ?? kind,
            descriptionFacts: [words == nil ? nil : kind, note.writtenBy].compactMap(\.self),
            valuePart: .declared
          ) {
            EmptyView()
          } trailing: {
            HStack(spacing: 8) {
              if note.familySees {
                Image(systemName: "person.2")
                  .foregroundStyle(.mutedForeground)
                  .accessibilityLabel(Text("Their family can read it", tableName: "Teacher"))
              }
              DayDetail(words: PlanDate.text(note.day, today: read.today))
            }
          }
        }
      } header: {
        SectionTitle(Text(StudentParts.notesTitle), alignment: .center) {
          if canWrite {
            Button {
              notes.start(
                .init(
                  personID: page.personID, name: page.name, kinds: read.kinds.map(NoteKind.init)))
            } label: {
              Label {
                Text("Add a note", tableName: "Teacher")
              } icon: {
                Image(systemName: "plus")
              }
            }
            .buttonStyle(.ghost.onEdge(.trailing))
            .controlSize(.small)
          }
        }
      }
    }
  }
}

/// Who takes care of them, and who may pick them up.
private struct Family: View {
  let family: StudentFamily

  var body: some View {
    if !family.isEmpty {
      Section {
        ForEach(family, id: \.id) { one in
          ListRow(one.name.full, description: Text(verbatim: words(one))) {
            Face(initials: one.name.initials)
          }
        }
      } header: {
        SectionTitle(Text(StudentParts.familyTitle))
      }
    }
  }

  private func words(_ one: StudentFamily.Element) -> String {
    [
      relation(one.relation),
      one.mayPickUp
        ? String(
          localized: "can pick up", table: "Teacher",
          comment: "After who somebody is to a student, such as “Mother, can pick up”.") : nil,
    ].compactMap(\.self).joined(separator: ", ")
  }

  /// The school's own word where we have none.
  private func relation(_ relation: String) -> String {
    switch relation {
    case "aunt": String(localized: "Aunt", table: "Teacher")
    case "father": String(localized: "Father", table: "Teacher")
    case "grandfather": String(localized: "Grandfather", table: "Teacher")
    case "grandmother": String(localized: "Grandmother", table: "Teacher")
    case "guardian": String(localized: "Guardian", table: "Teacher")
    case "mother": String(localized: "Mother", table: "Teacher")
    case "uncle": String(localized: "Uncle", table: "Teacher")
    default: relation
    }
  }
}
