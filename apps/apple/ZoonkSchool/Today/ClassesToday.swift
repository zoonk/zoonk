import SwiftUI
import ZoonkSchoolsAPI

typealias SchoolToday = ZoonkSchoolsAPI.Components.Schemas.SeeSchoolDayOutput
private typealias ClassDay = SchoolToday.ClassesPayloadPayload

/// A school's day by class, as the web's: who's away and who hasn't said. On a day without classes
/// it's the last one there was, so whoever leads a school never opens a blank page.
struct ClassesToday: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let read: Resource<SchoolToday>
  /// Whether they may also take a class's attendance, or put it right.
  let mayTake: Bool
  /// Whoever teaches has their own day to look at, and may never have the school's.
  let showsWait: Bool

  var body: some View {
    switch read.state {
    case .loaded(let school):
      if let day = school.day, !school.classes.isEmpty { classes(of: school, on: day) }
    // Only some of its classes are theirs.
    case .failed(.notFound), .empty: EmptyView()
    case .failed: Section { PartNotRead(read: read).listBlock() }
    case .idle, .loading:
      if showsWait {
        Section { ProgressView().frame(maxWidth: .infinity, minHeight: 120).listBlock() }
      }
    }
  }

  private func classes(of school: SchoolToday, on day: String) -> some View {
    let now = dependencies.clock.now

    return Section {
      DayList(
        items: school.classes, id: \.id,
        words: DayListWords(
          title: Self.name, all: Self.name, find: Text("Class or student", tableName: "Today"),
          needs: Text(verbatim: SchoolNeed.attendance.words),
          nothing: Text("Nobody by that name", tableName: "Today")),
        name: { ([$0.name] + $0.missing.map(\.name)).joined(separator: " ") },
        hasNeed: { !$0.late(at: now).isEmpty }
      ) {
        ClassRow(one: $0, day: day, late: $0.late(at: now), mayTake: mayTake)
      }
    } header: {
      title(of: school, on: day)
    }
  }

  private static let name = Text(
    "Classes", tableName: "Today", comment: "The groups of students a school teaches.")

  @ViewBuilder private func title(of school: SchoolToday, on day: String) -> some View {
    let date = Text(
      verbatim: PlanDate.format(day, .sentence, today: school.today, weekday: true)
        .labelCased(.appLanguage))

    // Before every class says, how many came is of a part nobody can see from the number.
    if let came = school.came, school.classes.allSatisfy({ $0.came != nil }) {
      HereToday(came: .init(here: came.here, of: came.of), counted: date)
    } else {
      SectionTitle(date)
    }
  }
}

extension Resource<SchoolToday> {
  /// True until the school says there's no day to draw.
  var mayHaveClasses: Bool {
    switch state {
    case .loaded(let school): school.day != nil && !school.classes.isEmpty
    case .failed(.notFound), .empty: false
    case .failed, .idle, .loading: true
    }
  }
}

extension ClassDay {
  /// Its times nobody took and that are late already.
  fileprivate func late(at now: Date) -> [UntakenPayloadPayload] {
    untaken.filter { $0.lateAt <= now }
  }
}

private struct ClassRow: View {
  @Environment(SchoolRouter.self) private var router

  let one: ClassDay
  let day: String
  let late: [ClassDay.UntakenPayloadPayload]
  let mayTake: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Button(action: open) {
        ListRow(one.name, footnote: need) {
        } trailing: {
          if let came = one.came { CameToday(came: .init(here: came.here, of: came.of)) }
        }
        .disclosureChevron()
      }

      if !one.missing.isEmpty { Missing(students: one.missing) }
    }
    // The row holds a button for each name too, and takes no tap for all of them.
    .buttonStyle(.plain)
  }

  private var need: Text? {
    guard !late.isEmpty else { return nil }
    let teachers = late.compactMap(\.teacher).reduce(into: [String]()) { all, teacher in
      if !all.contains(teacher) { all.append(teacher) }
    }
    return needLine(([SchoolNeed.attendance.words] + teachers).joinedFacts())
  }

  private func open() {
    if mayTake {
      router.open(
        AttendancePage(
          place: RollPlace(
            classID: one.id, day: day, slot: (late.first ?? one.untaken.first)?.slot)))
    } else {
      router.open(ClassPage(classID: one.id, name: one.name))
    }
  }
}

/// Who's away, by name, each a way to their own page.
private struct Missing: View {
  /// What a name's tap has over and under its line, over the row's own space.
  private static let reach: CGFloat = 10

  @Environment(SchoolRouter.self) private var router

  let students: [ClassDay.MissingPayloadPayload]

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Image(systemName: "person.slash")
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      FlowLayout(spacing: 16, rowSpacing: 0) {
        ForEach(students, id: \.id) { student in
          Button {
            router.open(StudentPage(personID: student.id, name: student.name))
          } label: {
            Text(verbatim: student.name)
              .multilineTextAlignment(.leading)
              .padding(.vertical, Self.reach)
              .contentShape(.rect)
          }
        }
      }
    }
    .typeStyle(.body)
    .padding(.bottom, -Self.reach)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text("Not here", tableName: "Today", comment: "Students who aren't at school today."))
  }
}
