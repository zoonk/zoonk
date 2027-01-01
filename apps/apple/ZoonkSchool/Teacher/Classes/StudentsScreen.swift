import SwiftUI
import ZoonkSchoolsAPI

/// Everybody in a class, who needs a hand and how far along their path everybody else is.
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
    .saysWhatWasDone()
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
    let paths =
      seen.hasLessons && seen.may.seeLearning ? dependencies.teacher.paths.shares[seen.id] : nil
    let reads = [paths as (any CachedResource)?].compactMap(\.self) + learned.map(\.read)
    let failed: (any CachedResource)? =
      if case .failed = paths?.state { paths } else {
        learned.first { if case .failed = $0.read.state { true } else { false } }?.read
      }
    let needs = paths?.value?.needs ?? []
    let covers = StudentCovers(
      students: seen.students.map(\.personId), needs: needs.map(\.personIds),
      groups: groups(in: learned.map { ($0.subjectID, $0.read.value) }),
      mayGive: seen.may.giveWork, isOneMistake: { $0.group.choice != nil })

    ZoonkList {
      Section { PageHeader(LocalizedStringResource("Students", table: "Teacher")) }

      if seen.students.isEmpty {
        Section { nobody.listBlock() }
      } else {
        if let failed { Section { PartNotRead(read: failed).listBlock() } }
        if covers.count > 0 {
          Section { StudentsCover(seen: seen, covers: covers, needs: needs).listBlock() }
        }
        Section {
          FaceWall(
            people: seen.students.map { student in
              face(student, path: paths?.value?.paths.first { $0.personId == student.personId })
            }
          )
          .listBlock()
        }
      }
    }
    .loads(reads, refreshable: false)
  }

  /// Its ring is how far along their path they are, and an amber dot somebody who did all of it and still
  /// needs a hand.
  private func face(
    _ student: SeenClass.StudentsPayloadPayload, path: SchoolSchemas.StudentPathShare?
  ) -> FaceWall.Person {
    FaceWall.Person(
      id: student.personId, name: ShownName(student.name),
      share: path.map { Double($0.done) / Double(max($0.of, 1)) }, keepsRing: true,
      hasDot: path?.stillNeeds == true, dotTone: .needed,
      notes: TileNotes(alerts: student.alerts, number: isNumbered ? student.number : nil),
      said: path.map { path in
        [
          PathDots.words(done: path.done, of: path.of),
          path.stillNeeds
            ? String(
              localized: "still needs a hand", table: "Paths",
              comment:
                "Said by a screen reader of a student who finished a learning path and still can't do what it was for."
            ) : nil,
        ].compactMap(\.self).joined(separator: ", ")
      }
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

/// Who needs something from their teacher, one thing at a time: the students with no path yet first, then
/// each mistake several made alike. Going to the next does nothing about this one.
private struct StudentsCover: View {
  private static let mostNamed = (needs: 3, stuck: 4)

  @Environment(SchoolRouter.self) private var router
  @State private var index = 0

  let seen: SeenClass
  let covers: StudentCovers<StuckGroup>
  let needs: [SchoolSchemas.ClassNeed]

  var body: some View {
    let current = index < covers.count ? index : 0
    let hasNeeds = !covers.needAHand.isEmpty

    SchoolShelf {
      if hasNeeds, current == 0 {
        needCover(pager(current))
      } else {
        stuckCover(covers.groups[current - (hasNeeds ? 1 : 0)], pager(current))
      }
    }
  }

  private func pager(_ current: Int) -> Pager {
    Pager(current: current + 1, of: covers.count) { index = (current + 1) % covers.count }
  }

  private func students(_ ids: [String]) -> [SeenClass.StudentsPayloadPayload] {
    let ids = Set(ids)
    return seen.students.filter { ids.contains($0.personId) }
  }

  private func faces(_ students: [SeenClass.StudentsPayloadPayload]) -> Art {
    .faces(students.prefix(3).map { FacePerson(id: $0.personId, initials: $0.name.initials) })
  }

  private func needCover(_ pager: Pager) -> some View {
    let who = students(covers.needAHand)

    return SchoolCover(
      faces(who), title: names(who.map(\.name.short), most: Self.mostNamed.needs),
      line: String(
        localized: "Need a hand with \(needs.count) skills", table: "Paths",
        comment: "Under the names of some students of a class: how many skills they need help with."
      ), ground: .needed
    ) {
      Button {
        router.open(PathsPage(paths: PathsFor(classID: seen.id)))
      } label: {
        Text(
          "See the paths", tableName: "Paths",
          comment:
            "[button] Opens the learning paths some students could be given, to look at first."
        )
      }
      .buttonStyle(.mainAction)
    } chip: {
      pager
    }
    .openingLine { router.show(sheet: NeedsPage(classID: seen.id, needs: needs)) }
  }

  private func stuckCover(_ one: StuckGroup, _ pager: Pager) -> some View {
    let stuck = students(one.group.personIds)

    return SchoolCover(
      faces(stuck), title: names(stuck.map(\.name.short), most: Self.mostNamed.stuck),
      line: String(
        localized: "Stuck on: \(one.skill)", table: "Teacher",
        comment: "What some students of a class can't do yet. The variable is the skill's name."),
      ground: .needed
    ) {
      help(one)
    } chip: {
      pager
    }
    .openingLine(
      one.group.choice.map { choice in
        { router.show(sheet: StuckAnswerPage(choice: choice)) }
      })
  }

  private func names(_ all: [String], most: Int) -> String {
    let more = all.count - most
    let rest =
      more > 0
      ? [
        String(
          localized: "\(more) others", table: "Teacher",
          comment: "Ends a list of a few names, such as “Isaac, Kira and 2 others”.")
      ] : []
    return (all.prefix(most) + rest).formatted(.list(type: .and).locale(.appLanguage))
  }

  /// Opens what helps a mistake several made. It gives nothing by itself.
  @ViewBuilder private func help(_ one: StuckGroup) -> some View {
    if seen.mayGiveWork(in: one.subjectID) {
      WebPageButton(
        words: Text("Teach it again", tableName: "Teacher"),
        page: seen.address(
          "plan/skill",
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

/// The skills some students of a class need help with, each a press from the paths for it.
private struct NeedsPage: SchoolPage {
  let classID: String
  let needs: [SchoolSchemas.ClassNeed]

  var failureScreen: FailureScreen { .classes }
  var screen: some View { NeedsSheet(page: self) }
}

private struct NeedsSheet: View {
  @Environment(SchoolRouter.self) private var router

  let page: NeedsPage

  var body: some View {
    DetailsSheet(
      title: Text(
        "Need a hand", tableName: "Paths",
        comment: "[heading] The skills some students of a class need help with.")
    ) {
      Section {
        ForEach(page.needs, id: \.skillId) { need in
          Button {
            router.open(
              PathsPage(paths: PathsFor(classID: page.classID, skillID: need.skillId)))
          } label: {
            ListRow(Text(withSigns: need.name), titleStyle: .body, valuePart: .declared) {
              EmptyView()
            } trailing: {
              Text("\(need.personIds.count) students", tableName: "Teacher").typeStyle(.meta)
            }
            .disclosureChevron()
          }
          .tint(.primary)
        }
      }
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
