import SwiftUI
import ZoonkSchoolsAPI

extension TeacherMeeting {
  fileprivate var times: ClassTimes {
    ClassTimes(
      start: startsAt, end: endsAt, rollKey: "\(classId) \(roll?.slot ?? -1)",
      isUntaken: roll != nil && roll?.taken == nil)
  }
}

/// A teacher's day in every school they work at: the class on now, the rest, and what waits for them.
struct TeacherDay: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let today: TeacherToday

  var body: some View {
    let now = dependencies.clock.now
    let day = DayNow(today.meetings, at: now, times: \.times)
    let toCheck =
      day.untaken.count + today.newcomers.count + today.fixedTests.count + today.toCheck.count

    ForEach(day.current.indices, id: \.self) { index in
      let meeting = day.current[index]
      ClassCard(
        subject: meeting.subjectKey, subjectName: name(of: meeting),
        time: meeting.starts.map(SchoolDay.time), school: school(meeting.schoolId),
        className: meeting.className, plans: meeting.plans.compactMap(\.title),
        taken: meeting.roll?.taken)
    }

    if day.current.isEmpty, let next = today.next {
      ClassCard(
        subject: next.subjectKey,
        subjectName: next.subjectName.map {
          SchoolSubject.name($0.additionalProperties, in: next.languages)
        }, time: time(of: next, now: now), school: school(next.schoolId),
        className: next.className, plans: next.plans.compactMap(\.title), taken: nil)
    }

    if day.current.isEmpty, today.next == nil, day.later.isEmpty, toCheck == 0 {
      Section {
        Text("No classes coming up", tableName: "Today")
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .listBlock()
      }
    }

    if !day.later.isEmpty {
      Section {
        ForEach(day.later.indices, id: \.self) { row(day.later[$0], now: now) }
      } header: {
        SectionTitle(Text("Later today", tableName: "Today"))
      }
    }

    if toCheck > 0 { ToCheck(today: today, untaken: day.untaken) }
  }

  private func row(_ meeting: TeacherMeeting, now: Date) -> some View {
    ListRow(meeting.className, valuePart: .declared) {
      HStack(spacing: 12) {
        DayDetail(words: meeting.starts.map(SchoolDay.time) ?? "")
          .frame(minWidth: 72, alignment: .leading)
        SubjectGlyph(subject: SchoolSubject.color(of: meeting.subjectKey))
      }
    } trailing: {
      HStack(spacing: 8) {
        if today.meetings.contains(where: { $0 != meeting && $0.times.overlaps(meeting.times) }) {
          Image(systemName: "exclamationmark.circle")
            .accessibilityLabel(Text("Same time as another class", tableName: "Today"))
        }
        if meeting.roll?.taken != nil {
          Image(systemName: "checkmark").foregroundStyle(Color(.success))
        }
        if let zone = zoneNames(at: now)[meeting.schoolId] { DayDetail(words: zone) }
        if let subject = name(of: meeting) { DayDetail(words: subject) }
        if let school = school(meeting.schoolId) {
          SchoolCrest(
            name: school.name, color: school.color, url: school.crest, size: 20, isNamed: true)
        }
      }
    }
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

  var body: some View {
    TopCard {
      if subjectName != nil || time != nil || school != nil {
        facts
      }

      Text(verbatim: className)
        .typeStyle(.heroTitle)

      ForEach(plans, id: \.self) { Text(verbatim: $0).typeStyle(.rowTitle) }

      if let taken {
        Label {
          Text(
            "\(taken.here) of \(taken.of)", tableName: "Today",
            comment: "How many students are at school today, of the whole class.")
        } icon: {
          Image(systemName: "checkmark").foregroundStyle(Color(.success))
        }
        .typeStyle(.rowTitle)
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

private struct ToCheck: View {
  let today: TeacherToday
  let untaken: [TeacherMeeting]

  var body: some View {
    Section {
      ForEach(untaken.indices, id: \.self) { index in
        row(
          Text("Attendance not taken, \(untaken[index].className)", tableName: "Today"),
          symbol: "person.crop.circle.badge.questionmark")
      }
      ForEach(today.toCheck.indices, id: \.self) { index in
        let work = today.toCheck[index]
        row(
          Text("Students’ work to read", tableName: "Today"), symbol: "tray",
          detail: [work.className, work.count.formatted()].joinedFacts())
      }
      ForEach(today.fixedTests, id: \.assignmentId) { test in
        row(
          test.isWaiting
            ? Text(
              "A question in “\(test.title)” has a wrong answer key, \(test.className)",
              tableName: "Today")
            : Text(
              "We corrected a question in “\(test.title)”, \(test.className)", tableName: "Today"),
          symbol: "key")
      }
      ForEach(today.newcomers, id: \.enrollmentId) { child in
        row(
          Text("\(child.name) joins \(child.className)", tableName: "Today"),
          symbol: "person.badge.plus",
          detail: PlanDate.text(child.startsOn, today: child.startsOn))
      }
    } header: {
      SectionTitle(Text("To check", tableName: "Today"))
    }
  }

  private func row(_ words: Text, symbol: String, detail: String? = nil) -> some View {
    ListRow(words) {
      RowSymbol(symbol)
    } trailing: {
      if let detail { DayDetail(words: detail) }
    }
  }
}
