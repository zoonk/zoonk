import SwiftUI
import ZoonkSchoolsAPI

/// A teacher's day in every school they work at: their classes, the one that's on and what waits for
/// them.
struct TeacherDay: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(\.openURL) private var openURL

  let read: TeacherToday
  /// The day is the one this device had.
  let isOffline: Bool
  /// Something else on the page is to do, so an empty day says nothing.
  var hasMore = false
  let questions: FinishQuestions

  var body: some View {
    let day = OwnDay(read, isOffline: isOffline, dependencies)
    let things = day.things(.init(day, router, questions, openURL))
    // With no signal nobody knows what came in, so the page only says there's no internet.
    let isCalm = day.cover == nil && things.isEmpty && !hasMore && !isOffline
    let road = day.road(open: { open($0, of: day) }, openClass: openClass)

    if road.count > 1 {
      Section { DayRoad(stops: road).listBlock() }
    }

    if day.cover != nil || isCalm || !things.isEmpty {
      Section {
        SchoolShelf(things: things, openAll: { router.open(WaitingPage()) }) {
          if day.cover != nil || isCalm {
            DayCover(day: day, questions: questions)
          }
        }
        .listBlock()
      }
    }

    // Last, so nothing moves when it's sent.
    if day.hasUnsentElsewhere {
      Section { SavedOnDevice().listBlock() }
    } else if isOffline {
      Section { NoInternet().listBlock() }
    }
  }

  private func open(_ meeting: TeacherMeeting, of day: OwnDay) {
    if isOffline, meeting.roll != nil {
      router.open(AttendancePage(place: meeting.rollPlace))
    } else if day.onlyClass != nil, let plan = meeting.plans.first {
      openURL(WebAddress.school("plans/\(plan.id)"))
    } else {
      openClass(meeting.classId, meeting.className)
    }
  }

  private func openClass(_ id: String, _ name: String) {
    router.open(ClassPage(classID: id, name: name))
  }
}

extension OwnDay.Opening {
  @MainActor
  init(
    _ day: OwnDay, _ router: SchoolRouter, _ questions: FinishQuestions, _ openURL: OpenURLAction
  ) {
    self.init(
      roll: { router.open(AttendancePage(place: $0)) },
      classPage: { router.open(ClassPage(classID: $0, name: $1)) },
      finish: {
        router.show(
          sheet: FinishPage(
            question: questions.of($0, takesPhotos: day.takesPhotos(at: $0.schoolId))))
      },
      work: { id, classID, className in
        if let id {
          openURL(WebAddress.school("given/\(id)"))
        } else {
          router.open(ClassWorkPage(classID: classID, className: className))
        }
      },
      web: { openURL($0) })
  }
}

extension OwnDay {
  /// Attendance only this device has, of a class with no cover here.
  var hasUnsentElsewhere: Bool {
    guard case .meeting(let meeting, _) = cover, unsent.contains(meeting.rollPlace) else {
      return !unsent.isEmpty
    }
    return unsent.count > 1
  }
}

private struct DayCover: View {
  let day: OwnDay
  let questions: FinishQuestions

  var body: some View {
    switch day.cover {
    case .meeting(let meeting, let isOwed):
      MeetingCover(
        day: day, meeting: meeting, isOwed: isOwed,
        question: questions.of(meeting, takesPhotos: day.takesPhotos(at: meeting.schoolId)))
    case .next(let next): NextCover(day: day, next: next)
    case .test(let test): TestCover(day: day, test: test)
    case nil:
      SchoolCover(
        .kind(.nothing),
        title: day.today.hasClasses
          ? String(localized: "No classes coming up", table: "Today")
          : String(localized: "Nothing waiting for you", table: "Today"))
    }
  }
}

/// On which day and at what time, for a class that isn't on.
private func when(_ name: String, day: String? = nil, starts: String?) -> String {
  let time = starts.map(SchoolDay.time)

  guard !name.isEmpty else {
    return [day, time].compactMap(\.self).joined(separator: " ").labelCased(.appLanguage)
  }

  if let day, let time {
    return String(
      localized: "\(name), \(day) at \(time)", table: "Today",
      comment:
        "[date-and-time] A class with the day and the time it's next, such as “7B, Monday at 9:00”. The day is written for the middle of a line."
    )
  }

  return [name, day ?? time].compactMap(\.self).joined(separator: ", ")
}

/// Under what a class is about: which one it is. With nothing said of that, the class is the title and its
/// subject goes here.
private func lineUnder(_ name: String, subject: String?, topic: String?) -> String {
  if topic != nil { return name }
  return name == subject ? "" : subject ?? ""
}

/// The class that's on, next today or over with its attendance owed.
private struct MeetingCover: View {
  @Environment(SchoolRouter.self) private var router

  let day: OwnDay
  let meeting: TeacherMeeting
  let isOwed: Bool
  let question: FinishQuestion

  private var name: String {
    day.name(className: meeting.className, subject: day.subject(of: meeting))
  }

  var body: some View {
    let step = meeting.times.step(at: day.now)
    let crest = day.crest(at: meeting.schoolId)

    if step == .finish, !day.isOffline {
      FinishCover(question: question, art: day.picture(of: meeting), name: name, crest: crest)
    } else {
      SchoolCover(
        day.picture(of: meeting), title: meeting.topicTitle ?? name,
        line: line(isOn: step != .ready && !isOwed), crest: crest
      ) {
        action(step)
      } chip: {
        if let taken = meeting.roll?.taken {
          HereChip(taken: .init(here: taken.here, of: taken.of), open: takeAttendance)
        }
      } note: {
        if day.unsent.contains(meeting.rollPlace) { SavedOnDevice() }
      }
    }
  }

  /// Under what the class is about: which one it is, and when or what its last one left written.
  private func line(isOn: Bool) -> String {
    let under = lineUnder(
      name, subject: day.subject(of: meeting), topic: meeting.topicTitle)
    guard isOn else { return when(under, starts: meeting.starts) }
    let note = meeting.note.flatMap { $0.isEmpty ? nil : "“\($0)”" }
    return [under, note].compactMap(\.self).filter { !$0.isEmpty }.joined(separator: ", ")
  }

  @ViewBuilder private func action(_ step: DayStep) -> some View {
    if step == .attendance || (day.isOffline && meeting.roll?.taken == nil) {
      Button(action: takeAttendance) { Text("Take attendance", tableName: "Today") }
        .buttonStyle(.mainAction)
    } else if day.isOffline {
      EmptyView()
    } else if let plan = meeting.plans.first {
      if step != .ready, meeting.state == .planned, day.hasLessons(at: meeting.schoolId) {
        StartClassButton(planID: plan.id)
      } else {
        SeePlanButton(planID: plan.id)
      }
    } else if let topic = meeting.topic?.value1 {
      PlanItButton(classID: meeting.classId, subjectID: topic.classSubjectId)
    } else {
      OpenClassButton(classID: meeting.classId, name: meeting.className)
    }
  }

  private func takeAttendance() {
    router.open(AttendancePage(place: meeting.rollPlace))
  }
}

/// With no class left today: the first one to come, to get ready.
private struct NextCover: View {
  let day: OwnDay
  let next: TeacherToday.NextPayload

  var body: some View {
    let coming = next.topic?.value1
    let planned = next.plans.compactMap(\.title).joined(separator: ", ")
    let topic = planned.isEmpty ? coming?.title : planned
    let subject = next.subjectName.map {
      SchoolSubject.name($0.additionalProperties, in: next.languages)
    }
    let name = day.name(className: next.className, subject: subject)

    SchoolCover(
      .topic(
        next.plans.lazy.compactMap(\.picture).first ?? coming?.picture, subject: next.subjectKey,
        languages: next.languages),
      title: topic ?? name,
      line: when(
        lineUnder(name, subject: subject, topic: topic),
        day: SchoolDay.inLine(next.day, today: day.date(at: next.schoolId)), starts: next.starts),
      crest: day.crest(at: next.schoolId), ground: coming?.isWritten == false ? .unwritten : .next
    ) {
      if let plan = next.plans.first {
        SeePlanButton(planID: plan.id)
      } else if let coming {
        PlanItButton(classID: next.classId, subjectID: coming.classSubjectId)
      } else {
        OpenClassButton(classID: next.classId, name: next.className)
      }
    }
  }
}

/// A test an office gave, when nothing else is to do.
private struct TestCover: View {
  let day: OwnDay
  let test: RoundTest

  var body: some View {
    SchoolCover(
      .kind(.test), title: test.title, line: test.days, crest: day.crest(at: test.schoolId),
      ground: .needed
    ) {
      WebPageButton(
        words: Text(
          "Choose how", tableName: "Today",
          comment:
            "[button] Opens a test somebody else made, for a teacher to pick paper or screens and a day."
        ), page: WebAddress.school("tests/\(test.assignmentId)")
      )
      .buttonStyle(.mainAction)
    }
  }
}

/// While the class packs up.
struct FinishCover: View {
  let question: FinishQuestion
  let art: Art
  let name: String
  var crest: SchoolCrest?

  var body: some View {
    SchoolCover(
      art, title: question.title,
      line: [name, question.meeting.topicTitle].compactMap(\.self).joined(separator: ", "),
      crest: crest,
      failure: question.problem
    ) {
      FinishAnswers(question: question)
    } note: {
      FlowLayout(spacing: 4, rowAlignment: .center) {
        if question.isPlanned { NoClassButton(question: question) }
        FinishMoreButton(question: question)
      }
    }
  }
}

struct StartClassButton: View {
  let planID: String

  var body: some View {
    WebPageButton(
      words: Text(
        "Start class", tableName: "Today", comment: "[button] A teacher starts giving a class."),
      page: WebAddress.school("plans/\(planID)/teach")
    )
    .buttonStyle(.mainAction)
  }
}

struct SeePlanButton: View {
  let planID: String

  var body: some View {
    WebPageButton(
      words: Text(
        "See the plan", tableName: "Today", comment: "[button] Opens the plan of a class."),
      page: WebAddress.school("plans/\(planID)")
    )
    .buttonStyle(.mainAction)
  }
}

/// Opens the class's plans on the web, where what comes next is a press from being planned.
struct PlanItButton: View {
  let classID: String
  let subjectID: String

  var body: some View {
    WebPageButton(
      words: Text("Plan it", tableName: "Teacher", comment: "[button] Plans a class."),
      page: WebAddress.school("classes/\(classID)/plan", query: ["subject": subjectID])
    )
    .buttonStyle(.mainAction)
  }
}

private struct OpenClassButton: View {
  @Environment(SchoolRouter.self) private var router

  let classID: String
  let name: String

  var body: some View {
    Button {
      router.open(ClassPage(classID: classID, name: name))
    } label: {
      Text("Open the class", tableName: "Today", comment: "Opens the class's own page.")
    }
    .buttonStyle(.mainAction)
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

/// All that waits, on a page of its own. What Today puts first is here too: nothing is left out.
struct WaitingPage: SchoolPage {
  var failureScreen: FailureScreen { .today }
  var screen: some View { WaitingScreen() }
}

private struct WaitingScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(\.openURL) private var openURL

  var body: some View {
    let read = dependencies.today.teacher

    WaitingList(
      things: read.value.map { value in
        let day = OwnDay(value, isOffline: read.lastReadFailed, dependencies)
        return day.things(.init(day, router, dependencies.today.questions, openURL))
      }
    )
    .loads(read)
    .onVisitEnd { dependencies.today.questions.leave() }
  }
}

/// All of what waits for somebody, as cards. Nil while nobody knows.
struct WaitingList: View {
  let things: [WaitingThing]?

  var body: some View {
    let title = String(localized: "Waiting for you", table: "Today")

    Group {
      if let things {
        ZoonkList {
          Section { PageHeader(title) }
          Section {
            if things.isEmpty {
              SchoolShelf {
                SchoolCover(
                  .kind(.nothing),
                  title: String(localized: "Nothing waiting for you", table: "Today"))
              }
              .listBlock()
            } else {
              Doors {
                ForEach(things) { thing in
                  Door(thing.title, art: thing.art, line: thing.line, open: thing.open)
                }
              }
              .listBlock()
            }
          }
        }
      } else {
        PageLoading()
      }
    }
    .barTitleAfterHero(title)
  }
}
