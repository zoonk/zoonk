import SwiftUI
import ZoonkSchoolsAPI

extension TeacherMeeting {
  var times: ClassTimes {
    ClassTimes(
      start: startsAt, end: endsAt, rollKey: "\(classId) \(roll?.slot ?? -1)",
      isUntaken: roll != nil && roll?.taken == nil)
  }
}

/// A teacher's day in every school they work at: the class on now, the rest, and what waits for them.
struct TeacherDay: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(\.stacksContent) private var isStacked

  let read: TeacherToday
  /// The day is the one this device had.
  let isOffline: Bool

  /// With what this device took since it was read, sent or not.
  private var today: TeacherToday {
    let own = dependencies.teacher.attendance.onDevice.map(\.content)
    var today = dependencies.teacher.keptDay.drawn(read)

    for index in today.meetings.indices {
      let meeting = today.meetings[index]
      let mine = own.first {
        $0.input.classID == meeting.classId && $0.input.day == meeting.day
          && $0.input.slot == meeting.roll?.slot
      }

      if let mine {
        today.meetings[index].roll?.taken = .init(here: mine.here, of: mine.students.count)
      }
    }

    return today
  }

  var body: some View {
    let today = today
    let now = dependencies.clock.now
    let day = DayNow(today.meetings, at: now, times: \.times)
    // A test an office gave them comes first, unless a class is on. Choosing how is the web's own page.
    let roundTests = isOffline ? [] : today.roundTests
    let isOn = day.current.contains { $0.times.hasBegun(at: now) }
    let firstTest = isOn ? nil : roundTests.first
    let waitingTests = Array(roundTests.dropFirst(firstTest == nil ? 0 : 1))
    let toCheck =
      day.untaken.count + today.newcomers.count + today.fixedTests.count + today.toCheck.count
      + waitingTests.count

    if dependencies.teacher.attendance.onDevice.contains(where: \.wasTried) {
      Section { SavedOnDevice().listBlock() }
    } else if isOffline {
      Section { NoInternet().listBlock() }
    }

    if let firstTest {
      RoundTestCard(test: firstTest, school: school(firstTest.schoolId))
    }

    ForEach(day.current.indices, id: \.self) { index in
      let meeting = day.current[index]
      let step = meeting.times.step(
        at: now, isPlanned: meeting.classSubjectId != nil && meeting.state == .planned)
      ClassCard(
        subject: meeting.subjectKey, subjectName: name(of: meeting),
        time: meeting.starts.map(SchoolDay.time), school: school(meeting.schoolId),
        className: meeting.className, plans: meeting.plans.compactMap(\.title),
        taken: meeting.roll?.taken,
        // What was taken goes by itself when there's a signal. The diary doesn't.
        step: isOffline && step == .howItWent ? nil : step,
        takeAttendance: { takeAttendance(meeting) },
        // With no signal, attendance is all there is to open.
        open: isOffline ? nil : { open(meeting) },
        sayHowItWent: {
          router.show(
            sheet: HowItWentPage(
              meeting: meeting,
              takesPhotos: today.schools.contains {
                $0.id == meeting.schoolId && $0.letsStudentsIn
              }))
        })
    }

    if day.current.isEmpty, let next = today.next {
      ClassCard(
        subject: next.subjectKey,
        subjectName: next.subjectName.map {
          SchoolSubject.name($0.additionalProperties, in: next.languages)
        }, time: time(of: next, now: now), school: school(next.schoolId),
        className: next.className, plans: next.plans.compactMap(\.title), taken: nil)
    }

    if day.current.isEmpty, today.next == nil, day.later.isEmpty, toCheck == 0,
      firstTest == nil
    {
      Section {
        Text(
          today.hasClasses
            ? LocalizedStringResource("No classes coming up", table: "Today")
            : LocalizedStringResource("Nothing waiting for you", table: "Today")
        )
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .listBlock()
      }
    }

    if !day.later.isEmpty {
      Section {
        ForEach(day.later.indices, id: \.self) { index in
          let meeting = day.later[index]

          Button {
            if isOffline, meeting.roll != nil { takeAttendance(meeting) } else { open(meeting) }
          } label: {
            row(meeting, now: now).disclosureChevron().paddedAsDividedRow()
          }
          .tint(.primary)
          .padsItselfAsDividedRow()
        }
      } header: {
        SectionTitle(Text("Later today", tableName: "Today"))
      }
    }

    if toCheck > 0 {
      ToCheck(
        today: today, untaken: day.untaken, roundTests: waitingTests,
        takeAttendance: takeAttendance)
    }
  }

  private func takeAttendance(_ meeting: TeacherMeeting) {
    router.open(
      AttendancePage(
        place: RollPlace(classID: meeting.classId, day: meeting.day, slot: meeting.roll?.slot)))
  }

  private func open(_ meeting: TeacherMeeting) {
    router.open(
      ClassPage(
        classID: meeting.classId, name: meeting.className, subjectID: meeting.classSubjectId))
  }

  /// What it's about: the planned topic, or its subject while nothing is planned.
  private func row(_ meeting: TeacherMeeting, now: Date) -> some View {
    let topic = meeting.plans.compactMap(\.title).joined(separator: ", ")
    let about = topic.isEmpty ? name(of: meeting) : topic

    return ListRow(
      about ?? meeting.className, stackedLeadingSpacing: 4, valuePart: .declared
    ) {
      HStack(spacing: 12) {
        DayDetail(words: meeting.starts.map(SchoolDay.time) ?? "")
          .frame(minWidth: 72, alignment: .leading)
        SubjectGlyph(subject: SchoolSubject.color(of: meeting.subjectKey))
      }
    } trailing: {
      AccessibilityStack(alignment: .center, spacing: 8, stackedSpacing: 4) {
        if today.meetings.contains(where: { $0 != meeting && $0.times.overlaps(meeting.times) }) {
          Image(systemName: "exclamationmark.circle")
            .accessibilityLabel(Text("Same time as another class", tableName: "Today"))
        }
        if meeting.roll?.taken != nil {
          Image(systemName: "checkmark").foregroundStyle(Color(.success))
        }
        if let zone = zoneNames(at: now)[meeting.schoolId] { DayDetail(words: zone) }
        if about != nil { DayDetail(words: meeting.className) }
        if let school = school(meeting.schoolId) {
          SchoolCrest(
            name: school.name, color: school.color, url: school.crest, size: 20, isNamed: true)
        }
      }
    }
    .lineLimit(isStacked ? nil : 2)
  }

  private func name(of meeting: TeacherMeeting) -> String? {
    meeting.subjectName.map {
      SchoolSubject.name($0.additionalProperties, in: meeting.languages)
    }
  }

  /// Which school, when there's more than one.
  private func school(_ id: String) -> ClassCard.School? {
    guard today.schools.count > 1, let school = today.schools.first(where: { $0.id == id }) else {
      return nil
    }

    return ClassCard.School(
      name: school.name, color: school.color, crest: school.crestUrl.flatMap(URL.init))
  }

  private func time(of next: TeacherToday.NextPayload, now: Date) -> String {
    let zone = today.schools.first { $0.id == next.schoolId }?.timeZone ?? "UTC"
    let current = PlanDate.today(now, in: TimeZone(identifier: zone) ?? .gmt)
    let day =
      PlanDate.days(from: current, to: next.day) == 1
      ? String(localized: "Tomorrow", table: "Today") : SchoolDay.coming(next.day, today: current)
    return [day, next.starts.map(SchoolDay.time)].compactMap(\.self).joined(separator: " ")
  }

  /// "GMT-4" by school, and only when the day's schools don't keep the same time.
  private func zoneNames(at now: Date) -> [String: String] {
    let names = Dictionary(
      today.schools.compactMap { school in
        PlanDate.zoneOffset(school.timeZone, at: now).map { (school.id, $0) }
      }, uniquingKeysWith: { first, _ in first })
    return Set(names.values).count > 1 ? names : [:]
  }
}

private struct ClassCard: View {
  struct School {
    let name: String
    let color: String?
    let crest: URL?
  }

  let subject: String?
  let subjectName: String?
  let time: String?
  let school: School?
  let className: String
  let plans: [String]
  let taken: TeacherMeeting.RollPayload.TakenPayload?
  var step: DayStep?
  var takeAttendance: () -> Void = {}
  var open: (() -> Void)?
  var sayHowItWent: () -> Void = {}

  var body: some View {
    TopCard {
      if subjectName != nil || time != nil || school != nil {
        facts
      }

      Text(verbatim: className)
        .typeStyle(.heroTitle)

      ForEach(plans, id: \.self) { Text(verbatim: $0).typeStyle(.rowTitle) }

      if let taken {
        let count = String(
          localized: "\(taken.here) of \(taken.of)", table: "Today",
          comment: "How many students are at school today, of the whole class.")

        Button(action: takeAttendance) {
          HStack(spacing: 8) {
            DoneMark()
            Text(verbatim: count).typeStyle(.rowTitle)
          }
          .frame(minHeight: minimumRowHeight)
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(
          Text(verbatim: "\(String(localized: "Attendance", table: "Today")), \(count)"))
      }

      action
        .controlSize(.large)
        .buttonSizing(.flexible)
    }
  }

  @ViewBuilder private var action: some View {
    switch step {
    case .attendance:
      Button(action: takeAttendance) { Text("Take attendance", tableName: "Today") }
        .buttonStyle(.mainAction)
    case .howItWent:
      Button(action: sayHowItWent) { Text("How did it go?", tableName: "Today") }
        .buttonStyle(.mainAction)
    case nil:
      if let open {
        Button(action: open) {
          Text("Open the class", tableName: "Today", comment: "Opens the class's own page.")
        }
        .buttonStyle(.outline)
      }
    }
  }

  private var facts: some View {
    FlowLayout(spacing: 10) {
      if let subjectName {
        SubjectLabel(
          subject: SchoolSubject.color(of: subject), words: Text(verbatim: subjectName))
      }
      if let time { DayDetail(words: time) }
      if let school {
        SchoolCrest(
          name: school.name, color: school.color, url: school.crest, size: 20, isNamed: true)
      }
    }
  }
}

extension RoundTest {
  /// The days a class can still take it on.
  fileprivate var days: String {
    let last = SchoolDay.coming(lastDay, today: today)
    guard firstDay > today else {
      return String(
        localized: "Until \(last)", table: "Today",
        comment: "How long a test stays open. The value is a weekday or a date.")
    }
    return "\(SchoolDay.coming(firstDay, today: today)) – \(last)"
  }
}

/// A test many classes take: its days, its class, and the page where its teacher says how.
private struct RoundTestCard: View {
  let test: RoundTest
  let school: ClassCard.School?

  private var about: String {
    let subject = test.subjectName.map {
      SchoolSubject.name($0.additionalProperties, in: test.languages)
    }
    return [test.className, subject].compactMap(\.self).joinedFacts()
  }

  var body: some View {
    TopCard {
      FlowLayout(spacing: 10) {
        Label {
          Text(verbatim: test.days).foregroundStyle(.mutedForeground)
        } icon: {
          Image(systemName: "list.clipboard")
        }
        .typeStyle(.body)
        if let school {
          SchoolCrest(
            name: school.name, color: school.color, url: school.crest, size: 20, isNamed: true)
        }
      }
      Text(verbatim: test.title).typeStyle(.heroTitle)
      Text(verbatim: about).typeStyle(.body).foregroundStyle(.mutedForeground)
      WebPageButton(
        words: Text(
          "Choose how", tableName: "Today",
          comment:
            "[button] Opens a test somebody else made, for a teacher to pick paper or screens and a day."
        ), page: WebAddress.school("tests/\(test.assignmentId)")
      )
      .buttonStyle(.mainAction)
      .controlSize(.large)
      .buttonSizing(.flexible)
    }
  }
}

private struct NoInternet: View {
  var body: some View {
    HStack(spacing: 8) {
      Image(systemName: "icloud.slash").accessibilityHidden(true)
      Text("No internet", tableName: "Today")
    }
    .typeStyle(.body)
    .foregroundStyle(.mutedForeground)
  }
}

/// Attendance is taken here. The rest is read on the web's own pages.
private struct ToCheck: View {
  let today: TeacherToday
  let untaken: [TeacherMeeting]
  let roundTests: [RoundTest]
  let takeAttendance: (TeacherMeeting) -> Void

  var body: some View {
    Section {
      ForEach(roundTests, id: \.assignmentId) { test in
        WebPageRow(
          words: Text(verbatim: test.title), symbol: "list.clipboard",
          detail: [test.className, test.days].joinedFacts(),
          page: WebAddress.school("tests/\(test.assignmentId)"))
      }
      ForEach(untaken.indices, id: \.self) { index in
        SheetRow(
          title: Text("Attendance not taken, \(untaken[index].className)", tableName: "Today")
        ) {
          takeAttendance(untaken[index])
        } leading: {
          RowSymbol("person.crop.circle.badge.questionmark")
        } trailing: {
          EmptyView()
        }
      }
      ForEach(today.toCheck.indices, id: \.self) { index in
        let work = today.toCheck[index]
        WebPageRow(
          words: Text("Students’ work to read", tableName: "Today"), symbol: "tray",
          detail: [work.className, work.count.formatted()].joinedFacts(),
          page: WebAddress.school(
            work.assignmentId.map { "given/\($0)" } ?? "classes/\(work.classId)/work"))
      }
      ForEach(today.fixedTests, id: \.assignmentId) { test in
        WebPageRow(
          words: test.isWaiting
            ? Text(
              "A question in “\(test.title)” has a wrong answer key, \(test.className)",
              tableName: "Today")
            : Text(
              "We corrected a question in “\(test.title)”, \(test.className)", tableName: "Today"),
          symbol: "key", page: WebAddress.school("tests/\(test.assignmentId)"))
      }
      ForEach(today.newcomers, id: \.enrollmentId) { child in
        WebPageRow(
          words: Text("\(child.name) joins \(child.className)", tableName: "Today"),
          symbol: "person.badge.plus",
          detail: PlanDate.text(child.startsOn, today: child.startsOn),
          page: WebAddress.school("joining/\(child.enrollmentId)"))
      }
    } header: {
      SectionTitle(Text("Waiting for you", tableName: "Today"))
    }
  }
}
