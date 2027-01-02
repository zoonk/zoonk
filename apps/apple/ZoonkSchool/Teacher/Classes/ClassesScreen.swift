import SwiftUI
import ZoonkSchoolsAPI

/// Every class of a school, for whoever runs it.
struct AllClassesPage: SchoolPage {
  var failureScreen: FailureScreen { .classes }
  var screen: some View { ClassesScreen() }
}

/// The classes a teacher teaches, in every school of theirs, then the rest of the school's by grade.
struct ClassesScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  var body: some View {
    if let school = sessions.here.school {
      ClassList(read: dependencies.teacher.classes.lists[school.id], school: school)
        .id(school.id)
    }
  }
}

private struct ClassList: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let read: Resource<SchoolClasses>
  let school: SchoolHere

  var body: some View {
    let today = dependencies.today.teacher
    let day = school.areas["attendance"] == nil ? nil : dependencies.today.schools[school.id]

    Group {
      switch read.state {
      case .loaded(let list): page(list, own: today.value, day: day?.value)
      case .failed, .empty:
        PageNotRead(read)
          .barTitleAfterHero(String(localized: SchoolPlace.classes.title))
      case .idle, .loading:
        PageLoading()
          .barTitleAfterHero(String(localized: SchoolPlace.classes.title))
      }
    }
    .loads([read, today] + (day.map { [$0] } ?? []))
  }

  private func page(_ list: SchoolClasses, own: TeacherToday?, day: SchoolToday?) -> some View {
    let mine = own?.classes ?? []
    let others = list.grades(
      nobody: String(
        localized: "No teacher yet", table: "Teacher", comment: "A subject that has no teacher."))
    let canAdd = school.areas["classes"] == .change

    return PlacePage(
      .classes,
      action: { if canAdd, !mine.isEmpty || !others.isEmpty { NewClassButton() } },
      content: {
        if mine.isEmpty, others.isEmpty {
          Section { NoClasses(canAdd: canAdd).listBlock() }
        }
        if let own, !mine.isEmpty { Section { OwnClasses(today: own).listBlock() } }
        if !others.isEmpty {
          SchoolClassList(grades: others, day: day, isUnderOwn: !mine.isEmpty)
        }
      })
  }
}

private struct NewClassButton: View {
  @Environment(\.openURL) private var openURL

  var body: some View {
    Button {
      openURL(WebAddress.school("classes/new"))
    } label: {
      Label {
        Text("New class", tableName: "Teacher")
      } icon: {
        Image(systemName: "plus")
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.outline.icon)
  }
}

/// Before the first class: the way to make it, or for a teacher that the school hasn't yet.
private struct NoClasses: View {
  let canAdd: Bool

  var body: some View {
    SchoolShelf {
      if canAdd {
        SchoolCover(
          .kind(.school), title: String(localized: "Make your first class", table: "Teacher")
        ) {
          WebPageButton(
            words: Text("New class", tableName: "Teacher"), page: WebAddress.school("classes/new")
          )
          .buttonStyle(.mainAction)
        }
      } else {
        SchoolCover(
          .kind(.nothing), title: String(localized: "You don’t have a class yet", table: "Teacher"),
          ground: .calm)
      }
    }
  }
}

/// A teacher's classes, the one that's next first, each with what it's about and when.
private struct OwnClasses: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let today: TeacherToday

  var body: some View {
    let now = dependencies.clock.now
    let days = today.days(at: now)

    Doors {
      ForEach(today.classes, id: \.classId) { one in
        let isOn = today.meetings.contains {
          $0.classId == one.classId && ($0.startsAt.map { $0 <= now } ?? false)
            && !$0.times.isOver(at: now)
        }
        let next = one.next?.value1
        let topic =
          today.meetings.first {
            $0.classId == one.classId && $0.day == next?.day && $0.starts == next?.starts
          }?.plans.first?.title ?? one.subjects.first?.topic?.value1.title

        ClassCard(
          name: one.className, about: topic ?? subject(one), state: isOn ? .now : .plain,
          crest: crest(one.schoolId),
          line: isOn
            ? String(
              localized: "Now", table: "Teacher", comment: "A class is on at this moment.")
            : next.map { when($0, today: days.today(at: one.schoolId) ?? $0.day) }
        ) { router.open(ClassPage(classID: one.classId, name: one.className)) }
      }
    }
  }

  /// What they give there next, or the one thing they give there.
  private func subject(_ one: TeacherToday.ClassesPayloadPayload) -> String? {
    guard let first = one.subjects.first, one.next != nil || one.subjects.count == 1 else {
      return nil
    }
    let languages = today.meetings.first { $0.schoolId == one.schoolId }?.languages ?? []
    return SchoolSubject.name(first.subjectName.additionalProperties, in: languages)
  }

  private func when(
    _ next: ZoonkSchoolsAPI.Components.Schemas.NextTime, today: String
  ) -> String {
    [
      next.day == today ? nil : SchoolDay.inLine(next.day, today: today),
      SchoolDay.time(next.starts),
    ]
    .compactMap(\.self).joined(separator: " ").labelCased(.appLanguage)
  }

  private func crest(_ id: String) -> SchoolCrest? {
    guard today.schools.count > 1 else { return nil }
    return today.schools.first { $0.id == id }.map {
      SchoolCrest(name: $0.name, color: $0.color, url: $0.crestUrl.flatMap(URL.init), isNamed: true)
    }
  }
}

/// Every class of a school, by grade: who has it and how many are here.
private struct SchoolClassList: View {
  /// As many as somebody finds one in at a glance. With more, the grades narrow them.
  private static let easyToSee = 20

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var picked: String?

  let grades: [ClassGrade]
  let day: SchoolToday?
  let isUnderOwn: Bool

  var body: some View {
    let isLong = grades.flatMap(\.classes).count > Self.easyToSee
    let current = picked ?? grades.first?.id
    let shown = isLong ? grades.filter { $0.id == current } : grades

    if isLong {
      Section {
        FlowLayout(spacing: 8) {
          ForEach(grades) { grade in
            Button {
              picked = grade.id
            } label: {
              ClassCircle(name: grade.name, state: grade.id == current ? .picked : .plain)
            }
            .buttonStyle(.press)
            .accessibilityAddTraits(grade.id == current ? .isSelected : [])
          }
        }
        .listBlock()
      } header: {
        if isUnderOwn { SectionTitle(Self.others) }
      }
    }

    ForEach(shown) { grade in
      Section {
        Doors { ForEach(grade.classes) { door($0) } }.listBlock()
      } header: {
        if !grade.name.isEmpty {
          SectionTitle(Text(verbatim: grade.name))
        } else if isUnderOwn, !isLong {
          SectionTitle(Self.others)
        }
      }
    }
  }

  private static let others = Text(
    "The others", tableName: "Teacher",
    comment: "Over a school's classes that somebody doesn't teach, under their own.")

  private func door(_ one: ClassGrade.One) -> some View {
    // On a day without school the circles say nothing.
    let own = day.flatMap { day in
      day.day == day.today ? day.classes.first { $0.id == one.id } : nil
    }
    let here = own?.came.map {
      String(
        localized: "\($0.here) of \($0.of) here", table: "Look",
        comment: "How many students are here, of how many in the class. Opens attendance.")
    }

    return ClassCard(
      name: one.name, about: one.teachers,
      state: own?.circle(at: dependencies.clock.now) ?? .plain,
      line: here ?? (ClassCard.isCut(one.name) && !one.teachers.isEmpty ? one.teachers : nil)
    ) { router.open(ClassPage(classID: one.id, name: one.name)) }
  }
}
