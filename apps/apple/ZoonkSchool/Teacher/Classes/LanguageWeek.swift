import SwiftUI
import ZoonkSchoolsAPI

typealias LanguageWeeks = ZoonkSchoolsAPI.Components.Schemas.SeeLanguageWeeksOutput
private typealias Week = LanguageWeeks.WeeksPayloadPayload
private typealias WeekStudent = Week.StudentsPayloadPayload

extension Week {
  /// How many were asked for minutes, and how many of them did them.
  fileprivate var progress: (done: Int, of: Int) {
    let asked = students.filter { $0.target > 0 }
    return (asked.filter { $0.minutes >= $0.target }.count, asked.count)
  }

  fileprivate var didIt: String? {
    let progress = progress
    return progress.of == 0
      ? nil
      : String(
        localized: "\(progress.done) of \(progress.of) did it", table: "Teacher",
        comment: "How many students, of how many in the class.")
  }
}

extension WeekStudent {
  /// From 0 to 1, and nothing for whoever was asked for no minutes.
  fileprivate var share: Double? {
    target > 0 ? min(1, Double(minutes) / Double(target)) : nil
  }

  fileprivate var said: String { LanguageWords.minutes(minutes) }
}

private enum LanguageWords {
  static func minutes(_ count: Int) -> String {
    String(localized: "\(count) min", table: "Teacher", comment: "So many minutes, short.")
  }

  static func weekOf(_ week: Week, today: String) -> String {
    String(
      localized: "Week of \(PlanDate.text(week.from, today: today))", table: "Teacher",
      comment: "Over the minutes of an earlier week. The variable is its first day.")
  }
}

/// A language class's cover: its week, how much is asked and who did it.
struct LanguageWeekSection: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var change = OneChange()
  /// This week keeps what it had, so the page alone wouldn't say that the next one's was saved.
  @State private var wasSaved = false

  let subjectID: String
  let name: String

  var body: some View {
    let read = dependencies.teacher.languages.weeks[subjectID]

    Section {
      switch read.state {
      case .loaded(let report):
        if let week = report.weeks.first { cover(report, week).listBlock() }
      case .failed: PartNotRead(read: read).listBlock()
      case .empty: EmptyView()
      case .idle, .loading:
        ProgressView().frame(maxWidth: .infinity, minHeight: 200).listBlock()
      }
    }
    .loads(read, refreshable: false)
    .onVisitEnd { change.leave() }
  }

  @ViewBuilder private func cover(_ report: LanguageWeeks, _ week: Week) -> some View {
    let asked = report.rule?.minutes ?? 0
    let failure = change.problem.map { _ in AmountTiles.notSaved }

    SchoolShelf {
      // Some can have minutes of their own where the class has none, and who did them stays in reach.
      if asked == 0, week.progress.of == 0, report.own.isEmpty, report.canTeach {
        SchoolCover(
          .kind(.minutes), title: String(localized: "How much practice a week?", table: "Teacher"),
          ground: .language, failure: failure
        ) {
          AmountTiles(saving: change.running.flatMap { Int($0) }, pick: save)
        } note: {
          Button(action: openMinutes) {
            Text("Another amount", tableName: "Teacher")
          }
          .buttonStyle(.ghost)
        }
      } else {
        asking(asked, report, week)
      }
    }
  }

  private func asking(_ asked: Int, _ report: LanguageWeeks, _ week: Week) -> some View {
    let weekly =
      asked > 0
      ? String(
        localized: "\(asked) minutes a week", table: "Teacher",
        comment: "How long each student practices a language each week.")
      : String(localized: "No weekly goal", table: "Teacher")
    let isAhead = asked > 0 && report.starts > week.from && week.progress.of == 0

    let progress = week.progress

    return SchoolCover(
      .drawing { side in
        AnyView(
          ZStack {
            ShareRing(
              share: progress.of > 0 ? Double(progress.done) / Double(progress.of) : 0, size: side,
              weight: 0.07)
            ArtView(art: .kind(.minutes), side: side * 0.6)
          })
      },
      title: progress.of > 0
        ? String(
          localized: "\(progress.done) of \(progress.of) did their minutes", table: "Teacher",
          comment:
            "How many students, of how many in the class, did what they were asked this week.")
        : weekly,
      line: isAhead
        ? LanguageStarts.words(report, week) : String(localized: "This week", table: "Teacher"),
      ground: .language
    ) {
      Button {
        router.open(LanguageWeekPage(subjectID: subjectID))
      } label: {
        Text(
          "See who", tableName: "Teacher",
          comment: "[button] Opens how many minutes each student did.")
      }
      .buttonStyle(.mainAction)
    } chip: {
      if report.canTeach {
        Button(action: openMinutes) {
          HStack(spacing: 6) {
            Text(verbatim: weekly)
            Image(systemName: "chevron.down").typeStyle(.meta)
          }
        }
        .buttonStyle(.outline)
        .onCover()
      }
    } note: {
      if wasSaved, report.starts > week.from {
        LanguageStarts(report: report, week: week)
          .announcesStatus(LanguageStarts.words(report, week))
      }
    }
  }

  private func openMinutes() {
    router.show(sheet: LanguageMinutesPage(subjectID: subjectID) { asked in wasSaved = asked > 0 })
  }

  private func save(_ amount: Int) {
    let store = dependencies.teacher.languages
    change.run("\(amount)", [AnyHashable(amount)]) { key in
      await store.ask(amount, of: [], in: subjectID, key: key)
    } then: { _ in
      wasSaved = true
    }
  }
}

/// Everybody's minutes of one week, this one first.
struct LanguageWeekPage: SchoolPage {
  let subjectID: String

  var failureScreen: FailureScreen { .classes }
  var screen: some View { LanguageWeekScreen(page: self) }
}

private struct LanguageWeekScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var index = 0

  let page: LanguageWeekPage

  var body: some View {
    let read = dependencies.teacher.languages.weeks[page.subjectID]

    Group {
      switch read.state {
      case .loaded(let report): week(of: report)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(
      String(localized: "Minutes this week", table: "Teacher")
    )
    .loads(read)
  }

  private func week(of report: LanguageWeeks) -> some View {
    let current = index < report.weeks.count ? index : 0
    let week = report.weeks[current]

    return ZoonkList {
      Section {
        PageHeader(
          current == 0
            ? String(localized: "Minutes this week", table: "Teacher")
            : LanguageWords.weekOf(week, today: report.starts),
          supporting: Text(
            verbatim: week.didIt ?? String(localized: "No weekly goal", table: "Teacher"))
        ) {
          if report.weeks.count > 1 {
            WeekSteps(
              before: current + 1 < report.weeks.count ? { index = current + 1 } : nil,
              after: current > 0 ? { index = current - 1 } : nil)
          }
        }
      }

      Section {
        FaceWall(
          // Whoever isn't there yet first, and whoever was asked for nothing last.
          people: [false, true].flatMap { isDone in
            week.students.filter { $0.target > 0 && ($0.minutes >= $0.target) == isDone }
          }.map { person($0, in: week, isNow: current == 0) }
            + week.students.filter { $0.target == 0 }.map {
              person($0, in: week, isNow: current == 0)
            }
        )
        .listBlock()
      }
    }
  }

  private func person(_ student: WeekStudent, in week: Week, isNow: Bool) -> FaceWall.Person {
    FaceWall.Person(
      id: student.personId, name: ShownName(student.name), share: student.share,
      detail: student.said
    ) {
      router.open(
        LanguageStudentPage(
          subjectID: page.subjectID, personID: student.personId, name: student.name.full,
          week: isNow ? nil : week.from))
    }
  }
}

/// One student's week in a language, what they're learning now and where else they could start.
struct LanguageStudentPage: SchoolPage {
  let subjectID: String
  let personID: String
  let name: String
  /// An earlier week, by its first day.
  let week: String?

  var failureScreen: FailureScreen { .classes }
  var screen: some View { LanguageStudentScreen(page: self) }
}

private struct LanguageStudentScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var change = OneChange()
  /// Where they were before this visit moved them. An empty one is the start of the course.
  @State private var before: String??

  let page: LanguageStudentPage

  var body: some View {
    let weeks = dependencies.teacher.languages.weeks[page.subjectID]
    let place = weeks.value.map {
      dependencies.teacher.languages.places[
        .init(subjectID: page.subjectID, courseID: $0.courseId, personID: page.personID)]
    }

    Group {
      if let report = weeks.value,
        let week = report.weeks.first(where: { page.week == nil || $0.from == page.week }),
        let student = week.students.first(where: { $0.personId == page.personID })
      {
        ZoonkList {
          Section { PageHeader(page.name) }
          Section {
            cover(student, of: week, place: place?.value, courseID: report.courseId).listBlock()
          }
          Section { PracticeDays(days: student.days).listBlock() }
        }
        .taskOptions(
          isShown: report.canTeach && place?.value != nil,
          label: Text("Screen options", tableName: "Player")
        ) {
          Button {
            router.show(
              sheet: LanguageStartPage(
                subjectID: page.subjectID, courseID: report.courseId, personID: page.personID,
                name: student.name.short, moved: { before = .some($0) }))
          } label: {
            Label {
              Text(
                "Start \(student.name.short) somewhere else", tableName: "Teacher",
                comment: "Moves a student to another part of a language course.")
            } icon: {
              Image(systemName: "mappin")
            }
          }
        }
      } else if weeks.value != nil {
        PageNotFound()
      } else if weeks.lastReadFailed {
        PageNotRead(weeks)
      } else {
        PageLoading()
      }
    }
    .barTitleAfterHero(page.name)
    .loads(
      [weeks, dependencies.teacher.classes.people[page.personID]] + (place.map { [$0] } ?? [])
    )
    .onVisitEnd { change.leave() }
  }

  private func cover(
    _ student: WeekStudent, of week: Week, place: LanguagePlace?, courseID: String
  ) -> some View {
    let chapter = place?.chapters.first { $0.id == place?.chapterId }
    let face = FacePerson(id: student.personId, initials: student.name.initials)

    return SchoolShelf {
      SchoolCover(
        .drawing { side in
          AnyView(PersonFace(person: face, size: side * 0.82, share: student.share))
        },
        title: title(student, of: week),
        line: chapter.map {
          String(
            localized: "Working on: \($0.title)", table: "Teacher",
            comment:
              "Under how many minutes a student practiced. The variable is the part of their language course they're at."
          )
        }, ground: .language,
        failure: change.problem.map { _ in AmountTiles.notSaved }
      ) {
        if let before {
          BusyButton(isBusy: change.running != nil) {
            undo(to: before, courseID: courseID)
          } label: {
            Text("Undo", tableName: "Teacher")
          }
          .buttonStyle(.mainAction)
        } else if let classID = writesHome(student) {
          Button {
            router.open(NewMessagePage(to: .schoolClass(classID), personID: page.personID))
          } label: {
            Text(
              "Write to their family", tableName: "Teacher",
              comment: "[button] Writes a message to one student's family.")
          }
          .buttonStyle(.mainAction)
        }
      }
    }
  }

  /// This class, for somebody who did less than they were asked and whose family hears.
  private func writesHome(_ student: WeekStudent) -> String? {
    let person = dependencies.teacher.classes.people[page.personID].value?.student
    return student.minutes < student.target && person?.hears?.isEmpty == false
      ? dependencies.teacher.languages.weeks[page.subjectID].value?.classId : nil
  }

  /// How much of what they were asked for, which is what the page is about.
  private func title(_ student: WeekStudent, of week: Week) -> String {
    // As words, so the web's sentences are these.
    let (minutes, target) = (student.minutes.formatted(), student.target.formatted())
    guard page.week != nil else {
      return student.target > 0
        ? String(
          localized: "\(minutes) of \(target) minutes this week", table: "Teacher",
          comment: "How many minutes a student practiced this week, of how many were asked.")
        : String(
          localized: "\(minutes) minutes this week", table: "Teacher",
          comment: "How many minutes a student practiced this week.")
    }

    let date = PlanDate.text(week.from, today: week.from)
    return student.target > 0
      ? String(
        localized: "\(minutes) of \(target) minutes the week of \(date)", table: "Teacher",
        comment: "How many minutes a student practiced in an earlier week, of how many were asked.")
      : String(
        localized: "\(minutes) minutes the week of \(date)", table: "Teacher",
        comment: "How many minutes a student practiced in an earlier week.")
  }

  private func undo(to chapter: String?, courseID: String) {
    let store = dependencies.teacher.languages
    let key = LanguagePlaceKey(
      subjectID: page.subjectID, courseID: courseID, personID: page.personID)
    change.run("undo", chapter) {
      await store.move(key, to: chapter, key: $0)
    } then: { _ in
      before = nil
    }
  }
}

/// A week's days as bars, each with its minutes.
private struct PracticeDays: View {
  let days: [WeekStudent.DaysPayloadPayload]

  var body: some View {
    let most = max(60, days.map(\.seconds).max() ?? 0)

    HStack(alignment: .bottom, spacing: 8) {
      ForEach(days, id: \.date) { day in
        VStack(spacing: 8) {
          if day.seconds > 0 {
            Text(verbatim: day.seconds < 60 ? "<1" : "\(day.seconds / 60)").typeStyle(.data)
          }
          RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
            .fill(day.seconds > 0 ? Color(.foreground) : .muted)
            .frame(height: day.seconds > 0 ? max(4, 72 * Double(day.seconds) / Double(most)) : 4)
            .padding(.horizontal, 6)
          Text(verbatim: PlanDate.weekdayLetter(day.date))
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: PlanDate.weekdayName(day.date)))
        .accessibilityValue(
          day.seconds > 0 && day.seconds < 60
            ? Text(
              "less than one minute", tableName: "Teacher",
              comment: "VoiceOver: how long a student practiced on one day.")
            : Text(verbatim: LanguageWords.minutes(day.seconds / 60)))
      }
    }
    .frame(maxWidth: 384)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// The course's parts as pictures, to start somebody at another.
private struct LanguageStartPage: SchoolPage {
  let subjectID: String
  let courseID: String
  let personID: String
  let name: String
  let moved: (String?) -> Void

  private var key: LanguagePlaceKey {
    .init(subjectID: subjectID, courseID: courseID, personID: personID)
  }

  static func == (one: Self, other: Self) -> Bool { one.key == other.key }
  func hash(into hasher: inout Hasher) { hasher.combine(key) }

  var failureScreen: FailureScreen { .classes }
  var screen: some View { LanguageStartSheet(place: key, name: name, moved: moved) }
}

private struct LanguageStartSheet: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @State private var change = OneChange()

  let place: LanguagePlaceKey
  let name: String
  let moved: (String?) -> Void

  var body: some View {
    let store = dependencies.teacher.languages
    let read = store.places[place]

    DetailsSheet(
      title: Text(
        "Start \(name) somewhere else", tableName: "Teacher",
        comment: "Moves a student to another part of a language course."),
      note: change.problem.map { _ in BarNote(AmountTiles.notSaved) }
    ) {
      Section {
        Doors {
          ForEach(read.value?.chapters ?? [], id: \.id) { chapter in
            Door(
              chapter.title, art: .topic(chapter.picture, kind: .talk),
              isPicked: chapter.id == read.value?.chapterId,
              isBusy: change.running == chapter.id
            ) {
              change.run(chapter.id, chapter.id) {
                await store.move(place, to: chapter.id, key: $0)
              } then: { before in
                moved(before)
                dismiss()
              }
            }
          }
        }
        .listBlock()
      }
    } footer: {
      EmptyView()
    }
    .loads(read, refreshable: false)
  }
}
