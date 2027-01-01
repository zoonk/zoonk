import SwiftUI
import ZoonkSchoolsAPI

extension StudentLearning {
  /// A skill a student could be given a path for.
  struct Need {
    let classSubjectID: String
    let skill: SchoolSchemas.StudentSkill
  }

  /// What they need a hand with first, in a subject whoever is reading gives work in and where they're on
  /// no path.
  func need(beside paths: [StudentWork.Path]) -> Need? {
    let open = Set(paths.filter { !$0.isFinished }.map(\.classSubjectID))

    return subjects.lazy.compactMap { subject in
      guard subject.mayGive, let id = subject.classSubjectId, !open.contains(id),
        let first = subject.skills.first, first.level == .needsHand
      else { return nil }
      return Need(classSubjectID: id, skill: first)
    }.first
  }
}

/// How a student does: the path they're on, what they know, how they write and what they did.
struct StudentWorkPart: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var changing: PathToChange?

  let personID: String
  let person: Resource<SeenPerson>

  var body: some View {
    let store = dependencies.teacher
    let learning = store.classes.knows[personID]
    let road = store.classes.roads[personID]

    StudentPartList(
      read: store.paths.work[personID], title: StudentPart.work.title,
      others: [person, learning, road]
    ) { work in
      let subjects = learning.value?.subjects.filter { !$0.skills.isEmpty } ?? []

      if let classID = work.classID, let today = work.today {
        ForEach(work.paths) { path in
          Section {
            StudentPathCard(path: path, personID: personID, today: today) {
              changing = PathToChange(path, classID: classID, personID: personID)
            }
            .listBlock()
          }
        }
      }

      if case .failed = learning.state { Section { PartNotRead(read: learning).listBlock() } }
      ForEach(subjects, id: \.key) { subject in
        Skills(
          subject: subject, languages: learning.value?.languages ?? [],
          isAlone: subjects.count == 1, personID: personID)
      }
      if let road = road.value { WritingRoadView(road: road) }
      if !work.done.isEmpty, let today = work.today { Done(done: work.done, today: today) }

      if work.paths.isEmpty, work.done.isEmpty, subjects.isEmpty, road.value == nil,
        learning.value != nil, !road.isUnread
      {
        NoWork(classID: person.value?.student.classes.first?.id, personID: personID)
      }
    }
    .presentsSheet(item: $changing) { ChangePathSheet(changing: $0) }
  }
}

extension Resource {
  /// Nobody knows yet whether there's anything.
  fileprivate var isUnread: Bool {
    switch state {
    case .idle, .loading: true
    case .empty, .failed, .loaded: false
    }
  }
}

/// Nobody can say how they do yet. Whoever may gives them something from here.
private struct NoWork: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let classID: String?
  let personID: String

  var body: some View {
    let seen = classID.map { dependencies.teacher.classes.classes[$0] }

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
          if let seen = seen?.value, seen.may.giveWork, seen.hasLessons {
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

/// Every skill a student was asked about in a subject: what needs a hand first, then what they're getting
/// to, then what they know.
private struct Skills: View {
  @Environment(SchoolRouter.self) private var router

  let subject: StudentLearning.SubjectsPayloadPayload
  let languages: [String]
  /// With one alone, the skills themselves say which.
  let isAlone: Bool
  let personID: String

  var body: some View {
    Section {
      FirstRows(subject.skills, id: \.id, most: 4) { skill in
        if subject.mayOpen {
          Button {
            router.open(StudentSkillPage(personID: personID, skillID: skill.id, name: skill.name))
          } label: {
            row(skill).disclosureChevron()
          }
          .tint(.primary)
        } else {
          row(skill)
        }
      }
    } header: {
      if !isAlone {
        HStack(spacing: 12) {
          ArtView(art: .subject(subject.key, languages: languages), side: 36)
          SectionTitle(
            Text(
              verbatim: SchoolSubject.name(subject.name.additionalProperties, in: languages)))
        }
      }
    }
  }

  private func row(_ skill: SchoolSchemas.StudentSkill) -> some View {
    ListRow(skill.name, titleStyle: .body, valuePart: .declared) {
      LevelMark(level: skill.level)
    } trailing: {
      SkillCodes(codes: skill.codes)
    }
    .accessibilityElement(children: .combine)
  }
}

/// What a student did, the newest first. Nothing here says what they didn't.
private struct Done: View {
  @Environment(\.stacksContent) private var isStacked

  let done: [DoneWork]
  let today: String

  var body: some View {
    Section {
      FirstRows(done, id: \.assignmentId) { one in
        Link(
          destination: WebAddress.school(
            "\(one.kind == .test ? "tests" : "given")/\(one.assignmentId)")
        ) {
          row(one)
        }
        .foregroundStyle(.primary)
      }
    } header: {
      SectionTitle(
        Text(
          "What they did", tableName: "Paths",
          comment: "[heading] The lessons, exercises and tests a student did, the newest first."))
    }
  }

  private func row(_ one: DoneWork) -> some View {
    HStack(spacing: 12) {
      ArtView(art: .topic(one.picture, kind: one.kind.picture), side: 36)
      VStack(alignment: .leading, spacing: 2) {
        Text(withSigns: one.title)
          .typeStyle(.rowTitle)
          .wholeWords(one.title, in: .rowTitle)
        Text(verbatim: SchoolDay.past(one.doneOn, today: today))
          .typeStyle(.meta).foregroundStyle(.mutedForeground)
        if isStacked { howItWent(one) }
      }
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)

      if !isStacked { howItWent(one) }
      OutsideMark()
        .typeStyle(.smallButton)
        .foregroundStyle(.faint)
        .accessibilityHidden(true)
    }
    .contentShape(.rect)
    .accessibilityElement(children: .combine)
  }

  /// How many they got right, or that they did it.
  @ViewBuilder private func howItWent(_ one: DoneWork) -> some View {
    if let marks = one.marks {
      Text(verbatim: "\(marks.right)/\(marks.of)")
        .typeStyle(.data)
        .fixedSize()
        .accessibilityLabel(Text(verbatim: RightOf.words(marks.right, of: marks.of)))
    } else {
      Image(systemName: "checkmark")
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.success))
        .accessibilityLabel(Text(verbatim: StopLine.done))
    }
  }
}

/// How many of a few questions a student got right.
enum RightOf {
  static func words(_ right: Int, of: Int) -> String {
    String(
      localized: "\(right) of \(of) right", table: "Paths",
      comment: "How many of a few questions a student got right.")
  }
}
