import SwiftUI
import ZoonkSchoolsAPI

/// One student, with `name` drawn at once.
struct StudentPage: SchoolPage {
  let personID: String
  let name: String

  var failureScreen: FailureScreen { .classes }
  var screen: some View { StudentScreen(page: self) }
}

/// Who a student is, what everyone must know, the one thing to do for them, then what there is about
/// them, each a page of its own and only for whoever may open it.
private struct StudentScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions

  let page: StudentPage

  var body: some View {
    let read = dependencies.teacher.classes.people[page.personID]
    let person = read.value
    let school = sessions.current?.who.schools.first { $0.id == person?.schoolId }

    Group {
      switch read.state {
      case .loaded(let person): StudentDoors(person: person, page: page, school: school)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading:
        // Who it is needs no answer: the list they came from had it.
        ZoonkList {
          Section {
            ThingHead(page.name, art: .faces([FacePerson(id: page.personID, name: page.name)]))
          }
        }
      }
    }
    .barTitleAfterHero(page.name)
    .saysWhatWasDone()
    .taskOptions(
      // Only where somebody gets it. Without that, the page says what's missing.
      isShown: school?.areas["messages"] == .change && person?.student.hears?.isEmpty == false
        && person?.student.classes.isEmpty == false,
      label: Text("Screen options", tableName: "Player")
    ) {
      if let schoolClass = person?.student.classes.first {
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
    .loads(read)
  }
}

private struct StudentDoors: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(\.openURL) private var openURL

  let person: SeenPerson
  let page: StudentPage
  let school: SchoolHere?

  var body: some View {
    let store = dependencies.teacher.classes
    let student = person.student
    let may = student.may
    let schoolClass = student.classes.first
    let days = may.seeAttendance ? store.days[page.personID] : nil
    let knows = may.seeLearning ? store.knows[page.personID] : nil
    let work = may.seeLearning ? dependencies.teacher.paths.work[page.personID] : nil
    let seen = schoolClass.flatMap { one in
      school?.areas["work"] == nil ? nil : store.classes[one.id]
    }
    let reads: [(any CachedResource)?] = [days, knows, work, seen]
    let isHomeSilent = student.hears?.isEmpty == true
    let changesContacts = school?.areas["contacts"] == .change

    ZoonkList {
      Section {
        ThingHead(
          page.name,
          art: .faces([FacePerson(id: page.personID, initials: student.name.initials)]),
          line: student.classes.isEmpty
            ? nil : student.classes.map(\.name).joined(separator: ", "))
      }

      if !student.alerts.isEmpty {
        Section {
          ForEach(student.alerts, id: \.self) { AlertBand(words: $0).listBlock() }
        }
      }

      if isHomeSilent, changesContacts {
        Section { nobodyHears(hasAdults: student.hasAdults == true).listBlock() }
      } else if let work = work?.value, let classID = work.classID,
        let need = knows?.value?.need(beside: work.paths)
      {
        Section { needsHand(need, classID: classID).listBlock() }
      }

      Section {
        Doors {
          if may.seeLearning { door(.work) }
          if may.seeAttendance { door(.days, line: days?.value.flatMap(daysAway)) }
          if may.seeNotes || may.writeNotes { door(.notes) }
          if may.seeFamily {
            door(
              .family,
              line: isHomeSilent && !changesContacts
                ? String(
                  localized: "Gets no messages", table: "Teacher",
                  comment:
                    "On a student's card “Family”: no adult of theirs gets the school's messages. The family is who doesn't get them."
                ) : nil, warnsInLine: true)
          }
          if school?.areas["marks"] != nil, let schoolClass {
            Door(
              String(localized: "Grades", table: "Teacher", comment: "The marks students got."),
              kind: .grades, isOnWeb: true
            ) { openURL(WebAddress.school("classes/\(schoolClass.id)/grades")) }
            if seen?.value?.may.seePapers == true {
              Door(
                String(
                  localized: "Report card", table: "Teacher",
                  comment: "A student's grades of a term, on paper."), kind: .reportCard,
                isOnWeb: true
              ) {
                openURL(
                  WebAddress.school(
                    "classes/\(schoolClass.id)/papers", query: ["for": page.personID]))
              }
            }
          }
        }
        .listBlock()
      }
    }
    .loads(reads.compactMap(\.self), refreshable: false)
  }

  private func door(_ part: StudentPart, line: String? = nil, warnsInLine: Bool = false)
    -> some View
  {
    Door(
      String(localized: part.title), kind: part.picture, line: line, warnsInLine: warnsInLine
    ) {
      router.open(StudentPartPage(part: part, personID: page.personID, name: page.name))
    }
  }

  /// This term's.
  private func daysAway(_ read: StudentDays) -> String? {
    let count = read.days.filter { $0.state == .away }.count
    return count > 0 ? count.formatted() : nil
  }

  /// The school can't reach home, for whoever can change that. With somebody on file it's for them to get messages, and nobody is
  /// added twice.
  private func nobodyHears(hasAdults: Bool) -> some View {
    SchoolShelf {
      SchoolCover(
        .kind(hasAdults ? .message : .home),
        title: hasAdults
          ? String(
            localized: "Nobody at home gets messages", table: "Teacher",
            comment: "Nobody in a student's family has a phone or an email the school can use.")
          : NoAdult.title, ground: .needed
      ) {
        WebPageButton(
          words: hasAdults
            ? Text(
              "Choose who gets them", tableName: "Teacher",
              comment:
                "[button] Opens a student's family, where the school says which adults get its messages."
            )
            : Text("Add an adult", tableName: "Teacher"),
          page: WebAddress.school(
            "people/\(page.personID)/family", query: hasAdults ? [:] : ["ask": "add"])
        )
        .buttonStyle(.mainAction)
      }
    }
  }

  private func needsHand(_ need: StudentLearning.Need, classID: String) -> some View {
    SchoolShelf {
      SchoolCover(
        .topic(need.skill.picture, kind: .practice), title: need.skill.name,
        line: LevelMark.name(of: need.skill.level), ground: .needed
      ) {
        Button {
          router.open(
            PathsPage(
              paths: PathsFor(
                classID: classID, classSubjectID: need.classSubjectID, personIDs: [page.personID],
                skillID: need.skill.id)))
        } label: {
          Text(
            "See the path", tableName: "Paths",
            comment: "[button] Opens the learning path a student could be given, to look at first.")
        }
        .buttonStyle(.mainAction)
      }
    }
  }
}

/// What everyone with a student must know, right under who they are.
private struct AlertBand: View {
  let words: String

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Image(systemName: "exclamationmark.triangle").accessibilityHidden(true)
      Text(verbatim: words)
    }
    .typeStyle(.rowTitle)
    .foregroundStyle(.warningText)
    .padding(.horizontal, 14)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(
      Color.warning.opacity(0.15), in: .rect(cornerRadius: Radius.xl, style: .continuous))
  }
}

enum StudentPart: Hashable {
  case days, family, notes, work

  var title: LocalizedStringResource {
    switch self {
    case .days:
      LocalizedStringResource(
        "Days away", table: "Teacher", comment: "The days a student didn't come to school.")
    case .family: LocalizedStringResource("Family", table: "Teacher")
    case .notes:
      LocalizedStringResource(
        "Notes", table: "Teacher",
        comment: "[about-a-student] What a student's teachers wrote about them.")
    case .work:
      LocalizedStringResource(
        "Work", table: "Teacher",
        comment: "[class-work] How a student does in what they were given.")
    }
  }

  fileprivate var picture: PictureKind {
    switch self {
    case .days: .plan
    case .family: .home
    case .notes: .notes
    case .work: .theirWork
    }
  }
}

/// One thing there is about a student.
struct StudentPartPage: SchoolPage {
  let part: StudentPart
  let personID: String
  let name: String

  var failureScreen: FailureScreen { .classes }
  var screen: some View { StudentPartScreen(page: self) }
}

private struct StudentPartScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var notes = NoteWriting()

  let page: StudentPartPage

  var body: some View {
    let store = dependencies.teacher.classes
    let person = store.people[page.personID]

    Group {
      switch page.part {
      case .days:
        StudentPartList(
          read: store.days[page.personID], title: page.part.title, name: page.name
        ) {
          Missed(read: $0)
        }
      case .family:
        StudentPartList(
          read: store.families[page.personID], title: page.part.title, name: page.name,
          others: [person, dependencies.talks.talks]
        ) { family in
          if let person = person.value {
            Family(family: family, person: person)
          }
        }
      case .notes:
        StudentPartList(
          read: store.notes[page.personID], title: page.part.title, name: page.name,
          others: [person]
        ) {
          Notes(read: $0)
        } action: { read in
          if person.value?.student.may.writeNotes == true {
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
            .buttonStyle(.outline)
            .besideTitle()
          }
        }
      case .work: StudentWorkPart(personID: page.personID, name: page.name, person: person)
      }
    }
    .barTitleAfterHero(String(localized: page.part.title))
    .writesNotes(notes)
  }
}

/// One read under its name. What else the page needs never holds it back.
struct StudentPartList<Value: Equatable & Sendable, Content: View, Action: View>: View {
  let read: Resource<Value>
  let title: LocalizedStringResource
  /// Whose it is.
  let name: String
  var others: [any CachedResource] = []
  @ViewBuilder let content: (Value) -> Content
  /// At the end of the title.
  @ViewBuilder let action: (Value) -> Action

  var body: some View {
    Group {
      switch read.state {
      case .loaded(let value):
        ZoonkList {
          Section { PageHeader(title, supporting: Text(verbatim: name)) { action(value) } }
          content(value)
        }
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .loads([read] + others)
  }
}

extension StudentPartList where Action == EmptyView {
  init(
    read: Resource<Value>, title: LocalizedStringResource, name: String,
    others: [any CachedResource] = [], @ViewBuilder content: @escaping (Value) -> Content
  ) {
    self.init(read: read, title: title, name: name, others: others, content: content) { _ in
      EmptyView()
    }
  }
}

/// The days of this term they didn't come or came late, or that they came every day.
private struct Missed: View {
  let read: StudentDays

  private var term: String? {
    read.term.map { SchoolSubject.name($0.additionalProperties, in: read.languages) }
  }

  var body: some View {
    if read.days.contains(where: { $0.state == .away || $0.state == .late }) {
      DaysAtSchool(read: read, title: term.map { Text(verbatim: $0) })
    } else {
      let isTaken = read.days.contains { ![.ahead, .notTaken, .unrecognized].contains($0.state) }

      Section {
        SchoolShelf {
          SchoolCover(
            .kind(isTaken ? .nothing : .classRecord),
            title: isTaken
              ? String(
                localized: "Here every day", table: "School",
                comment:
                  "On a student's page, when they came every day of this term, and on time.")
              : String(
                localized: "No attendance yet", table: "Today",
                comment: "Classes whose attendance nobody took yet."),
            line: isTaken ? term : nil,
            ground: isTaken ? .next : .unwritten)
        }
        .listBlock()
      }
    }
  }
}

/// What happened and what was said, newest first.
private struct Notes: View {
  let read: StudentNotes

  var body: some View {
    Section {
      if read.notes.isEmpty {
        SchoolShelf {
          SchoolCover(
            .kind(.notes),
            title: String(
              localized: "No notes yet", table: "Teacher",
              comment: "[about-student] Nobody wrote a note about a student yet."),
            ground: .unwritten)
        }
        .listBlock()
      }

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
    }
  }
}

/// The school knows no adult of a student.
private enum NoAdult {
  static var title: String {
    String(
      localized: "No adult yet", table: "Teacher",
      comment: "Students the school has no parent or other adult for.")
  }

  static var line: String {
    String(
      localized: "Ask the office to add an adult", table: "Teacher",
      comment: "To a teacher, when nobody in a student's family gets messages.")
  }
}

/// Who takes care of them, and who may pick them up. Somebody whoever is reading wrote with opens what
/// they said.
private struct Family: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @Environment(SchoolRouter.self) private var router

  let family: StudentFamily
  let person: SeenPerson

  var body: some View {
    let talks = (dependencies.talks.talks.value ?? []).filter { $0.childIds.contains(person.id) }
    let adults = Set(family.map(\.adultId))
    // What went to a whole class, or is with somebody who isn't on a card.
    let others = talks.filter { $0.audience != nil || !adults.contains($0.withId ?? "") }

    Section {
      if !family.isEmpty, person.student.hears?.isEmpty == true {
        NobodyInFamily(schoolID: person.schoolId).listBlock()
      }

      if family.isEmpty {
        SchoolShelf {
          SchoolCover(.kind(.home), title: NoAdult.title, line: NoAdult.line, ground: .needed)
        }
        .listBlock()
      } else {
        Doors {
          ForEach(family, id: \.id) { one in
            let talk = talks.first { $0.audience == nil && $0.withId == one.adultId }

            Door(
              one.name.full,
              art: .faces([FacePerson(id: one.adultId, initials: one.name.initials)]),
              line: words(one),
              open: talk.map { talk in { router.open(TalkPage(deliveryID: talk.id)) } })
          }
        }
        .listBlock()
      }
    }

    if !others.isEmpty {
      Section {
        ForEach(others, id: \.id) { talk in
          TalkLink(
            talk: talk, about: talk.children,
            school: sessions.current?.who.schools.first { $0.id == person.schoolId })
        }
      } header: {
        SectionTitle(Text("Messages", tableName: "Teacher"))
      }
    }
  }

  private func words(_ one: StudentFamily.Element) -> String {
    [
      Relation.name(one.relation),
      one.mayPickUp
        ? String(
          localized: "can pick up", table: "Teacher",
          comment: "After who somebody is to a student, such as “Mother · can pick up”.") : nil,
    ].compactMap(\.self).joinedFacts()
  }
}
