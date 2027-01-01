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

  private func cover(_ report: LanguageWeeks, _ week: Week) -> some View {
    SchoolShelf {
      SchoolCover(
        .faces(
          week.students.prefix(3).map { FacePerson(id: $0.personId, initials: $0.name.initials) }),
        title: week.didIt
          ?? String(localized: "How many minutes a week?", table: "Teacher"),
        ground: .language, failure: change.problem.map { _ in LanguageAmount.notSaved }
      ) {
        if report.rule != nil || week.didIt != nil || !report.canTeach {
          Button {
            router.open(LanguageWeekPage(subjectID: subjectID))
          } label: {
            Text(
              "See who", tableName: "Teacher",
              comment: "[button] Opens how many minutes each student did.")
          }
          .buttonStyle(.mainAction)
        }
      } fields: {
        LanguageAmount(subjectID: subjectID, report: report, week: week, change: change)
      }
    }
  }
}

/// How many minutes a week, already filled in. Before the first time the amounts are the answers
/// themselves.
private struct LanguageAmount: View {
  private static let amounts = [10, 20, 30]
  static let notSaved = LocalizedStringResource("That didn’t save. Try again.", table: "Today")

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let subjectID: String
  let report: LanguageWeeks
  let week: Week
  let change: OneChange

  private var minutes: Int { report.rule?.minutes ?? 0 }
  private var isScheduled: Bool { (report.rule?.from ?? week.from) > week.from }

  var body: some View {
    let isBusy = change.running != nil

    if !report.canTeach {
      label.typeStyle(.body).foregroundStyle(.mutedForeground)
    } else if minutes == 0, !isScheduled {
      ForEach(Self.amounts, id: \.self) { amount in
        BusyButton(isBusy: change.running == "\(amount)") {
          save(amount)
        } label: {
          Text(verbatim: LanguageWords.minutes(amount))
        }
        .buttonStyle(.outline)
        .onCover()
      }
      Button(action: openOther) { Self.other }.buttonStyle(.ghost)
      next
    } else {
      Menu {
        ForEach(Self.amounts, id: \.self) { amount in
          Toggle(isOn: isAsked(amount)) { Text(verbatim: LanguageWords.minutes(amount)) }
        }
        Button(action: openOther) { Self.other }
        Divider()
        Button(role: .destructive) {
          save(0)
        } label: {
          Text("Stop", tableName: "Teacher", comment: "[button] Asks for no minutes a week.")
        }
      } label: {
        HStack(spacing: 6) {
          label
          Image(systemName: "chevron.up.chevron.down").typeStyle(.meta)
        }
        .coveredBySpinner(isBusy)
      }
      .menuSwitches()
      .menuStyle(.button)
      .buttonStyle(.outline)
      .onCover()
      if isScheduled { next }
    }
  }

  private static let other = Text(
    "Other", tableName: "Teacher", comment: "[button] Another number of minutes a week.")

  private var label: Text {
    minutes > 0
      ? Text(
        "\(minutes) minutes a week", tableName: "Teacher",
        comment: "How long each student practices a language each week.")
      : Text("No weekly goal", tableName: "Teacher")
  }

  /// A change given late in a week starts with the next one, and the page says so.
  @ViewBuilder private var next: some View {
    if report.starts > week.from {
      Text(
        "From \(PlanDate.text(report.starts, today: week.from))", tableName: "Teacher",
        comment: "The day a new number of minutes a week starts."
      )
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
      .frame(minHeight: 36)
    }
  }

  private func isAsked(_ amount: Int) -> Binding<Bool> {
    Binding {
      minutes == amount
    } set: { _ in
      save(amount)
    }
  }

  private func openOther() {
    router.show(sheet: OtherMinutesPage(subjectID: subjectID))
  }

  private func save(_ amount: Int) {
    let store = dependencies.teacher.languages
    let students = amount == 0 ? [] : report.rule?.enrollmentIds ?? []
    change.run("\(amount)", [AnyHashable(amount), students]) { key in
      await store.ask(amount, of: students, in: subjectID, key: key)
    }
  }
}

/// Any other number of minutes, for everybody or for some.
private struct OtherMinutesPage: SchoolPage {
  let subjectID: String

  var failureScreen: FailureScreen { .classes }
  var screen: some View { OtherMinutesSheet(subjectID: subjectID) }
}

private struct OtherMinutesSheet: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @State private var typed: String?
  @State private var picked: Set<String>?
  private let faceWidth = FaceWidth()
  @State private var change = OneChange()

  let subjectID: String

  private var report: LanguageWeeks? { dependencies.teacher.languages.weeks[subjectID].value }
  private var text: String {
    typed ?? (report?.rule?.minutes ?? report?.suggest).flatMap { $0 > 0 ? "\($0)" : nil } ?? ""
  }
  private var amount: Int? { Int(text).flatMap { (1...300).contains($0) ? $0 : nil } }
  private var asked: Set<String> { picked ?? Set(report?.rule?.enrollmentIds ?? []) }

  var body: some View {
    FormSheet(
      title: Text("Minutes a week", tableName: "Teacher"),
      action: Text("Save", tableName: "Teacher"),
      isBusy: change.running != nil, canSend: amount != nil,
      problem: change.problem.map { _ in LanguageAmount.notSaved }, send: save
    ) {
      LineField(
        text: Binding(get: { text }, set: { typed = $0 }),
        title: Text("Minutes a week", tableName: "Teacher"), limit: 3, startsHere: true,
        keyboard: .numberPad)

      VStack(alignment: .leading, spacing: 12) {
        SectionTitle(
          asked.isEmpty
            ? Text("Everyone", tableName: "Teacher")
            : Text("\(asked.count) students", tableName: "Teacher"))
        FaceGrid(faceWidth: faceWidth.value) {
          ForEach(report?.weeks.first?.students ?? [], id: \.enrollmentId) { student in
            let isOn = asked.contains(student.enrollmentId)
            FaceTile(
              id: student.personId, name: ShownName(student.name), tone: isOn ? .solid : .plain,
              isOn: isOn
            ) { picked = asked.symmetricDifference([student.enrollmentId]) }
          }
        }
      }
    }
  }

  private func save() {
    guard let amount else { return }
    let store = dependencies.teacher.languages
    let students = asked.sorted()
    change.run("save", [AnyHashable(amount), students]) { key in
      await store.ask(amount, of: students, in: subjectID, key: key)
    } then: { _ in
      dismiss()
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
        ThingHead(
          current == 0
            ? String(localized: "Minutes this week", table: "Teacher")
            : LanguageWords.weekOf(week, today: report.starts),
          line: week.didIt ?? String(localized: "No weekly goal", table: "Teacher")
        ) {
          Pager(current: current + 1, of: report.weeks.count) {
            index = (current + 1) % report.weeks.count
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
                comment: "[button] Moves a student to another part of a language course.")
            } icon: {
              Image(systemName: "mappin.and.ellipse")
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
    .loads([weeks] + (place.map { [$0] } ?? []))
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
        title: chapter?.title
          ?? String(
            localized: "Practice", table: "Teacher",
            comment: "[noun] A language, while no part of its course was begun."),
        line: line(student, of: week), ground: .language,
        failure: change.problem.map { _ in LanguageAmount.notSaved }
      ) {
        if let before {
          BusyButton(isBusy: change.running != nil) {
            undo(to: before, courseID: courseID)
          } label: {
            Text("Undo", tableName: "Teacher")
          }
          .buttonStyle(.mainAction)
        }
      }
    }
  }

  private func line(_ student: WeekStudent, of week: Week) -> String {
    let minutes =
      student.target > 0
      ? String(
        localized: "\(student.minutes) of \(student.target) minutes", table: "Teacher",
        comment: "How many minutes a student practiced in a week, of how many were asked.")
      : String(
        localized: "\(student.minutes) minutes", table: "Teacher",
        comment: "How many minutes a student practiced in a week.")
    let when =
      page.week == nil
      ? String(localized: "this week", table: "Teacher")
      : LanguageWords.weekOf(week, today: week.from)
    return page.week == nil ? "\(minutes) \(when)" : [minutes, when].joinedFacts()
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
        .accessibilityValue(Text(verbatim: LanguageWords.minutes(day.seconds / 60)))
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
      title: Text("Start \(name) somewhere else", tableName: "Teacher"),
      note: change.problem.map { _ in BarNote(LanguageAmount.notSaved) }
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
