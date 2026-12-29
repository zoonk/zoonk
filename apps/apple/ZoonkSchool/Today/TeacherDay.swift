import SwiftUI
import ZoonkSchoolsAPI

extension UntakenRoll {
  fileprivate init(_ meeting: TeacherMeeting) {
    self.init(
      classId: meeting.classId, className: meeting.className, day: meeting.day,
      schoolId: meeting.schoolId, slot: meeting.roll?.slot ?? 0)
  }
}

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
  /// Something else on the page is to do, so an empty day says nothing.
  var hasMore = false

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

    today.untaken.removeAll { roll in
      own.contains {
        $0.input.classID == roll.classId && $0.input.day == roll.day && $0.input.slot == roll.slot
      }
    }

    return today
  }

  var body: some View {
    let today = today
    let now = dependencies.clock.now
    let day = DayNow(today.meetings, at: now, times: \.times)
    // One that's over and still owes its attendance is what's next, once nothing else is.
    let current = day.current.isEmpty ? Array(day.untaken.prefix(1)) : day.current
    let untaken =
      day.untaken.dropFirst(day.current.isEmpty ? 1 : 0)
      .map { UntakenRoll($0) } + (isOffline ? [] : today.untaken)
    // A test an office gave them comes first, unless a class is on. Choosing how is the web's own page.
    let roundTests = isOffline ? [] : today.roundTests
    let isOn = current.contains { $0.times.hasBegun(at: now) }
    let firstTest = isOn ? nil : roundTests.first
    let waitingTests = Array(roundTests.dropFirst(firstTest == nil ? 0 : 1))
    let toCheck =
      untaken.count + today.newcomers.count + today.fixedTests.count + today.toCheck.count
      + waitingTests.count

    if dependencies.teacher.attendance.onDevice.contains(where: \.wasTried) {
      Section { SavedOnDevice().listBlock() }
    } else if isOffline {
      Section { NoInternet().listBlock() }
    }

    if let firstTest {
      RoundTestCard(test: firstTest, school: school(firstTest.schoolId))
    }

    ForEach(current.indices, id: \.self) { index in
      let meeting = current[index]
      let step = meeting.times.step(
        at: now, isPlanned: meeting.classSubjectId != nil && meeting.state == .planned)
      ClassCard(
        subject: meeting.subjectKey, subjectName: name(of: meeting),
        time: time(of: meeting, isOver: meeting.endsAt.map { $0 <= now } ?? false),
        school: school(meeting.schoolId), className: meeting.className,
        topics: meeting.plans.compactMap(\.title), note: meeting.note, taken: meeting.roll?.taken,
        // The plan is the web's own page, where a school has ours.
        plan: isOffline || !hasLessons(meeting) ? nil : meeting.plans.first?.id,
        isPlanned: meeting.state == .planned,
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

    if current.isEmpty, let next = today.next {
      ClassCard(
        subject: next.subjectKey,
        subjectName: next.subjectName.map {
          SchoolSubject.name($0.additionalProperties, in: next.languages)
        }, time: time(of: next, now: now), school: school(next.schoolId),
        className: next.className, topics: next.plans.compactMap(\.title),
        plan: isOffline ? nil : next.plans.first?.id, open: isOffline ? nil : { open(next) })
    }

    if current.isEmpty, today.next == nil, day.later.isEmpty, toCheck == 0,
      firstTest == nil, !hasMore
    {
      Section {
        if today.hasClasses || isOffline {
          Text("No classes coming up", tableName: "Today")
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .listBlock()
        } else {
          // With no class of theirs and no day to draw, what waits for them is on the web's Today.
          WebPageRow(
            words: Text("The whole school", tableName: "Today"), symbol: "building.columns",
            page: WebAddress.school("today"))
        }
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
        today: today, untaken: untaken, roundTests: waitingTests, isAlone: firstTest == nil,
        now: now)
    }
  }

  private func takeAttendance(_ meeting: TeacherMeeting) {
    router.open(
      AttendancePage(
        place: RollPlace(classID: meeting.classId, day: meeting.day, slot: meeting.roll?.slot)))
  }

  private func open(_ meeting: TeacherMeeting) {
    router.open(ClassPage(classID: meeting.classId, name: meeting.className))
  }

  private func open(_ next: TeacherToday.NextPayload) {
    router.open(ClassPage(classID: next.classId, name: next.className))
  }

  private func hasLessons(_ meeting: TeacherMeeting) -> Bool {
    today.schools.contains { $0.id == meeting.schoolId && $0.hasLessons }
  }

  /// What tells one of the day's classes from another: its class where there are several, and its
  /// subject where there are several. As the web's `nameLessons`.
  private func title(of meeting: TeacherMeeting) -> String {
    let isOneClass = Set(today.meetings.map(\.classId)).count < 2
    let isOneSubject = Set(today.meetings.compactMap(\.subjectKey)).count < 2
    let subject = isOneSubject ? nil : name(of: meeting)
    return [isOneClass && subject != nil ? nil : meeting.className, subject].compactMap(\.self)
      .joinedFacts()
  }

  /// Which class it is, and what it's about under it.
  private func row(_ meeting: TeacherMeeting, now: Date) -> some View {
    let topic = meeting.plans.compactMap(\.title).joined(separator: ", ")

    return ListRow(
      title(of: meeting), description: topic.isEmpty ? nil : Text(withSigns: topic),
      descriptionLineLimit: 2, stackedLeadingSpacing: 4, valuePart: .declared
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

  private func day(at school: String, now: Date) -> String {
    let zone = today.schools.first { $0.id == school }?.timeZone ?? "UTC"
    return PlanDate.today(now, in: TimeZone(identifier: zone) ?? .gmt)
  }

  private func time(of next: TeacherToday.NextPayload, now: Date) -> String {
    let day = SchoolDay.inLine(next.day, today: day(at: next.schoolId, now: now))
    return when(day, next.starts, next.ends) ?? day
  }

  /// One that's over, whose attendance still waits, says which day it was.
  private func time(of meeting: TeacherMeeting, isOver: Bool) -> String? {
    when(
      isOver ? SchoolDay.inLine(meeting.day, today: meeting.day) : nil, meeting.starts, meeting.ends
    )
  }

  /// "Tomorrow, 19:00 – 20:20".
  private func when(_ day: String?, _ starts: String?, _ ends: String?) -> String? {
    let hours = [starts, ends].compactMap { $0.map(SchoolDay.time) }.joined(separator: " – ")
    let words = [day, hours.isEmpty ? nil : hours].compactMap(\.self).joined(separator: ", ")
    return words.isEmpty ? nil : words.labelCased(.appLanguage)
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
  let topics: [String]
  /// What a teacher wrote at the end of the last class, for whoever gives this one.
  var note: String?
  var taken: TeacherMeeting.RollPayload.TakenPayload?
  var plan: String?
  /// Its plan is still to be given.
  var isPlanned = false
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

      ForEach(topics, id: \.self) { Text(withSigns: $0).typeStyle(.rowTitle) }

      if let note, !note.isEmpty {
        let last = Text(
          "From last class:", tableName: "Today",
          comment:
            "Before what a teacher wrote at the end of the last class, for whoever gives this one."
        )
        .foregroundStyle(.mutedForeground)
        Text("\(last) \(Text(verbatim: note))").typeStyle(.body)
      }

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
      VStack(spacing: 8) {
        Button(action: takeAttendance) { Text("Take attendance", tableName: "Today") }
          .buttonStyle(.mainAction)
        if let plan { openPlan(plan).buttonStyle(.outline) }
      }
    case .howItWent:
      Button(action: sayHowItWent) { Text("How did it go?", tableName: "Today") }
        .buttonStyle(.mainAction)
    case nil:
      if let plan, isPlanned {
        WebPageButton(
          words: Text(
            "Start the class", tableName: "Today",
            comment: "[button] A teacher starts giving a class."),
          page: WebAddress.school("plans/\(plan)/teach")
        )
        .buttonStyle(.mainAction)
      } else if let plan {
        openPlan(plan).buttonStyle(.mainAction)
      } else if let open {
        Button(action: open) {
          Text("Open the class", tableName: "Today", comment: "Opens the class's own page.")
        }
        .buttonStyle(.outline)
      }
    }
  }

  private func openPlan(_ id: String) -> some View {
    WebPageButton(
      words: Text(
        "Open the plan", tableName: "Today", comment: "[button] Opens the plan of a class."),
      page: WebAddress.school("plans/\(id)"))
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
    SchoolDay.test(
      SchoolDay.near(lastDay, today: today), on: lastDay, opensOn: firstDay, today: today)
  }
}

/// A test many classes take, waiting for this teacher to say how.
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
    TestCard(
      days: test.days, title: test.title, about: Text(verbatim: about),
      action: Text(
        "Choose how", tableName: "Today",
        comment:
          "[button] Opens a test somebody else made, for a teacher to pick paper or screens and a day."
      ), page: WebAddress.school("tests/\(test.assignmentId)")
    ) {
      if let school {
        SchoolCrest(
          name: school.name, color: school.color, url: school.crest, size: 20, isNamed: true)
      }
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
  @Environment(SchoolRouter.self) private var router

  let today: TeacherToday
  let untaken: [UntakenRoll]
  let roundTests: [RoundTest]
  /// Nothing more urgent is above it.
  let isAlone: Bool
  let now: Date

  var body: some View {
    Section {
      ForEach(roundTests, id: \.assignmentId) { test in
        WebPageRow(
          words: Text(withSigns: test.title), symbol: "list.clipboard",
          detail: [test.className, test.days].joinedFacts(),
          page: WebAddress.school("tests/\(test.assignmentId)"))
      }
      ForEach(untaken, id: \.self) { roll in
        SheetRow(
          title: Text(
            "Attendance for \(day(of: roll))", tableName: "Today",
            comment:
              "Attendance nobody took yet. The variable is written for the middle of a line, such as “today” or “Friday 25”."
          )
        ) {
          router.open(
            AttendancePage(
              place: RollPlace(classID: roll.classId, day: roll.day, slot: roll.slot)))
        } leading: {
          RowSymbol("list.clipboard")
        } trailing: {
          DayDetail(words: roll.className, style: .meta)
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
      SectionTitle(
        isAlone
          ? Text("Waiting for you", tableName: "Today") : Text("Also waiting", tableName: "Today"))
    }
  }

  private func day(of roll: UntakenRoll) -> String {
    let zone = today.schools.first { $0.id == roll.schoolId }?.timeZone ?? "UTC"
    let current = PlanDate.today(now, in: TimeZone(identifier: zone) ?? .gmt)
    return roll.day == current
      ? SchoolDay.inLine(roll.day, today: current) : SchoolDay.past(roll.day, today: current)
  }
}
