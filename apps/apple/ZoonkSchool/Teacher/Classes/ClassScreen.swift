import SwiftUI
import ZoonkSchoolsAPI

/// One class, with `name` drawn at once.
struct ClassPage: SchoolPage {
  let classID: String
  let name: String

  var failureScreen: FailureScreen { .classes }
  var screen: some View { ClassScreen(page: self) }
}

/// A class: what's next for it, then everything somebody does with it, each its own page.
private struct ClassScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let page: ClassPage

  var body: some View {
    let read = dependencies.teacher.classes.classes[page.classID]

    Group {
      switch read.state {
      case .loaded(let seen): SeenClassPage(seen: seen)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(page.name)
    .modifier(ClassMenu(seen: read.value))
    .loads(read)
  }
}

extension SeenClass {
  /// Its teacher's page is another than that of whoever looks after it.
  var isTaughtByReader: Bool { taught.contains(where: \.isMine) }

  /// Somebody with two jobs here may give work in one subject and only see another's.
  func mayGiveWork(in subjectID: String) -> Bool {
    subjects.contains { $0.id == subjectID && $0.mayGiveWork }
  }

  func address(_ path: String, query: KeyValuePairs<String, String> = [:]) -> URL {
    WebAddress.school("classes/\(id)/\(path)", query: query)
  }
}

/// What's done less often with a class.
private struct ClassMenu: ViewModifier {
  @Environment(SchoolRouter.self) private var router

  let seen: SeenClass?

  func body(content: Content) -> some View {
    let may = seen?.may
    let teaches = seen?.isTaughtByReader == true
    let gives = may?.giveWork == true && seen?.students.isEmpty == false
    let hasColleagues = seen?.taught.contains { !$0.isMine && $0.teachers != nil } == true
    let seesTeachers = may?.changeClass == false && hasColleagues
    let isShown =
      [may?.seeAttendance, may?.writeFamilies, may?.seeKeys, may?.seePapers, may?.changeClass]
      .contains(true)
      || seesTeachers || (!teaches && (gives || may?.askRoom == true))

    content.taskOptions(isShown: isShown, label: Text("Screen options", tableName: "Player")) {
      if let seen {
        if seen.may.seeAttendance {
          Button {
            router.open(AttendancePage(place: RollPlace(classID: seen.id), picksDay: true))
          } label: {
            Label {
              Text(
                "Attendance on another day", tableName: "Teacher",
                comment: "[button] Opens a class's attendance, to go to a day before today.")
            } icon: {
              Image(systemName: "calendar")
            }
          }
        }
        // What its teacher has doors for, for a leader who doesn't teach it.
        if !teaches, gives { GiveWorkLink(seen: seen) }
        if !teaches, seen.may.askRoom {
          Button {
            router.open(RoomPage(classID: seen.id, className: seen.name))
          } label: {
            Label {
              Text(
                "Ask the class", tableName: "Teacher",
                comment: "On a button. A teacher asks questions to a whole class at once.")
            } icon: {
              Image(systemName: "megaphone")
            }
          }
        }
        if seen.may.writeFamilies {
          Button {
            router.open(NewMessagePage(to: .schoolClass(seen.id)))
          } label: {
            Label {
              Text("Write to the families", tableName: "Teacher")
            } icon: {
              Image(systemName: "bubble")
            }
          }
        }
        if seen.may.seeKeys {
          WebPageButton(
            words: Text("How students log in", tableName: "Teacher"), page: seen.address("keys"))
        }
        if teaches, seen.may.seePapers, !seen.students.isEmpty {
          WebPageButton(
            words: Text(
              "Print papers", tableName: "Teacher",
              comment: "[button] Opens what a class has to print, such as its report cards."),
            page: seen.address("papers"))
        }
        if seesTeachers {
          Button {
            router.open(ClassTeachersPage(classID: seen.id))
          } label: {
            Label {
              Text(
                "Its teachers", tableName: "Teacher",
                comment: "[button] Opens who teaches each subject of a class.")
            } icon: {
              Image(systemName: "person.2")
            }
          }
        }
        if seen.may.changeClass {
          Divider()
          WebPageButton(
            words: Text(
              "Change the class", tableName: "Teacher",
              comment: "Opens what a class is set up with."), page: seen.address("edit"))
        }
      }
    }
  }
}

private struct GiveWorkLink: View {
  let seen: SeenClass

  var body: some View {
    WebPageButton(words: Text(GiveWork.words(seen.hasLessons)), page: seen.address("give"))
  }
}

enum GiveWork {
  static func words(_ hasLessons: Bool) -> LocalizedStringResource {
    hasLessons
      ? LocalizedStringResource(
        "Give work", table: "Teacher",
        comment: "[button] A teacher gives a class something to do.")
      : LocalizedStringResource(
        "New test", table: "Teacher", comment: "[button] Starts a test for many classes at once.")
  }
}

private struct SeenClassPage: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @Environment(SchoolRouter.self) private var router
  @Environment(\.openURL) private var openURL
  @State private var picked: String?

  let seen: SeenClass

  /// A teacher's own day in this class. Nil for whoever only looks after it.
  private var own: TeacherToday? {
    seen.isTaughtByReader ? dependencies.today.teacher.value : nil
  }

  var body: some View {
    let learned = (seen.may.seeLearning ? seen.subjects.filter(\.hasWork) : [])
      .map { dependencies.teacher.classes.learning[$0.id] }
    // Whoever gives reads who has no path yet, and anybody else who's stuck.
    let paths =
      seen.hasLessons && seen.may.seeLearning && seen.may.giveWork
      ? dependencies.teacher.paths.shares[seen.id] : nil
    let own = own
    let subject = subject(own)
    let reads: [any CachedResource] =
      (paths.map { [$0] } ?? learned)
      + (seen.isTaughtByReader ? [dependencies.today.teacher] : [])

    ZoonkList {
      Section {
        ThingHead(seen.name) { here(isAsked: own != nil && subject?.isLanguage != true) }
      }

      if own != nil, let subject, seen.subjects.count > 1 {
        Section { subjects(current: subject.id).listBlock() }
      }

      if seen.students.isEmpty, seen.may.changeClass {
        Section { emptyCover.listBlock() }
      } else if let subject, subject.isLanguage {
        LanguageWeekSection(subjectID: subject.id, name: seen.name)
      } else if let subject, let own {
        Section {
          ClassCover(
            day: OwnDay(
              own.only(seen.id, subject.id),
              isOffline: dependencies.today.teacher.lastReadFailed, dependencies),
            seen: seen, subject: subject, questions: dependencies.today.questions
          )
          .listBlock()
        }
      }

      Section {
        doors(stuck: stuck(paths, learned), subjectID: subject?.id, own: own).listBlock()
      }
    }
    .loads(reads, refreshable: false)
    .onVisitEnd { dependencies.today.questions.leave() }
  }

  /// The subject the page is about: the one picked, or else the one they're writing about, is on or
  /// comes next.
  private func subject(_ own: TeacherToday?) -> SeenClass.SubjectsPayloadPayload? {
    let now = dependencies.clock.now
    let meetings = own?.meetings.filter { $0.classId == seen.id } ?? []
    let ahead =
      dependencies.today.questions.unsent(in: meetings)
      ?? meetings.first { $0.endsAt.map { $0 > now } ?? false }
    let next = own?.classes.first { $0.classId == seen.id }?.subjects
      .filter { $0.next != nil }
      .min {
        ($0.next?.value1.startsAt ?? .distantFuture) < ($1.next?.value1.startsAt ?? .distantFuture)
      }
    let soon = ahead?.classSubjectId ?? next?.classSubjectId
    return seen.subjects.first { $0.id == picked } ?? seen.subjects.first { $0.id == soon }
      ?? seen.subjects.first
  }

  /// How many of the class need a hand with something, each counted once.
  private func stuck(_ paths: Resource<ClassPaths>?, _ learned: [Resource<ClassLearning>]) -> Int {
    guard !seen.may.giveWork else {
      return Set(paths?.value?.needs.flatMap(\.personIds) ?? []).count
    }
    return Set(learned.compactMap(\.value).flatMap(\.needs.additionalProperties.keys)).count
  }

  /// Who's here today, by what this phone just took before what the school says. The cover asks for it
  /// while nobody took it, so nothing else does.
  @ViewBuilder private func here(isAsked: Bool) -> some View {
    if let attendance = seen.attendance, !seen.students.isEmpty {
      let zone = sessions.current?.who.schools.first { $0.id == seen.schoolId }?.timeZone
      let today = PlanDate.today(
        dependencies.clock.now, in: zone.flatMap(TimeZone.init(identifier:)) ?? .current)
      let place = RollPlace.today(
        today, of: seen.id, read: (day: attendance.day, slot: attendance.slot))
      let mine = dependencies.teacher.attendance.onDevice.map(\.content).first {
        $0.input.classID == place.classID && $0.input.day == place.day
          && (place.slot == nil || $0.input.slot == place.slot)
      }
      let taken =
        mine.map { HereChip.Taken(here: $0.here, of: $0.students.count) }
        ?? (place.slot == nil
          ? nil : attendance.taken.map { HereChip.Taken(here: $0.here, of: $0.of) })

      if taken != nil || !isAsked {
        HereChip(taken: taken) { router.open(AttendancePage(place: place)) }
      }
    }
  }

  private func subjects(current: String) -> some View {
    SubjectRow(
      subjects: seen.subjects.map { one in
        SubjectRow.Subject(
          id: one.id, name: SchoolSubject.name(one.name.additionalProperties, in: seen.languages),
          art: .subject(one.key, languages: seen.languages), pick: { picked = one.id })
      },
      current: current,
      add: seen.may.changeClass
        ? .init(label: String(localized: "Add a subject", table: "Teacher")) {
          openURL(seen.address("subjects/add"))
        } : nil)
  }

  private var emptyCover: some View {
    SchoolShelf {
      SchoolCover(
        .circle(ClassCircle(name: seen.name, isNamed: true)),
        title: String(
          localized: "Who’s in \(seen.name)?", table: "Teacher",
          comment: "Asks a teacher who the students of a class are. The variable is the class.")
      ) {
        WebPageButton(
          words: Text("Add students", tableName: "Teacher"), page: seen.address("students")
        )
        .buttonStyle(.mainAction)
      }
    }
  }

  /// Always in this order, and only what's theirs.
  private func doors(stuck: Int, subjectID: String?, own: TeacherToday?) -> some View {
    let teaches = seen.isTaughtByReader
    let hasStudents = !seen.students.isEmpty
    let toCheck =
      own?.toCheck.first { $0.classId == seen.id }?.subjects
      .first { $0.classSubjectId == subjectID }?.count ?? 0

    return Doors {
      Door(
        String(localized: "Students", table: "Teacher"),
        art: hasStudents
          ? .faces(
            seen.students.prefix(3).map {
              FacePerson(id: $0.personId, initials: $0.name.initials)
            }) : .kind(.loginCard),
        count: .init(
          value: stuck, tone: .needed,
          label: String(
            localized: "\(stuck) need a hand", table: "Teacher",
            comment: "Said by a screen reader: how many students are stuck on something."))
      ) { router.open(StudentsPage(classID: seen.id)) }

      if teaches, seen.may.giveWork, hasStudents {
        Door(
          String(localized: GiveWork.words(seen.hasLessons)),
          kind: seen.hasLessons ? .giveWork : .test, isOnWeb: true
        ) { openURL(seen.address("give", query: subjectID.map { ["subject": $0] } ?? [:])) }
      }
      if seen.may.seeWork {
        Door(
          ClassWorkPage.title(seen.hasLessons), kind: .theirWork,
          count: .init(
            value: toCheck,
            label: String(
              localized: "\(toCheck) to check", table: "Today",
              comment: "How much of what students handed in waits for their teacher to read it."))
        ) {
          router.open(
            ClassWorkPage(classID: seen.id, className: seen.name, subjectID: subjectID))
        }
      }
      if seen.learnsToWrite {
        Door(
          String(
            localized: "Writing", table: "Teacher",
            comment: "Opens how each child of a class writes, while they learn to."),
          kind: .writing, isOnWeb: true
        ) { openURL(seen.address("writing")) }
      }
      if teaches, seen.may.askRoom {
        Door(
          String(
            localized: "Ask the class", table: "Teacher",
            comment: "On a button. A teacher asks questions to a whole class at once."),
          kind: .askClass
        ) {
          router.open(
            RoomPage(classID: seen.id, className: seen.name, classSubjectID: subjectID))
        }
      }
      if seen.may.plan {
        Door(
          String(
            localized: "classPlan", defaultValue: "Plan", table: "Teacher",
            comment: "[noun] What a class is going to be taught."), kind: .plan, isOnWeb: true
        ) { openURL(seen.address("plan", query: subjectID.map { ["subject": $0] } ?? [:])) }
      }
      if seen.may.seeMarks {
        let graded = seen.subjects.filter(\.maySeeMarks)
        let of = graded.first { $0.id == subjectID } ?? graded.first
        Door(
          String(localized: "Grades", table: "Teacher", comment: "The marks students got."),
          kind: .grades, isOnWeb: true
        ) { openURL(seen.address("grades", query: of.map { ["subject": $0.id] } ?? [:])) }
      }
      // Printing is what the office does there. Its teacher has it in the "…" menu.
      if !teaches, seen.may.seePapers, hasStudents {
        Door(
          String(localized: "Papers", table: "Teacher", comment: "What's printed about a class."),
          kind: .papers, isOnWeb: true
        ) { openURL(seen.address("papers")) }
      }
    }
  }
}

extension TeacherToday {
  /// What's of one class and one of its subjects, or stands for the whole class.
  fileprivate func only(_ classID: String, _ subjectID: String) -> TeacherToday {
    func isOf(_ one: String?) -> Bool { one == nil || one == subjectID }
    var today = self
    today.meetings = meetings.filter { $0.classId == classID && isOf($0.classSubjectId) }
    if let next, next.classId != classID || !isOf(next.classSubjectId) { today.next = nil }
    return today
  }
}

/// What's next for one subject of a class, by the clock, as on Today.
private struct ClassCover: View {
  @Environment(SchoolRouter.self) private var router

  let day: OwnDay
  let seen: SeenClass
  let subject: SeenClass.SubjectsPayloadPayload
  let questions: FinishQuestions

  private var name: String {
    SchoolSubject.name(subject.name.additionalProperties, in: seen.languages)
  }

  var body: some View {
    switch day.cover {
    case .meeting(let meeting, let isOwed): SchoolShelf { cover(meeting, isOwed: isOwed) }
    case .next(let next):
      SchoolShelf {
        let planned = next.plans.first { $0.title != nil }
        shown(planned?.title, planned?.picture, when: when(next.day, next.starts)) {
          planAction(next.plans.first?.id)
        }
      }
    case .test, nil:
      if let next = day.today.classes.first(where: { $0.classId == seen.id })?.subjects
        .first(where: { $0.classSubjectId == subject.id })?.next?.value1
      {
        SchoolShelf { shown(nil, nil, when: when(next.day, next.starts)) { planAction(nil) } }
      }
    }
  }

  @ViewBuilder private func cover(_ meeting: TeacherMeeting, isOwed: Bool) -> some View {
    let step = isOwed ? DayStep.attendance : meeting.times.step(at: day.now)

    if step == .finish, !day.isOffline {
      FinishCover(
        question: questions.of(meeting, takesPhotos: day.takesPhotos(at: meeting.schoolId)),
        art: day.picture(of: meeting), name: seen.name)
    } else {
      let isOn = step != .ready && !isOwed
      let planned = meeting.plans.first { $0.title != nil }
      shown(
        planned?.title, planned?.picture,
        when: isOn
          ? String(
            localized: "Now", table: "Teacher", comment: "A class is on at this moment.")
          : when(meeting.day, meeting.starts)
      ) {
        if step == .attendance {
          Button {
            router.open(AttendancePage(place: meeting.rollPlace))
          } label: {
            Text("Take attendance", tableName: "Today")
          }
          .buttonStyle(.mainAction)
        } else if !day.isOffline {
          if step == .ready || meeting.state != .planned || meeting.plans.isEmpty {
            planAction(meeting.plans.first?.id)
          } else if seen.hasLessons, let plan = meeting.plans.first {
            StartClassButton(planID: plan.id)
          }
        }
      }
    }
  }

  private func shown(
    _ topic: String?, _ picture: WirePicture?, when: String,
    @ViewBuilder action: () -> some View
  ) -> some View {
    SchoolCover(
      .topic(picture, subject: subject.key, languages: seen.languages), title: topic ?? name,
      line: when, actions: action)
  }

  @ViewBuilder private func planAction(_ planID: String?) -> some View {
    if let planID, seen.hasLessons {
      SeePlanButton(planID: planID)
    } else if planID == nil, seen.may.plan {
      WebPageButton(
        words: Text("Plan it", tableName: "Teacher", comment: "[button] Plans a class."),
        page: seen.address("plan", query: ["subject": subject.id])
      )
      .buttonStyle(.mainAction)
    }
  }

  private func when(_ on: String, _ starts: String?) -> String {
    let today = day.date(at: seen.schoolId)
    return [
      on != today || starts == nil ? SchoolDay.inLine(on, today: today) : nil,
      starts.map(SchoolDay.time),
    ].compactMap(\.self).joined(separator: " ").labelCased(.appLanguage)
  }
}

/// Who teaches what there.
struct ClassTeachersPage: SchoolPage {
  let classID: String

  var failureScreen: FailureScreen { .classes }
  var screen: some View { ClassTeachersScreen(page: self) }
}

private struct ClassTeachersScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let page: ClassTeachersPage

  var body: some View {
    let read = dependencies.teacher.classes.classes[page.classID]
    let title = String(
      localized: "Its teachers", table: "Teacher",
      comment: "[button] Opens who teaches each subject of a class.")

    Group {
      if let seen = read.value {
        ZoonkList {
          Section { PageHeader(title) }
          Section {
            Doors {
              ForEach(seen.taught.filter { $0.teachers != nil }, id: \.id) { one in
                Door(
                  SchoolSubject.name(one.name.additionalProperties, in: seen.languages),
                  art: .subject(one.key, languages: seen.languages), line: one.teachers, open: nil)
              }
            }
            .listBlock()
          }
        }
      } else {
        PageLoading()
      }
    }
    .barTitleAfterHero(title)
    .loads(read)
  }
}
