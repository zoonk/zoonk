import SwiftUI
import ZoonkSchoolsAPI

/// One class, with `name` drawn at once. `subjectID` is the subject somebody came from.
struct ClassPage: SchoolPage {
  let classID: String
  let name: String
  var subjectID: String?

  var failureScreen: FailureScreen { .classes }
  var screen: some View { ClassScreen(page: self) }
}

/// A class and its students, with what everyone must know about each and how they're doing.
private struct ClassScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var notes = NoteWriting()

  let page: ClassPage

  var body: some View {
    let read = dependencies.teacher.classes.classes[page.classID]

    Group {
      switch read.state {
      case .loaded(let seen): SeenClassPage(seen: seen, page: page, notes: notes)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(page.name)
    .toolbar {
      if read.value?.may.writeFamilies == true {
        ToolbarItem(placement: .topBarTrailing) {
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
      }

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
    .writesNotes(notes)
    .loads(read)
  }
}

private struct SeenClassPage: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var pickedID: String?

  let seen: SeenClass
  let page: ClassPage
  let notes: NoteWriting

  init(seen: SeenClass, page: ClassPage, notes: NoteWriting) {
    self.seen = seen
    self.page = page
    self.notes = notes
    _pickedID = State(initialValue: page.subjectID)
  }

  private var worked: [SeenClass.SubjectsPayloadPayload] { seen.subjects.filter(\.hasWork) }

  private var subjectID: String? {
    guard seen.may.seeLearning else { return nil }
    return (worked.first { $0.id == pickedID } ?? worked.first)?.id
  }

  var body: some View {
    let read = subjectID.map { dependencies.teacher.classes.learning[$0] }
    let learning = read?.value
    let work = seen.may.giveWork ? dependencies.teacher.tests.work[page.classID] : nil
    let reads: [(any CachedResource)?] = [read, work]
    let stuck = Set(learning?.group?.personIds ?? [])

    ZoonkList {
      Section {
        PageHeader(seen.name) {
          if seen.may.askRoom {
            Button {
              router.open(
                RoomPage(
                  classID: page.classID, className: page.name,
                  classSubjectID: pickedID ?? page.subjectID))
            } label: {
              Label {
                Text(
                  "Ask everyone", tableName: "Teacher",
                  comment: "A teacher asks the whole class at once.")
              } icon: {
                Image(systemName: "hand.raised")
              }
            }
            .buttonStyle(.outline)
            .besideTitle()
          }
        }
        .listBlock()

      }

      Section { if let work { TestsToRead(page: page, read: work) } }

      Section {
        if worked.count > 1, let subjectID {
          PickChips(
            worked.map {
              .init(
                id: $0.id,
                name: SchoolSubject.name($0.name.additionalProperties, in: seen.languages))
            }, picked: subjectID, name: Text("Subjects", tableName: "Teacher")
          ) { pickedID = $0 }
          .listBlock()
        }
      }

      Section {
        if let read, case .failed = read.state { PartNotRead(read: read).listBlock() }

        if let learning, !stuck.isEmpty {
          Stuck(learning: learning, people: seen.students.filter { stuck.contains($0.personId) })
            .listBlock()
        }
      }

      Section {
        if seen.students.isEmpty {
          Text("No students yet", tableName: "Teacher")
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .listBlock()
        }

        // Whoever needs a hand comes first.
        ForEach(
          seen.students.filter { stuck.contains($0.personId) }
            + seen.students.filter { !stuck.contains($0.personId) }, id: \.personId
        ) { student in
          StudentLine(
            student: student,
            states: learning?.students.additionalProperties[student.personId] ?? [],
            write: seen.noteKinds.isEmpty
              ? nil
              : {
                notes.start(
                  .init(
                    personID: student.personId, name: student.name.full,
                    kinds: seen.noteKinds.map(NoteKind.init)))
              })
        }
      }
    }
    .loads(reads.compactMap(\.self), refreshable: false)
  }
}

/// The class's tests a phone still has something to do for: a pile to read, or cards to hold up. The
/// rest is on the web.
private struct TestsToRead: View {
  @Environment(SchoolRouter.self) private var router

  let page: ClassPage
  let read: Resource<ClassWork>

  var body: some View {
    let tests = (read.value?.mayGive == true ? read.value?.work ?? [] : []).filter {
      $0.done < $0.of && ($0.way == .paper || $0.way == .cards)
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

/// Who needs a hand with the same thing, and what they answered.
private struct Stuck: View {
  private static let mostFaces = 6

  let learning: ClassLearning
  let people: [SeenClass.StudentsPayloadPayload]

  var body: some View {
    if let group = learning.group {
      let choice = group.choice

      VStack(alignment: .leading, spacing: 12) {
        // As many as the largest text leaves room for.
        ViewThatFits(in: .horizontal) {
          ForEach((1...Self.mostFaces).reversed(), id: \.self) { faces($0) }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
          Text(
            verbatim: people.map(\.name.short).formatted(
              .list(type: .and).locale(.appLanguage))))

        VStack(alignment: .leading, spacing: 4) {
          Text(
            verbatim: choice?.misconception
              ?? learning.skills.first { $0.id == group.skillId }?.name ?? ""
          )
          .typeStyle(.rowTitle)

          Group {
            if let choice {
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
      }
      .padding(20)
      .frame(maxWidth: .infinity, alignment: .leading)
      .overlay { RoundedRectangle(cornerRadius: Radius.xxl).strokeBorder(Color(.border)) }
      .accessibilityElement(children: .contain)
    }
  }

  private func faces(_ most: Int) -> some View {
    HStack(spacing: -8) {
      ForEach(people.prefix(most), id: \.personId) { Face(initials: $0.name.initials) }
    }
  }
}

private struct StudentLine: View {
  @Environment(SchoolRouter.self) private var router

  let student: SeenClass.StudentsPayloadPayload
  let states: [SkillState]
  let write: (() -> Void)?

  var body: some View {
    HStack(spacing: 12) {
      if let write {
        Button(action: write) {
          Face(initials: student.name.initials, size: 36)
            .overlay(alignment: .bottomTrailing) {
              Image(systemName: "pencil")
                .typeStyle(.small)
                .foregroundStyle(.mutedForeground)
                .padding(2)
                .background(Color(.background), in: .circle)
                .offset(x: 3, y: 3)
            }
            .contentShape(MinimumHitArea())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(
          Text(
            "Write a note about \(student.name.full)", tableName: "Teacher",
            comment: "On a student's face. The variable is the student."))
      } else {
        Face(initials: student.name.initials, size: 36)
      }

      Button {
        router.open(StudentPage(personID: student.personId, name: student.name.full))
      } label: {
        ListRow(student.name.full, valuePart: .declared) {
          EmptyView()
        } trailing: {
          if !states.isEmpty { SkillCells(states: states) }
        }
        .disclosureChevron()
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
    }

    ForEach(student.alerts, id: \.self) { words in
      AlertLine(words: words)
        .typeStyle(.note)
        .rowInsets(.top, 0)
    }
  }
}

/// A unit's skills for one student: full, half or empty, so nothing depends on color.
private struct SkillCells: View {
  /// More than this take narrower cells, so a name keeps its room on a phone.
  private static let mostWide = 8

  @ScaledMetric(relativeTo: .body) private var height = 16.0

  let states: [SkillState]

  var body: some View {
    HStack(spacing: 2) {
      ForEach(states.indices, id: \.self) { index in
        RoundedRectangle(cornerRadius: 2)
          .fill(.surface3)
          .frame(width: states.count > Self.mostWide ? 7 : 12, height: height)
          .overlay(alignment: .bottom) {
            Rectangle().fill(.success).frame(height: height * share(states[index]))
          }
          .clipShape(.rect(cornerRadius: 2))
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "Knows \(states.count { $0 == .full }) of \(states.count) skills, learning \(states.count { $0 == .half })",
        tableName: "Teacher", comment: "About one student."))
  }

  private func share(_ state: SkillState) -> Double {
    switch state {
    case .full: 1
    case .half: 0.5
    default: 0
    }
  }
}
