import SwiftUI
import ZoonkSchoolsAPI

/// Everybody in a class, and who's stuck on what.
struct StudentsPage: SchoolPage {
  let classID: String

  var failureScreen: FailureScreen { .classes }
  var screen: some View { StudentsScreen(page: self) }
}

private struct StudentsScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let page: StudentsPage

  var body: some View {
    let read = dependencies.teacher.classes.classes[page.classID]

    Group {
      switch read.state {
      case .loaded(let seen): SeenStudents(seen: seen)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(String(localized: "Students", table: "Teacher"))
    .loads(read)
  }
}

private struct SeenStudents: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @Environment(SchoolRouter.self) private var router

  let seen: SeenClass

  var body: some View {
    let learned = (seen.may.seeLearning ? seen.subjects.filter(\.hasWork) : []).map {
      (subjectID: $0.id, read: dependencies.teacher.classes.learning[$0.id])
    }
    let failed = learned.first { if case .failed = $0.read.state { true } else { false } }
    let groups = groups(in: learned.map { ($0.subjectID, $0.read.value) })

    ZoonkList {
      Section { PageHeader(LocalizedStringResource("Students", table: "Teacher")) }

      if seen.students.isEmpty {
        Section { nobody.listBlock() }
      } else {
        if let failed { Section { PartNotRead(read: failed.read).listBlock() } }
        if !groups.isEmpty { Section { StuckCover(seen: seen, groups: groups).listBlock() } }
        Section { FaceWall(people: seen.students.map(face)).listBlock() }
      }
    }
    .loads(learned.map(\.read), refreshable: false)
  }

  private func face(_ student: SeenClass.StudentsPayloadPayload) -> FaceWall.Person {
    FaceWall.Person(
      id: student.personId, name: ShownName(student.name),
      notes: TileNotes(alerts: student.alerts, number: isNumbered ? student.number : nil)
    ) { router.open(StudentPage(personID: student.personId, name: student.name.full)) }
  }

  private var isNumbered: Bool {
    sessions.current?.who.schools.first { $0.id == seen.schoolId }?.listsByNumber == true
  }

  /// Who's stuck on the same thing, in every subject this person has there, the largest group first.
  private func groups(in learned: [(subjectID: String, learning: ClassLearning?)]) -> [StuckGroup] {
    learned.flatMap { one in
      (one.learning?.groups ?? []).map { group in
        StuckGroup(
          subjectID: one.subjectID, group: group,
          skill: one.learning?.skills.first { $0.id == group.skillId }?.name ?? "")
      }
    }
    .sorted { $0.group.personIds.count > $1.group.personIds.count }
  }

  private var nobody: some View {
    SchoolShelf {
      SchoolCover(
        .circle(ClassCircle(name: seen.name, isNamed: true)),
        title: seen.may.changeClass
          ? String(
            localized: "Who’s in \(seen.name)?", table: "Teacher",
            comment: "Asks a teacher who the students of a class are. The variable is the class.")
          : String(
            localized: "No students yet", table: "Teacher",
            comment: "[school-need] A class nobody was put in yet."),
        ground: seen.may.changeClass ? .next : .calm
      ) {
        if seen.may.changeClass {
          WebPageButton(
            words: Text("Add students", tableName: "Teacher"), page: seen.address("students")
          )
          .buttonStyle(.mainAction)
        }
      }
    }
  }
}

private struct StuckGroup {
  let subjectID: String
  let group: ClassLearning.GroupsPayloadPayload
  let skill: String
}

/// Who's stuck on the same thing, one group at a time. Going to the next does nothing about this one.
private struct StuckCover: View {
  private static let mostNamed = 4

  @Environment(SchoolRouter.self) private var router
  @State private var index = 0

  let seen: SeenClass
  let groups: [StuckGroup]

  var body: some View {
    let current = index < groups.count ? index : 0
    let one = groups[current]
    let ids = Set(one.group.personIds)
    let stuck = seen.students.filter { ids.contains($0.personId) }

    SchoolShelf {
      SchoolCover(
        .faces(
          stuck.prefix(3).map { FacePerson(id: $0.personId, initials: $0.name.initials) }),
        title: names(stuck.map(\.name.short)),
        line: String(
          localized: "Stuck on: \(one.skill)", table: "Teacher",
          comment:
            "What some students of a class can't do yet. The variable is the skill's name."),
        ground: .needed
      ) {
        help(one)
      } chip: {
        if groups.count > 1 {
          Pager(current: current + 1, of: groups.count) { index = (current + 1) % groups.count }
        }
      }
      .openingLine(
        one.group.choice.map { choice in
          { router.show(sheet: StuckAnswerPage(choice: choice)) }
        })
    }
  }

  private func names(_ all: [String]) -> String {
    let more = all.count - Self.mostNamed
    let rest =
      more > 0
      ? [
        String(
          localized: "\(more) others", table: "Teacher",
          comment: "Ends a list of a few names, such as “Isaac, Kira and 2 others”.")
      ] : []
    return (all.prefix(Self.mostNamed) + rest).formatted(.list(type: .and).locale(.appLanguage))
  }

  /// Opens what helps. It gives nothing by itself.
  @ViewBuilder private func help(_ one: StuckGroup) -> some View {
    if seen.mayGiveWork(in: one.subjectID) {
      let hasPractice = one.group.hasPractice
      WebPageButton(
        words: hasPractice
          ? Text(
            "Find them practice", tableName: "Teacher",
            comment:
              "[button] Opens practice that would help a few students, for their teacher to choose from."
          )
          : Text("Teach it again", tableName: "Teacher"),
        page: seen.address(
          hasPractice ? "give" : "plan/skill",
          query: [
            "for": one.group.personIds.joined(separator: ","), "skill": one.group.skillId,
            "subject": one.subjectID,
          ])
      )
      .buttonStyle(.mainAction)
    } else if seen.may.askRoom {
      // Whoever stands in for their teacher gives nothing to take home, and can ask it again in class.
      Button {
        router.open(
          RoomPage(
            classID: seen.id, className: seen.name, classSubjectID: one.subjectID,
            skillID: one.group.skillId))
      } label: {
        Text(
          "Practice with the class", tableName: "Teacher",
          comment: "[button] Asks the whole class questions on a skill some students are missing.")
      }
      .buttonStyle(.mainAction)
    }
  }
}

/// What some students were asked and the wrong answer they all gave.
private struct StuckAnswerPage: SchoolPage {
  let choice: ClassLearning.GroupsPayloadPayload.ChoicePayload

  var failureScreen: FailureScreen { .classes }

  var screen: some View {
    DetailsSheet(title: Text("They said", tableName: "Teacher", comment: Self.about)) {
      Section {
        VStack(alignment: .leading, spacing: 16) {
          Text(withSigns: choice.question).typeStyle(.reading).foregroundStyle(.mutedForeground)
          Text(withSigns: choice.picked).typeStyle(.coverTitle)
          if let why = choice.misconception { Text(withSigns: why).typeStyle(.reading) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .listBlock()
      }
    }
  }

  private static let about: StaticString =
    "Over the wrong answer some students all gave to one question."
}
