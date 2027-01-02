import SwiftUI
import ZoonkSchoolsAPI

/// What a class was given, each by its picture with how much of it came in.
struct ClassWorkPage: SchoolPage {
  let classID: String
  let className: String
  /// The one the class's page was on, which giving something starts with.
  var subjectID: String?

  var failureScreen: FailureScreen { .classes }
  var screen: some View { ClassWorkScreen(page: self) }

  static func title(_ hasLessons: Bool) -> String {
    hasLessons
      ? String(
        localized: "Their work", table: "Teacher",
        comment: "[class-work] What a class was given to do.")
      : String(localized: "Tests", table: "Teacher")
  }
}

private typealias Given = ClassWork.WorkPayloadPayload

private struct ClassWorkScreen: View {
  /// More than a screen of cards, so a class with several subjects shows one at a time.
  private static let many = 12

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(\.openURL) private var openURL
  @State private var picked: String?

  let page: ClassWorkPage

  init(page: ClassWorkPage) {
    self.page = page
    _picked = State(initialValue: page.subjectID)
  }

  var body: some View {
    let read = dependencies.teacher.tests.work[page.classID]

    Group {
      switch read.state {
      case .loaded(let all): list(all)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(ClassWorkPage.title(read.value?.hasLessons ?? true))
    .toolbar {
      if let all = read.value, !all.work.isEmpty {
        ToolbarItem(placement: .topBarTrailing) {
          ClassReportLink(page: address("report", in: all))
        }
      }
    }
    .loads(read)
  }

  private func list(_ all: ClassWork) -> some View {
    let isLong = all.work.count > Self.many && all.subjects.count > 1
    let subject = subject(in: all)
    let current = isLong ? subject : nil
    let shown = all.work.filter { current == nil || $0.classSubjectId == current }
    let onPaths = Set(
      all.paths.filter { current == nil || $0.classSubjectId == current }.flatMap(\.personIds)
    ).count
    let hasWork = !shown.isEmpty || onPaths > 0

    return ZoonkList {
      Section {
        PageHeader(ClassWorkPage.title(all.hasLessons)) {
          if all.mayGive, hasWork {
            WebPageButton(
              words: Text(GiveWork.words(all.hasLessons)),
              page: address("give", in: all)
            )
            .buttonStyle(.mainAction)
            .besideTitle()
          }
        }
      }

      if isLong {
        Section { subjects(of: all, current: current).listBlock() }
      }

      Section {
        if !hasWork {
          SchoolShelf {
            SchoolCover(
              .kind(all.hasLessons ? .giveWork : .test),
              title: all.hasLessons
                ? String(localized: "Nothing given yet", table: "Teacher")
                : String(localized: "No tests yet", table: "Teacher")
            ) {
              if all.mayGive {
                WebPageButton(
                  words: Text(GiveWork.words(all.hasLessons)), page: address("give", in: all)
                )
                .buttonStyle(.mainAction)
              }
            }
          }
          .listBlock()
        } else {
          GivenList(
            work: shown, onPaths: onPaths, today: all.today,
            openPaths: { router.open(StudentsPage(classID: page.classID)) }, open: open
          )
          .listBlock()
        }
      }
    }
  }

  /// The one that's picked, while the class has it.
  private func subject(in all: ClassWork) -> String? {
    all.subjects.first { $0.id == picked }?.id
  }

  private func address(_ part: String, in all: ClassWork) -> URL {
    WebAddress.school(
      "classes/\(page.classID)/\(part)", query: subject(in: all).map { ["subject": $0] } ?? [:])
  }

  /// The subjects something was given in. A second press shows all of them again.
  private func subjects(of all: ClassWork, current: String?) -> some View {
    SubjectRow(
      subjects: all.subjects.filter { one in
        one.id == current || all.work.contains { $0.classSubjectId == one.id }
      }.map { one in
        SubjectRow.Subject(
          id: one.id, name: SchoolSubject.name(one.name.additionalProperties, in: all.languages),
          art: .subject(one.key, languages: all.languages)
        ) { picked = one.id == current ? nil : one.id }
      }, current: current)
  }

  /// A phone reads a pile of papers and a class's cards. The rest of each is the web's page.
  private func open(_ one: Given) {
    if one.isOnWeb {
      openURL(WebAddress.school("\(one.kind == .test ? "tests" : "given")/\(one.id)"))
    } else if one.way == .paper {
      router.open(PilePage(assignmentID: one.id, title: one.title))
    } else {
      router.open(
        RoomPage(
          classID: page.classID, className: page.className, classSubjectID: one.classSubjectId,
          testID: one.id))
    }
  }
}

/// What the class did in a term and what it knows, on a page the web has. Not a `WebPageButton`: a bar draws
/// a label by its icon alone.
private struct ClassReportLink: View {
  let page: URL

  var body: some View {
    Link(destination: page) {
      HStack(spacing: 6) {
        Text(
          "Class report", tableName: "Teacher",
          comment: "One page about what a class did in a term and what it knows.")
        OutsideMark()
      }
      .typeStyle(.button)
    }
    .accessibilityElement(children: .combine)
  }
}

extension Given {
  /// Questions asked out loud, with nobody's hands counted.
  private var isUncounted: Bool { kind == .quickCheck && done == 0 }

  fileprivate var isAllIn: Bool { isUncounted || (of > 0 && done >= of && toCheck == 0) }

  /// Its page is the web's, unless there's a pile of papers or a class's cards left to read.
  fileprivate var isOnWeb: Bool {
    kind != .test || done >= of || (way != .paper && way != .cards)
  }

  /// What the day is: the one it's due by, was due or, where nobody set one, was given.
  fileprivate func day(today: String) -> String {
    guard let dueOn else {
      return String(
        localized: "Given \(SchoolDay.past(givenOn, today: today))", table: "Teacher",
        comment: "When a class was given some work, such as “Given Tuesday” or “Given Fri, Dec 4”.")
    }
    guard dueOn >= today else {
      let day = SchoolDay.past(dueOn, today: today)
      return kind == .test
        ? String(
          localized: "Was on \(day)", table: "Teacher",
          comment: "When a test was. The variable is a weekday or a date.")
        : String(
          localized: "Due \(day)", table: "Teacher",
          comment: "When work was due, once that day passed. The variable is a date.")
    }

    return kind == .test
      ? SchoolDay.test(
        SchoolDay.near(dueOn, today: today), on: dueOn, opensOn: opensOn, today: today)
      : SchoolDay.by(dueOn, today: today)
  }
}

/// Rows on a phone and cards where there's room: all of what waits for the teacher, then the newest of
/// the rest.
private struct GivenList: View {
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.stacksContent) private var isStacked

  let work: [Given]
  /// How many students are on a path of their own.
  let onPaths: Int
  let today: String
  let openPaths: () -> Void
  let open: (Given) -> Void

  var body: some View {
    let waiting = work.filter { $0.toCheck > 0 }
    let rest = work.filter { $0.toCheck == 0 }

    if sizeClass == .regular {
      FirstDoors(waiting + rest, id: \.id, most: waiting.count + mostFirstRows) {
        card($0)
      } first: {
        if onPaths > 0 { pathsCard }
      }
    } else {
      VStack(spacing: 0) {
        if onPaths > 0 { pathsRow }
        ForEach(waiting, id: \.id) { row($0) }
        FirstRows(rest, id: \.id) { row($0) }
      }
    }
  }

  // MARK: Everybody's paths, as one

  private var students: Text { Text("\(onPaths) students", tableName: "Teacher") }

  private var pathsRow: some View {
    Button(action: openPaths) {
      HStack(spacing: 12) {
        ArtView(art: .kind(.goal), side: 44)
        VStack(alignment: .leading, spacing: 2) {
          Text(PathsPage.title).typeStyle(.rowTitle)
          students.typeStyle(.meta).foregroundStyle(.mutedForeground)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .padding(.vertical, 8)
      .disclosureChevron()
    }
    .buttonStyle(.press)
    .accessibilityElement(children: .combine)
  }

  private var pathsCard: some View {
    Button(action: openPaths) {
      PictureCard(name: String(localized: PathsPage.title)) { side in
        ArtView(art: .kind(.goal), side: side)
      } corner: {
        EmptyView()
      } foot: {
        students.typeStyle(.meta).foregroundStyle(.mutedForeground)
      }
    }
    .buttonStyle(.press)
    .accessibilityElement(children: .combine)
  }

  // MARK: Everything else

  private func art(_ one: Given) -> Art { .topic(one.picture, kind: one.kind.picture) }

  private func line(_ one: Given) -> Text {
    one.toCheck > 0
      ? Text(
        "\(one.toCheck) to check", tableName: "Today",
        comment: "How much of what students handed in waits for their teacher to read it.")
      : Text(verbatim: one.day(today: today))
  }

  /// How many did it, and a check once it's over.
  @ViewBuilder private func mark(_ one: Given) -> some View {
    if one.isAllIn {
      DoneMark().typeStyle(.rowTitle)
    } else {
      Text(
        "\(one.done) of \(one.of)", tableName: "Today",
        comment: "How many students are at school today, of the whole class."
      )
      .typeStyle(.meta.monospacedDigit())
      .foregroundStyle(.mutedForeground)
      .fixedSize()
      .accessibilityHidden(true)
    }
  }

  private func row(_ one: Given) -> some View {
    Button {
      open(one)
    } label: {
      HStack(spacing: 12) {
        ArtView(art: art(one), side: 44)
        VStack(alignment: .leading, spacing: 2) {
          Text(withSigns: one.title)
            .typeStyle(one.isAllIn ? .body : .rowTitle)
            .foregroundStyle(one.isAllIn ? .mutedForeground : Color(.foreground))
          line(one)
            .typeStyle(one.toCheck > 0 ? .meta.weight(.medium) : .meta)
            .foregroundStyle(one.toCheck > 0 ? Color(.foreground) : .mutedForeground)
          if isStacked { mark(one) }
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
        if !isStacked { mark(one) }
      }
      .padding(.vertical, 8)
      .disclosure(isOnWeb: one.isOnWeb)
    }
    .buttonStyle(.press)
    .accessibilityElement(children: .combine)
    .accessibilityValue(how(one))
  }

  private func card(_ one: Given) -> some View {
    Button {
      open(one)
    } label: {
      PictureCard(name: one.title, isQuiet: one.isAllIn) { side in
        ArtView(art: art(one), side: side)
      } corner: {
        mark(one)
      } foot: {
        line(one)
          .typeStyle(one.toCheck > 0 ? .meta.weight(.medium) : .meta)
          .foregroundStyle(one.toCheck > 0 ? Color(.foreground) : .mutedForeground)
      }
    }
    .buttonStyle(.press)
    .accessibilityElement(children: .combine)
    .accessibilityValue(how(one))
  }

  private func how(_ one: Given) -> Text {
    Text(
      "\(one.done) of \(one.of) did it", tableName: "Teacher",
      comment: "How many students, of how many in the class.")
  }
}
