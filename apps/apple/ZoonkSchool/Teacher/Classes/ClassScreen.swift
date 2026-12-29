import SwiftUI
import ZoonkSchoolsAPI

/// One class, with `name` drawn at once.
struct ClassPage: SchoolPage {
  let classID: String
  let name: String

  var failureScreen: FailureScreen { .classes }
  var screen: some View { ClassScreen(page: self) }
}

/// A class and its students, with what everyone must know about each and who needs a hand.
private struct ClassScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let page: ClassPage

  var body: some View {
    let read = dependencies.teacher.classes.classes[page.classID]

    Group {
      switch read.state {
      case .loaded(let seen): SeenClassPage(seen: seen, page: page)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(page.name)
    .toolbar {
      if read.value?.may.seeAttendance == true {
        ToolbarItem(placement: .topBarTrailing) {
          Button {
            router.open(AttendancePage(place: RollPlace(classID: page.classID)))
          } label: {
            Label {
              Text("Attendance", tableName: "Teacher")
            } icon: {
              Image(systemName: "person.crop.circle.badge.checkmark")
            }
            .labelStyle(.titleAndIcon)
          }
        }
      }
    }
    .modifier(ClassMenu(page: page, seen: read.value))
    .loads(read)
  }
}

/// What a teacher does less often with a class. All but writing is on the web's own pages.
private struct ClassMenu: ViewModifier {
  @Environment(SchoolRouter.self) private var router

  let page: ClassPage
  let seen: SeenClass?

  func body(content: Content) -> some View {
    let may = seen?.may
    let isShown =
      [
        may?.writeFamilies, may?.plan, may?.seeWork, may?.seeMarks, may?.seeKeys, may?.changeClass,
      ].contains(true)

    content.taskOptions(isShown: isShown, label: Text("Screen options", tableName: "Player")) {
      if may?.writeFamilies == true {
        Button {
          router.open(NewMessagePage(to: .schoolClass(page.classID)))
        } label: {
          Label {
            Text("Write to the families", tableName: "Teacher")
          } icon: {
            Image(systemName: "bubble")
          }
        }
      }

      if may?.plan == true {
        link(
          Text(
            "Planning", tableName: "Teacher", comment: "What a class is going to be taught."),
          to: "plan")
      }
      if may?.seeWork == true {
        link(
          seen?.hasLessons == true
            ? Text(
              "Work", tableName: "Teacher", comment: "[class-work] What a class was given to do.")
            : Text("Tests", tableName: "Teacher"), to: "work")
      }
      if may?.seeMarks == true {
        link(
          Text("Grades", tableName: "Teacher", comment: "The marks students got."), to: "grades")
      }
      if may?.seeKeys == true {
        link(Text("How students log in", tableName: "Teacher"), to: "keys")
      }
      if may?.changeClass == true {
        link(
          Text("Class setup", tableName: "Teacher", comment: "The page that sets up one class."),
          to: "edit")
      }
    }
  }

  private func link(_ words: Text, to path: String) -> some View {
    WebPageButton(words: words, page: WebAddress.school("classes/\(page.classID)/\(path)"))
  }
}

private struct SeenClassPage: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  let seen: SeenClass
  let page: ClassPage

  var body: some View {
    let subjects = seen.may.seeLearning ? seen.subjects.filter(\.hasWork) : []
    let learned = subjects.map {
      (subjectID: $0.id, read: dependencies.teacher.classes.learning[$0.id])
    }
    let work = seen.may.giveWork ? dependencies.teacher.tests.work[page.classID] : nil
    let reads: [any CachedResource] = learned.map { $0.read } + (work.map { [$0] } ?? [])
    let needs = needs(in: learned.compactMap { $0.read.value })
    let failed = learned.first { if case .failed = $0.read.state { true } else { false } }

    ZoonkList {
      Section {
        PageHeader(seen.name, supporting: Text(verbatim: facts)).listBlock()
        ClassActions(seen: seen, page: page)
      }

      Section {
        if let failed { PartNotRead(read: failed.read).listBlock() }

        if let stuck = stuck(in: learned.map { ($0.subjectID, $0.read.value) }) {
          stuck.listBlock()
        }
      }

      Section { if let work { TestsToRead(seen: seen, page: page, read: work) } }

      // Whoever keeps the class came for who teaches it, and its teacher for the students.
      if seen.may.changeClass { ClassSubjects(seen: seen) }

      Section {
        if seen.students.isEmpty {
          Text(
            "No students yet", tableName: "Teacher",
            comment: "[school-need] A class nobody was put in yet."
          )
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .listBlock()
        }

        ForEach(seen.students, id: \.personId) { student in
          StudentLine(
            student: student, needs: needs[student.personId] ?? [], isNumbered: isNumbered)
        }
      }

      if !seen.may.changeClass { ClassSubjects(seen: seen) }
    }
    .loads(reads, refreshable: false)
  }

  /// One group at a time, the largest, whichever of their subjects it's in.
  private func stuck(in learned: [(subjectID: String, learning: ClassLearning?)]) -> Stuck? {
    learned.compactMap { one in
      one.learning.flatMap { learning in
        learning.group.map { group in
          Stuck(
            page: page, seen: seen, subjectID: one.subjectID, group: group,
            skill: learning.skills.first { $0.id == group.skillId }?.name)
        }
      }
    }
    .max { $0.group.personIds.count < $1.group.personIds.count }
  }

  private var isNumbered: Bool {
    sessions.current?.who.schools.first { $0.id == seen.schoolId }?.listsByNumber == true
  }

  private var facts: String {
    let own = seen.taught.filter(\.isMine).map {
      SchoolSubject.name($0.name.additionalProperties, in: seen.languages)
    }
    return [taughtFacts(own), seen.students.isEmpty ? nil : students(seen.students.count)]
      .compactMap(\.self).joinedFacts()
  }

  /// The skills each student needs a hand with, in every subject on this page.
  private func needs(in learned: [ClassLearning]) -> [String: [String]] {
    learned.reduce(into: [:]) { all, learning in
      let names = Dictionary(learning.skills.map { ($0.id, $0.name) }) { first, _ in first }

      for (personID, skills) in learning.needs.additionalProperties {
        all[personID, default: []] += skills.compactMap { names[$0] }
      }
    }
  }
}

extension SeenClass {
  /// Somebody with two jobs here may give work in one subject and only see another's.
  fileprivate func mayGiveWork(in subjectID: String) -> Bool {
    subjects.contains { $0.id == subjectID && $0.mayGiveWork }
  }
}

/// What a teacher does with the class most. An empty one has nobody to give anything to.
private struct ClassActions: View {
  @Environment(SchoolRouter.self) private var router

  let seen: SeenClass
  let page: ClassPage

  var body: some View {
    let gives = seen.may.giveWork && !seen.students.isEmpty

    if seen.may.askRoom || gives {
      AccessibilityStack(spacing: 8) {
        if seen.may.askRoom {
          Button {
            router.open(RoomPage(classID: page.classID, className: page.name))
          } label: {
            Label {
              Text(
                "Ask everyone", tableName: "Teacher",
                comment: "A teacher asks the whole class at once.")
            } icon: {
              Image(systemName: "hand.raised")
            }
          }
        }
        if gives {
          WebPageButton(
            words: seen.hasLessons
              ? Text(
                "Give work", tableName: "Teacher",
                comment: "[button] A teacher gives a class something to do.")
              : Text(
                "New test", tableName: "Teacher",
                comment: "[button] Starts a test for many classes at once."),
            page: WebAddress.school("classes/\(page.classID)/give"))
        }
      }
      .buttonStyle(.outline)
      .controlSize(.large)
      .buttonSizing(.flexible)
      .followsBlock()
      .listBlock()
    }
  }
}

/// Who teaches what there, once there's a colleague to look for.
private struct ClassSubjects: View {
  let seen: SeenClass

  var body: some View {
    let named = seen.taught.filter { $0.teachers != nil }

    if named.contains(where: { !$0.isMine }) {
      Section {
        ForEach(named, id: \.id) { one in
          ListRow(
            SchoolSubject.name(one.name.additionalProperties, in: seen.languages),
            description: one.teachers.map { Text(verbatim: $0) }
          ) {
            SubjectGlyph(subject: SchoolSubject.color(of: one.key))
          }
        }
      } header: {
        SectionTitle(Text("Subjects", tableName: "Teacher"))
      }
    }
  }
}

/// The class's tests a phone still has something to do for: a pile to read, or cards to hold up. The
/// rest is on the web.
private struct TestsToRead: View {
  @Environment(SchoolRouter.self) private var router

  let seen: SeenClass
  let page: ClassPage
  let read: Resource<ClassWork>

  var body: some View {
    let tests = (read.value?.work ?? []).filter {
      seen.mayGiveWork(in: $0.classSubjectId) && $0.done < $0.of
        && ($0.way == .paper || $0.way == .cards)
    }

    if case .failed = read.state { PartNotRead(read: read).listBlock() }

    ForEach(tests, id: \.id) { test in
      let isPaper = test.way == .paper

      Button {
        if isPaper {
          router.open(PilePage(assignmentID: test.id, title: test.title))
        } else {
          router.open(
            RoomPage(
              classID: page.classID, className: page.name, classSubjectID: test.classSubjectId,
              testID: test.id))
        }
      } label: {
        ListRow(
          test.title,
          description: isPaper
            ? Text(
              "Read the tests", tableName: "Teacher",
              comment: "[button] Reads a pile of paper tests with the phone's camera.")
            : Text("Ask with cards", tableName: "Teacher"), valuePart: .declared
        ) {
          RowSymbol(isPaper ? "camera" : "qrcode.viewfinder")
        } trailing: {
          Meter(value: Double(test.done), total: Double(max(test.of, 1)))
            .frame(width: 56)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(
              Text(
                "\(test.done) of \(test.of) did it", tableName: "Teacher",
                comment: "How many students, of how many in the class."))
        }
        .disclosureChevron()
        .paddedAsDividedRow()
      }
      .tint(.primary)
      .padsItselfAsDividedRow()
    }
  }
}

/// Who made the same mistake, what they answered, and what to do about it.
private struct Stuck: View {
  @Environment(SchoolRouter.self) private var router

  private static let mostNamed = 6

  let page: ClassPage
  let seen: SeenClass
  let subjectID: String
  let group: ClassLearning.GroupPayload
  let skill: String?

  private var names: String {
    let ids = Set(group.personIds)
    let all = seen.students.filter { ids.contains($0.personId) }.map(\.name.short)
    let more = all.count - Self.mostNamed
    let rest =
      more > 0
      ? [
        String(
          localized: "\(more) more", table: "Teacher",
          comment: "After some students' names: how many others there are.")
      ] : []
    return (all.prefix(Self.mostNamed) + rest).formatted(.list(type: .and).locale(.appLanguage))
  }

  var body: some View {
    CardFace {
      VStack(alignment: .leading, spacing: 4) {
        Text(verbatim: names).typeStyle(.rowTitle)
        Text(verbatim: group.choice?.misconception ?? skill ?? "").typeStyle(.body)

        Group {
          if let choice = group.choice {
            Text(
              "\(choice.question) They said \("“\(choice.picked)”")", tableName: "Teacher",
              comment:
                "What some students answered: what they were asked, then the wrong answer they all gave."
            )
          } else {
            Text("Two wrong answers in a row", tableName: "Teacher")
          }
        }
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
      }

      action
        .buttonStyle(.mainAction)
        .controlSize(.large)
        .buttonSizing(.flexible)
        .padding(.top, 4)
    }
  }

  /// Whoever stands in for their teacher gives nothing to take home, and can ask it again in class.
  @ViewBuilder private var action: some View {
    if seen.mayGiveWork(in: subjectID) {
      WebPageButton(
        words: Text("Give practice", tableName: "Teacher"),
        page: WebAddress.school(
          "classes/\(page.classID)/give",
          query: [
            "for": group.personIds.joined(separator: ","), "skill": group.skillId,
            "subject": subjectID,
          ]))
    } else if seen.may.askRoom {
      Button {
        router.open(
          RoomPage(
            classID: page.classID, className: page.name, classSubjectID: subjectID,
            skillID: group.skillId))
      } label: {
        Text(
          "Practice with the class", tableName: "Teacher",
          comment: "[button] Asks the whole class questions on a skill some students are missing.")
      }
    }
  }
}

/// Under a name is only what a teacher acts on: what everyone must know about them, and the skills
/// they need a hand with.
private struct StudentLine: View {
  @Environment(SchoolRouter.self) private var router

  let student: SeenClass.StudentsPayloadPayload
  let needs: [String]
  let isNumbered: Bool

  var body: some View {
    Button {
      router.open(StudentPage(personID: student.personId, name: student.name.full))
    } label: {
      ListRow(name, description: alerts, footnote: need) {
        Face(initials: student.name.initials, size: 36)
      } trailing: {
        EmptyView()
      }
      .disclosureChevron()
      .paddedAsDividedRow()
    }
    .tint(.primary)
    .padsItselfAsDividedRow()
  }

  private var name: Text {
    guard isNumbered, let number = student.number else { return Text(verbatim: student.name.full) }
    return StudentNumber.before(student.name.full, number: number)
  }

  /// Their own page names every skill.
  private var need: Text? {
    nameSome(needs, most: 2).map {
      Text(verbatim: [String(localized: "Needs a hand", table: "Teacher"), $0].joinedFacts())
    }
  }

  private var alerts: Text? {
    student.alerts.isEmpty
      ? nil
      : student.alerts.dropFirst().reduce(alert(student.alerts[0])) { Text("\($0)\n\(alert($1))") }
  }

  private func alert(_ words: String) -> Text {
    let mark = Text(Image(systemName: "exclamationmark.circle"))
      .foregroundStyle(.warning)
      .accessibilityLabel(Text(verbatim: ""))
    return Text("\(mark) \(Text(verbatim: words))")
  }
}

/// A student's number in their class, before their name, where the school calls a class by it.
enum StudentNumber {
  static func before(_ name: String, number: Int) -> Text {
    let digits = Text(verbatim: number < 10 ? "\u{2007}\(number)" : "\(number)")
      .monospacedDigit()
      .foregroundStyle(.mutedForeground)
    return Text("\(digits)  \(Text(verbatim: name))")
  }
}
