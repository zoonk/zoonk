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
      isUntaken: roll != nil && roll?.taken == nil, isTold: state != .planned,
      isPlanned: !plans.isEmpty, isOneSubjects: classSubjectId != nil)
  }

  /// One class at one hour of one day.
  var key: String { "\(classId):\(classSubjectId ?? ""):\(day):\(starts ?? "")" }

  var rollPlace: RollPlace { RollPlace(classID: classId, day: day, slot: roll?.slot) }

  /// What it's about: what's planned, or what would come next.
  var topicTitle: String? {
    let titles = plans.compactMap(\.title).joined(separator: ", ")
    return titles.isEmpty ? topic?.value1.title : titles
  }

  var topicPicture: WirePicture? {
    plans.lazy.compactMap(\.picture).first ?? topic?.value1.picture
  }
}

/// A teacher's day in every school they work at, as the web sorts it: the one thing the page is about,
/// by the clock and never by a guess, then all that waits.
@MainActor
struct OwnDay {
  enum Cover {
    /// On now or next today, or over with its attendance owed.
    case meeting(TeacherMeeting, isOwed: Bool)
    /// With no class left today, the first one to come.
    case next(TeacherToday.NextPayload)
    case test(RoundTest)
  }

  let today: TeacherToday
  let now: Date
  /// The day is the one this device had, so attendance is all there is to open.
  let isOffline: Bool
  let day: DayNow<TeacherMeeting>
  let cover: Cover?
  /// Attendance this device has and the school doesn't yet.
  let unsent: [RollPlace]

  init(_ read: TeacherToday, isOffline: Bool, _ dependencies: SchoolDependencies) {
    let waiting = dependencies.teacher.attendance.onDevice
    let own = waiting.map(\.content)
    var today = dependencies.teacher.keptDay.drawn(read)

    // With what this device took since it was read, sent or not.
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

    let now = dependencies.clock.now
    let day = DayNow(today.meetings, at: now, times: \.times)
    self.today = today
    self.now = now
    self.isOffline = isOffline
    self.day = day
    unsent = waiting.filter(\.wasTried).map {
      RollPlace(
        classID: $0.content.input.classID, day: $0.content.input.day, slot: $0.content.input.slot)
    }

    if let adding = dependencies.today.questions.unsent(in: today.meetings),
      adding.times.step(at: now) == .finish
    {
      cover = .meeting(adding, isOwed: false)
    } else if let owed = day.untaken.first,
      day.current.first.map({ !$0.times.hasBegun(at: now) }) ?? true
    {
      cover = .meeting(owed, isOwed: true)
    } else if let current = day.current.first {
      cover = .meeting(current, isOwed: false)
    } else if let next = today.next, !isOffline {
      cover = .next(next)
    } else if let test = today.roundTests.first, !isOffline {
      cover = .test(test)
    } else {
      cover = nil
    }
  }

  /// A teacher whose one class has several subjects says them, and never the class.
  var onlyClass: TeacherToday.ClassesPayloadPayload? {
    today.classes.count == 1
      ? today.classes.first.flatMap { $0.subjects.count > 1 ? $0 : nil } : nil
  }

  func crest(at school: String) -> SchoolCrest? {
    guard today.schools.count > 1 else { return nil }
    return today.schools.first { $0.id == school }.map {
      SchoolCrest(
        name: $0.name, color: $0.color, url: $0.crestUrl.flatMap(URL.init), size: 20, isNamed: true)
    }
  }

  func hasLessons(at school: String) -> Bool {
    today.schools.contains { $0.id == school && $0.hasLessons }
  }

  func takesPhotos(at school: String) -> Bool {
    today.schools.contains { $0.id == school && $0.letsStudentsIn }
  }

  func date(at school: String) -> String {
    let zone = today.schools.first { $0.id == school }?.timeZone ?? "UTC"
    return PlanDate.today(now, in: TimeZone(identifier: zone) ?? .gmt)
  }

  func subject(of meeting: TeacherMeeting) -> String? {
    meeting.subjectName.map {
      SchoolSubject.name($0.additionalProperties, in: meeting.languages)
    }
  }

  /// The class, or its subject for whoever has one class and several subjects in it.
  func name(className: String, subject: String?) -> String {
    onlyClass == nil ? className : subject ?? className
  }
}

// MARK: The road

extension OwnDay {
  func road(
    open: @escaping (TeacherMeeting) -> Void, openClass: @escaping (_ id: String, String) -> Void
  ) -> [DayRoad.Stop] {
    let only = onlyClass
    let meetings = today.meetings
    // A class whose subjects have no hours meets once a day, and that once is all of them.
    let meetsOnce = only != nil && meetings.contains { $0.classSubjectId == nil }
    let timed = only == nil ? meetings : meetings.filter { $0.classSubjectId != nil }

    let todays = timed.map { meeting in
      let state = RoadState(
        of: meeting.times, isTaken: meeting.roll?.taken != nil,
        isCurrent: day.current.contains(meeting), at: now)
      return DayRoad.Stop(
        id: meeting.key, name: only == nil ? meeting.className : subject(of: meeting) ?? "",
        state: .init(state), when: when(meeting, state),
        picture: only == nil
          ? nil : .subject(meeting.subjectKey, languages: meeting.languages),
        crest: crest(at: meeting.schoolId), open: { open(meeting) })
    }
    guard !isOffline else { return todays }

    guard let only else {
      let met = Set(meetings.map(\.classId))
      return todays
        + today.classes.filter { !met.contains($0.classId) }.map { one in
          DayRoad.Stop(
            id: one.classId, name: one.className,
            when: one.next.map { shortDay($0.value1.day, at: one.schoolId) }, isLater: true,
            crest: crest(at: one.schoolId), open: { openClass(one.classId, one.className) })
        }
    }

    let languages = meetings.first?.languages ?? []
    let met = Set(meetings.compactMap(\.classSubjectId))
    let others = only.subjects.filter { !met.contains($0.classSubjectId) }
    func stop(_ one: TeacherToday.ClassesPayloadPayload.SubjectsPayloadPayload) -> DayRoad.Stop {
      DayRoad.Stop(
        id: one.classSubjectId,
        name: SchoolSubject.name(one.subjectName.additionalProperties, in: languages),
        when: one.next.map { shortDay($0.value1.day, at: only.schoolId) },
        isLater: one.next != nil, picture: .subject(one.subjectKey, languages: languages),
        open: { openClass(only.classId, only.className) })
    }
    return todays
      + others.filter { $0.next == nil && meetsOnce }.map(stop)
      + others.filter { $0.next != nil }
      .sorted {
        ($0.next?.value1.startsAt ?? .distantFuture) < ($1.next?.value1.startsAt ?? .distantFuture)
      }
      .map(stop)
  }

  private func when(_ meeting: TeacherMeeting, _ state: RoadState) -> String? {
    if state == .now {
      return String(
        localized: "roadNow", defaultValue: "now", table: "Today",
        comment: "Under the class that's on.")
    }
    return meeting.starts.map(SchoolDay.time)
  }

  /// "Wed", for under a circle.
  private func shortDay(_ day: String, at school: String) -> String {
    SchoolDay.short(day, today: date(at: school))
  }
}

extension ClassCircle.State {
  fileprivate init(_ state: RoadState) {
    self =
      switch state {
      case .done: .done
      case .now: .now
      case .plain: .plain
      case .untaken: .untaken
      }
  }
}

// MARK: What waits

extension OwnDay {
  /// Where each thing opens.
  @MainActor
  struct Opening {
    let roll: @MainActor (RollPlace) -> Void
    let classPage: @MainActor (_ id: String, _ name: String) -> Void
    let finish: @MainActor (TeacherMeeting) -> Void
    let work: @MainActor (_ id: String?, _ classID: String, _ className: String) -> Void
    let web: @MainActor (URL) -> Void
  }

  /// Everything that waits for this person as one list of the same cards: what's urgent, then their own
  /// classes. The cover's own is in `cover`.
  func things(_ open: Opening) -> [WaitingThing] {
    guard !isOffline else { return [] }

    var shown: TeacherMeeting?
    var shownTest: RoundTest?
    switch cover {
    case .meeting(let meeting, _): shown = meeting
    case .test(let test): shownTest = test
    case .next, nil: break
    }

    return tests(open).filter { $0.id != shownTest?.assignmentId }
      + beside(shown, open) + owed(shown, open) + unsaid(shown, open) + content(open)
  }

  private func tests(_ open: Opening) -> [WaitingThing] {
    today.roundTests.map { test in
      WaitingThing(
        id: test.assignmentId, art: .kind(.test), title: test.title, line: test.days,
        crest: crest(at: test.schoolId), isOnWeb: true
      ) { open.web(WebAddress.school("tests/\(test.assignmentId)")) }
    }
  }

  /// A class that's on and isn't the cover is still theirs to open.
  private func beside(_ shown: TeacherMeeting?, _ open: Opening) -> [WaitingThing] {
    day.current.filter { $0 != shown && $0.times.hasBegun(at: now) }.map { meeting in
      let owes = meeting.times.isUntaken
      return WaitingThing(
        id: meeting.key,
        art: .circle(ClassCircle(name: meeting.className, state: .now, isNamed: true)),
        title: owes ? Self.takeAttendance : meeting.className,
        line: [meeting.className, meeting.starts.map(SchoolDay.time)].compactMap(\.self)
          .joined(separator: ", "), crest: crest(at: meeting.schoolId)
      ) {
        if owes {
          open.roll(meeting.rollPlace)
        } else {
          open.classPage(meeting.classId, meeting.className)
        }
      }
    }
  }

  private func owed(_ shown: TeacherMeeting?, _ open: Opening) -> [WaitingThing] {
    (day.untaken.filter { $0 != shown }.map(UntakenRoll.init) + today.untaken).map { roll in
      let onDay = date(at: roll.schoolId)
      let day =
        roll.day == onDay
        ? SchoolDay.inLine(roll.day, today: onDay) : SchoolDay.past(roll.day, today: onDay)
      return WaitingThing(
        id: "\(roll.classId):\(roll.day):\(roll.slot)",
        art: .circle(ClassCircle(name: roll.className, state: .untaken, isNamed: true)),
        title: Self.takeAttendance, line: "\(roll.className), \(day)",
        crest: crest(at: roll.schoolId)
      ) { open.roll(RollPlace(classID: roll.classId, day: roll.day, slot: roll.slot)) }
    }
  }

  private func unsaid(_ shown: TeacherMeeting?, _ open: Opening) -> [WaitingThing] {
    day.unsaid.filter { $0 != shown }.map { meeting in
      WaitingThing(
        id: "\(meeting.key):finish", art: picture(of: meeting), title: Self.didYouFinish,
        line: meeting.className, crest: crest(at: meeting.schoolId)
      ) { open.finish(meeting) }
    }
  }

  private func content(_ open: Opening) -> [WaitingThing] {
    let work = today.toCheck.map { one in
      let many = String(
        localized: "\(one.count) to check", table: "Today",
        comment: "How much of what students handed in waits for their teacher to read it.")
      let work = one.work
      return WaitingThing(
        id: "\(one.classId):work",
        art: .topic(work?.picture, kind: work?.kind.picture ?? .theirWork),
        title: work.flatMap { $0.title.isEmpty ? nil : $0.title } ?? many,
        line: work == nil ? one.className : "\(many), \(one.className)",
        isOnWeb: one.assignmentId != nil
      ) { open.work(one.assignmentId, one.classId, one.className) }
    }
    let keys = today.fixedTests.map { test in
      WaitingThing(
        id: "\(test.assignmentId):key", art: .kind(.test), title: test.title,
        line: test.isWaiting
          ? String(
            localized: "Wrong answer key, \(test.className)", table: "Today",
            comment:
              "Under a test of a closed term: the answer key of one question is wrong, and somebody has to decide. The variable is the class."
          )
          : String(
            localized: "We corrected a question, \(test.className)", table: "Today",
            comment:
              "Under a test: one question had a wrong answer key, and every student got its point. The variable is the class."
          ), isOnWeb: true
      ) { open.web(WebAddress.school("tests/\(test.assignmentId)")) }
    }
    let newcomers = today.newcomers.map { child in
      WaitingThing(
        id: child.enrollmentId,
        art: .faces([FacePerson(id: child.enrollmentId, name: child.name)]),
        title: String(
          localized: "\(child.name) joins \(child.className)", table: "Today",
          comment: "The first is a new student and the second the class."),
        line: PlanDate.text(child.startsOn, today: child.startsOn), isOnWeb: true
      ) { open.web(WebAddress.school("joining/\(child.enrollmentId)")) }
    }
    return work + keys + newcomers
  }

  func picture(of meeting: TeacherMeeting) -> Art {
    .topic(meeting.topicPicture, subject: meeting.subjectKey, languages: meeting.languages)
  }

  static var takeAttendance: String { String(localized: "Take attendance", table: "Today") }

  static var didYouFinish: String {
    String(
      localized: "Did you finish?", table: "Today",
      comment: "Asked to a teacher at the end of a class, about what was planned for it.")
  }
}

extension RoundTest {
  /// The days a class can still take it on.
  var days: String {
    SchoolDay.test(
      SchoolDay.near(lastDay, today: today), on: lastDay, opensOn: firstDay, today: today)
  }
}

extension ZoonkSchoolsAPI.Components.Schemas.AssignmentKind {
  /// What a piece of work is, where it has no picture of its own.
  var picture: PictureKind {
    switch self {
    case .file: .file
    case .lesson: .lesson
    case .practice: .practice
    case .quickCheck: .quickCheck
    case .readAloud: .readAloud
    case .test: .test
    case .writing: .writing
    case .unrecognized: .theirWork
    }
  }
}
