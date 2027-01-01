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
    let seen = schoolClass.flatMap { one in
      school?.areas["work"] == nil ? nil : store.classes[one.id]
    }
    let isUnreached = student.hears?.isEmpty == true
    let family = isUnreached && may.seeFamily ? store.families[page.personID] : nil
    let reads: [(any CachedResource)?] = [days, knows, seen, family]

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

      if isUnreached {
        Section { nobodyHears(family).listBlock() }
      } else if let schoolClass, seen?.value?.may.giveWork == true,
        let subject = knows?.value?.subjects.first(where: { !$0.toLearn.isEmpty }),
        let skill = subject.toLearn.first
      {
        let give = seen?.value?.practice(skill.id, in: subject.key, for: page.personID)
        Section {
          practice(skill, page: give ?? WebAddress.school("classes/\(schoolClass.id)/give"))
            .listBlock()
        }
      }

      Section {
        Doors {
          if may.seeLearning { door(.work) }
          if may.seeAttendance { door(.days, line: days?.value.flatMap(daysAway)) }
          if may.seeNotes || may.writeNotes { door(.notes) }
          if may.seeFamily { door(.family) }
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

  private func door(_ part: StudentPart, line: String? = nil) -> some View {
    Door(String(localized: part.title), kind: part.picture, line: line) {
      router.open(StudentPartPage(part: part, personID: page.personID, name: page.name))
    }
  }

  /// This term's.
  private func daysAway(_ read: StudentDays) -> String? {
    let count = read.days.filter { $0.state == .away }.count
    return count > 0 ? count.formatted() : nil
  }

  /// The school can't reach home. With somebody on file it's for them to get messages, and nobody is
  /// added twice.
  @ViewBuilder private func nobodyHears(_ family: Resource<StudentFamily>?) -> some View {
    let canAdd = school?.areas["contacts"] == .change
    let hasAdult = family?.value?.isEmpty == false

    if let family, family.value == nil, !family.lastReadFailed {
      ProgressView().frame(maxWidth: .infinity, minHeight: 200)
    } else {
      SchoolShelf {
        SchoolCover(
          .kind(hasAdult ? .message : .home),
          title: hasAdult
            ? String(
              localized: "Nobody at home gets messages", table: "Teacher",
              comment:
                "Nobody in a student's family has a phone or an email the school can use.")
            : NoAdult.title,
          line: canAdd
            ? nil
            : hasAdult
              ? String(
                localized: "Ask the office to choose who gets them", table: "Teacher",
                comment:
                  "To a teacher, when a student's adults are on file and none of them gets messages."
              )
              : NoAdult.line, ground: .needed
        ) {
          if canAdd {
            WebPageButton(
              words: hasAdult
                ? Text(
                  "Choose who gets them", tableName: "Teacher",
                  comment:
                    "[button] Under “Nobody at home gets messages”: opens the student's family.")
                : Text("Add an adult", tableName: "Teacher"),
              page: WebAddress.school(
                "people/\(page.personID)/family", query: hasAdult ? [:] : ["ask": "add"])
            )
            .buttonStyle(.mainAction)
          }
        }
      }
    }
  }

  private func practice(
    _ skill: StudentLearning.SubjectsPayloadPayload.ToLearnPayloadPayload, page: URL
  ) -> some View {
    SchoolShelf {
      SchoolCover(
        .kind(.practice), title: skill.name,
        line: String(
          localized: "Still learning", table: "Teacher",
          comment: "Over the name of a skill a student doesn't know yet."), ground: .needed
      ) {
        WebPageButton(
          words: Text(
            "Find \(person.givenName) practice", tableName: "Teacher",
            comment: "[button] Opens the practice there is for a student on one skill."),
          page: page
        )
        .buttonStyle(.mainAction)
      }
    }
  }
}

extension SeenClass {
  /// Where practice on one skill starts for one student, in the subject it's of.
  fileprivate func practice(_ skillID: String, in subjectKey: String, for personID: String) -> URL {
    subjects.first { $0.key == subjectKey }.map {
      address("give", query: ["for": personID, "skill": skillID, "subject": $0.id])
    } ?? address("give", query: ["for": personID, "skill": skillID])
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
        "Notes", table: "Teacher", comment: "What a student's teachers wrote about them.")
    case .work:
      LocalizedStringResource(
        "Work", table: "Teacher", comment: "How a student does in what they were given.")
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
        StudentPartList(read: store.days[page.personID], title: page.part.title) {
          Missed(read: $0)
        }
      case .family:
        StudentPartList(
          read: store.families[page.personID], title: page.part.title,
          others: [person, dependencies.talks.talks]
        ) { family in
          if let person = person.value {
            Family(family: family, person: person)
          }
        }
      case .notes:
        StudentPartList(read: store.notes[page.personID], title: page.part.title, others: [person])
        {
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
      case .work:
        let road = store.roads[page.personID]
        StudentPartList(
          read: store.knows[page.personID], title: page.part.title, others: [person, road]
        ) { learning in
          if learning.subjects.isEmpty, road.value == nil {
            NoWork(classID: person.value?.student.classes.first?.id, personID: page.personID)
          }
          Knows(
            learning: learning, classID: person.value?.student.classes.first?.id,
            personID: page.personID)
          if let road = road.value { WritingRoadView(road: road) }
        }
      }
    }
    .barTitleAfterHero(String(localized: page.part.title))
    .writesNotes(notes)
  }
}

/// One read under its name. What else the page needs never holds it back.
private struct StudentPartList<Value: Equatable & Sendable, Content: View, Action: View>: View {
  let read: Resource<Value>
  let title: LocalizedStringResource
  var others: [any CachedResource] = []
  @ViewBuilder let content: (Value) -> Content
  /// At the end of the title.
  @ViewBuilder let action: (Value) -> Action

  var body: some View {
    Group {
      switch read.state {
      case .loaded(let value):
        ZoonkList {
          Section { PageHeader(title) { action(value) } }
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
    read: Resource<Value>, title: LocalizedStringResource, others: [any CachedResource] = [],
    @ViewBuilder content: @escaping (Value) -> Content
  ) {
    self.init(read: read, title: title, others: others, content: content) { _ in EmptyView() }
  }
}

/// Nobody can say how they do yet. Whoever may gives them something from here.
private struct NoWork: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let classID: String?
  let personID: String

  var body: some View {
    let seen = classID.flatMap { dependencies.teacher.classes.classes[$0].value }

    Section {
      SchoolShelf {
        SchoolCover(
          .kind(.theirWork),
          title: String(
            localized: "No work yet", table: "Teacher",
            comment:
              "A student hasn't answered anything yet, so nobody can say how they do."),
          ground: .unwritten
        ) {
          if let seen, seen.may.giveWork, seen.hasLessons {
            WebPageButton(
              words: Text(GiveWork.words(true)),
              page: seen.address("give", query: ["for": personID])
            )
            .buttonStyle(.mainAction)
          }
        }
      }
      .listBlock()
    }
  }
}

/// By subject, how many of the skills they met they know, and the ones they don't know yet by name.
private struct Knows: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let learning: StudentLearning
  let classID: String?
  let personID: String

  var body: some View {
    let seen = classID.flatMap { dependencies.teacher.classes.classes[$0].value }

    ForEach(learning.subjects, id: \.key) { subject in
      Section {
        FirstRows(subject.toLearn, id: \.id) { skill in
          if let seen, seen.may.giveWork {
            Link(destination: seen.practice(skill.id, in: subject.key, for: personID)) {
              row(skill.name, isGiven: true)
            }
            .foregroundStyle(.primary)
          } else {
            row(skill.name, isGiven: false)
          }
        }
      } header: {
        HStack(spacing: 12) {
          ArtView(art: .subject(subject.key, languages: learning.languages), side: 36)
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

  private func row(_ skill: String, isGiven: Bool) -> some View {
    ListRow(Text(withSigns: skill), titleStyle: .body, valuePart: .declared) {
      RowSymbol("circle.dashed")
    } trailing: {
      if isGiven {
        HStack(spacing: 8) {
          Text("Give practice", tableName: "Teacher").typeStyle(.meta)
          OutsideMark()
        }
        .foregroundStyle(.mutedForeground)
      }
    }
    .accessibilityElement(children: .combine)
    .accessibilityLabel(
      Text(
        "\(Text("Still learning:", tableName: "Teacher", comment: "Before the name of a skill a student doesn't know yet.")) \(Text(withSigns: skill))"
      ))
  }
}

/// The days of this term they didn't come or came late, or that they came every day.
private struct Missed: View {
  let read: StudentDays

  var body: some View {
    if read.days.contains(where: { $0.state == .away || $0.state == .late }) {
      DaysAtSchool(read: read)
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
            line: isTaken
              ? read.term.map {
                SchoolSubject.name($0.additionalProperties, in: read.languages)
              } : nil,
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
              comment: "Nobody wrote a note about a student yet."), ground: .unwritten)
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
