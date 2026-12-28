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
        StudentParts(
          person: person, page: page, notes: notes, seesWork: seesWork(at: person.schoolId))
      case .failed, .empty: PageNotRead(read)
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
        // Only where somebody gets it. Without that, the page says what's missing.
        mayWrite(at: person.schoolId), person.student.hears?.isEmpty == false
      {
        ToolbarItem(placement: .topBarTrailing) {
          Button {
            router.open(
              NewMessagePage(to: .schoolClass(schoolClass.id), personID: page.personID))
          } label: {
            Label {
              Text(
                "Write to their family", tableName: "Teacher",
                comment: "[button] Writes a message to one student's family.")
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

  private func seesWork(at school: String) -> Bool {
    guard let here = sessions.current?.who.schools.first(where: { $0.id == school }) else {
      return false
    }

    return here.hasLessons && here.areas["work"] != nil
  }
}

private struct StudentName: View {
  let name: String
  let initials: String

  var body: some View {
    PageHeader(name, mark: Face(initials: initials, size: 48))
      .listBlock()
  }
}

private struct StudentParts: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let person: SeenPerson
  let page: StudentPage
  let notes: NoteWriting
  /// Their teachers and whoever leads the school, where there are lessons to do.
  let seesWork: Bool

  var body: some View {
    let store = dependencies.teacher.classes
    let student = person.student
    let may = student.may
    let knows = may.seeLearning ? store.knows[page.personID] : nil
    let road = seesWork ? store.roads[page.personID] : nil
    let days = may.seeAttendance ? store.days[page.personID] : nil
    let written = may.seeNotes ? store.notes[page.personID] : nil
    let family = may.seeFamily ? store.families[page.personID] : nil
    let talks = student.hears == nil ? nil : dependencies.talks.talks
    let reads: [(any CachedResource)?] = [knows, road, days, talks, written, family]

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
      if let road {
        StudentPart(read: road, title: Self.roadTitle) { WritingRoadView(road: $0) }
      }
      if let days { StudentPart(read: days, title: Self.daysTitle) { DaysAtSchool(read: $0) } }
      if student.hears != nil { Talks(person: person) }
      if let written {
        StudentPart(read: written, title: Self.notesTitle) {
          Notes(read: $0, page: page, canWrite: may.writeNotes, notes: notes)
        }
      }
      if let family {
        StudentPart(read: family, title: Self.familyTitle) {
          Family(family: $0, person: person)
        }
      }
    }
    .loads(reads.compactMap(\.self), refreshable: false)
  }

  fileprivate static let knowsTitle = LocalizedStringResource("What they know", table: "Teacher")
  fileprivate static let roadTitle = LocalizedStringResource("Writing", table: "Teacher")
  fileprivate static let daysTitle = LocalizedStringResource("Days at school", table: "School")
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
        PartNotRead(read: read).listBlock()
      } header: {
        SectionTitle(Text(title))
      }
    case .empty, .idle, .loading: EmptyView()
    }
  }
}

/// By subject, how many of the skills they met they know, and the ones they don't know yet by name.
private struct Knows: View {
  let learning: StudentLearning

  var body: some View {
    ForEach(learning.subjects, id: \.key) { subject in
      Section {
        ForEach(subject.toLearn, id: \.id) { skill in
          ListRow(Text(withSigns: skill.name), titleStyle: .body) {
            RowSymbol("circle.dashed")
          }
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(
            Text(
              "\(Text("Still learning:", tableName: "Teacher", comment: "Before the name of a skill a student doesn't know yet.")) \(Text(withSigns: skill.name))"
            ))
        }
      } header: {
        SectionTitle(
          Text(
            verbatim: SchoolSubject.name(
              subject.name.additionalProperties, in: learning.languages))
        ) {
          HStack(spacing: 6) {
            if subject.known == subject.met { DoneMark() }
            Text(
              "Knows \(subject.known) of \(subject.met) skills", tableName: "Teacher",
              comment: "How many of the skills a student met in one subject they know now.")
          }
          .typeStyle(.meta)
        }
      }
    }
  }
}

/// What whoever is reading already wrote with this student's family.
private struct Talks: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions

  let person: SeenPerson

  var body: some View {
    let own = (dependencies.talks.talks.value ?? []).filter { $0.childIds.contains(person.id) }
    let school = sessions.current?.who.schools.first { $0.id == person.schoolId }

    if !own.isEmpty {
      Section {
        ForEach(own, id: \.id) { talk in
          Button {
            if talk.audience == nil {
              router.open(TalkPage(deliveryID: talk.id))
            } else {
              router.open(SentMessagePage(deliveryID: talk.id))
            }
          } label: {
            TalkRow(
              talk: talk, about: talk.children, school: school,
              timeZone: school?.timeZone ?? "UTC"
            )
            .disclosureChevron()
          }
          .tint(.primary)
        }
      } header: {
        SectionTitle(Text("Messages", tableName: "Teacher"))
      }
    }
  }
}

/// What happened and what was said, newest first.
private struct Notes: View {
  @Environment(\.stacksContent) private var isStacked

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
                  personID: page.personID, name: page.name, kinds: read.kinds.map(NoteKind.init),
                  hasFamilies: read.hasFamilies))
            } label: {
              Label {
                Text("Add a note", tableName: "Teacher")
              } icon: {
                Image(systemName: "plus")
              }
            }
            .buttonStyle(.ghost.onEdge(isStacked ? .leading : .trailing))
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
  let person: SeenPerson

  var body: some View {
    let isSilent = person.student.hears?.isEmpty == true

    if !family.isEmpty || isSilent {
      Section {
        if isSilent { NobodyInFamily(schoolID: person.schoolId).listBlock() }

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
      Relation.name(one.relation),
      one.mayPickUp
        ? String(
          localized: "can pick up", table: "Teacher",
          comment: "After who somebody is to a student, such as “Mother, can pick up”.") : nil,
    ].compactMap(\.self).joined(separator: ", ")
  }
}
