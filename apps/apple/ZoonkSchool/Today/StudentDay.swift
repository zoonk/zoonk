import SwiftUI
import ZoonkSchoolsAPI

struct StudentDayPage: View {
  /// The page's own, since its rows leave as they're scrolled.
  @State private var opener = ItemOpener()
  @Environment(SchoolDependencies.self) private var dependencies

  let day: Resource<StudentToday>

  var body: some View {
    DayPage(day, lead: { FirstCard(opener: opener, day: $0) }) {
      StudentDay(opener: opener, day: $0)
    }
    .onVisitEnd { opener.leave() }
    .task(id: day.revision) { if day.value != nil { await dependencies.student.keepLines() } }
  }
}

extension StudentToday {
  /// What day it is at their school. A day kept for an opening with no signal may be yesterday's,
  /// whose "tomorrow" is today.
  fileprivate func today(at now: Date, in school: SchoolHere?) -> String {
    let known = school.flatMap {
      SchoolDays(at: now, zones: [$0.id: $0.timeZone]).today(at: $0.id)
    }
    return max(today, known ?? today)
  }
}

/// The one thing to do now, or the way back in for whoever was away, with their buddy on its edge.
private struct FirstCard: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  private static let buddyHeight: CGFloat = 64

  let opener: ItemOpener
  let day: StudentToday

  var body: some View {
    let order = OwnDayOrder(day)

    Group {
      if let now = order.now {
        NowCard(
          item: now, languages: day.languages, opener: opener,
          today: day.today(at: dependencies.clock.now, in: sessions.here.school))
      } else if let away = day.catchUp {
        AwayCard(away: away, isFirst: order.isAwayFirst)
      }
    }
    .overlay(alignment: .topTrailing) {
      if let buddy = sessions.current?.who.buddy, order.now != nil || day.catchUp != nil {
        OwnBuddy(buddy: buddy, height: Self.buddyHeight)
          .padding(.trailing, 20)
          // Its own shadow is under its feet, and touches the card.
          .offset(y: 4 - Self.buddyHeight)
      }
    }
  }
}

/// A student's Today: one thing to do, what's due, and nothing about what they owe.
private struct StudentDay: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  let opener: ItemOpener
  let day: StudentToday

  private var today: String {
    day.today(at: dependencies.clock.now, in: sessions.here.school)
  }

  /// Without lessons there's nothing to do here, only days to know about.
  private var hasLessons: Bool { sessions.here.school?.hasLessons != false }

  var body: some View {
    let order = OwnDayOrder(day)
    let buddy = sessions.current?.who.buddy

    if order.now != nil, let away = day.catchUp {
      Section {
        AwayCard(away: away, isFirst: false)
          .listBlock()
      }
    }

    if order.now == nil, day.catchUp == nil {
      if hasLessons {
        NothingLeft(buddy: buddy)
      } else if day.events.isEmpty, day.tests.isEmpty, day.replies.isEmpty {
        NothingComing()
      }
    }
    if hasLessons, buddy == nil { PickBuddyCard() }

    if !day.events.isEmpty {
      Section {
        ForEach(day.events, id: \.self) { event in
          ListRow(event.title) {
            RowSymbol("calendar")
          } trailing: {
            DayDetail(words: SchoolDay.near(event.day, today: today))
          }
        }
      }
    }

    section(LocalizedStringResource("To do", table: "Today"), order.due) {
      ItemRow(item: $0, opener: opener, end: dueDay($0), hasLetter: $0.hasWords)
    }
    section(LocalizedStringResource("From your teacher", table: "Today"), day.replies) {
      ItemRow(item: $0, opener: opener) { RowSymbol("envelope") }
    }
    section(LocalizedStringResource("Tests", table: "Today"), day.tests) {
      ItemRow(item: $0, opener: opener, end: testEnd($0))
    }
    section(LocalizedStringResource("Next lessons", table: "Today"), order.nextLessons) {
      ItemRow(item: $0, opener: opener)
    }

    if let share = day.goal?.value1.share { ClassGoalLine(share: share) }
  }

  @ViewBuilder
  private func section<Row: View>(
    _ title: LocalizedStringResource, _ items: [StudentItem],
    @ViewBuilder row: @escaping (StudentItem) -> Row
  ) -> some View {
    if !items.isEmpty {
      Section {
        ForEach(items, id: \.key) { row($0) }
      } header: {
        SectionTitle(Text(title))
      }
    }
  }

  private func testEnd(_ item: StudentItem) -> String? {
    if item.isAgain { return String(localized: "Try again", table: "Today") }
    if item.isMissed { return String(localized: "With your teacher", table: "Today") }
    return dueDay(item)
  }

  /// A day that passed isn't shown: something late is simply next.
  private func dueDay(_ item: StudentItem) -> String? {
    item.dueOn.flatMap { $0 >= today ? item.days(until: $0, today: today) : nil }
  }
}

extension StudentItem {
  fileprivate func days(until last: String, today: String) -> String {
    SchoolDay.test(
      SchoolDay.inLine(last, today: today), on: last, opensOn: opensOn, today: today
    ).labelCased(.appLanguage)
  }
}

extension OwnDayOrder where Item == StudentItem {
  fileprivate init(_ day: StudentToday) {
    self.init(
      top: day.top?.value1, next: day.next, due: day.due, hasMissed: day.catchUp?.hasToDo == true,
      isInClass: day.isInClass, isTest: { $0.kind == .test })
  }
}

private struct NowCard: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let item: StudentItem
  let languages: [String]
  let opener: ItemOpener
  let today: String

  /// How long there still is. A test is on its days, and anything else is done by its own. Something
  /// late is simply next, so its day is left out.
  private var days: String? {
    guard let last = item.dueOn, last >= today else { return nil }
    return item.kind == .test
      ? item.days(until: last, today: today)
      : SchoolDay.until(SchoolDay.inLine(last, today: today))
  }

  var body: some View {
    CardFace {
      SubjectLabel(
        subject: SchoolSubject.color(of: item.subject.key),
        words: Text(
          verbatim: SchoolSubject.name(item.subject.name.additionalProperties, in: languages)))
      Text(withSigns: item.title)
        .typeStyle(.section)
        .accessibilityAddTraits(.isHeader)
      let detail = [item.length, days].compactMap(\.self).joinedFacts()
      if !detail.isEmpty { DayDetail(words: detail) }
      StartButton(item: item, opener: opener)
        .buttonStyle(.mainAction)
        .controlSize(.large)
        .buttonSizing(.flexible)
        .padding(.top, 8)
      if opener.hasFailed(item) { NotSavedLine() }
    }
    // Its first screen is there before it's pressed.
    .task(id: item.key) { await dependencies.student.prepare(item) }
  }
}

extension StudentToday.CatchUpPayload {
  /// False when there's only what was on the board.
  fileprivate var hasToDo: Bool { contains { !$0.items.isEmpty } }
}

/// For whoever was away: one door to all of it, in the order the class did it.
private struct AwayCard: View {
  @Environment(SchoolRouter.self) private var router

  let away: StudentToday.CatchUpPayload
  let isFirst: Bool

  var body: some View {
    let start = Button {
      router.open(CatchUpPage())
    } label: {
      if away.hasToDo {
        StartLabel()
      } else {
        Text("Open", tableName: "Today", comment: "[open-action] Opens what waits for someone.")
      }
    }
    .controlSize(.large)
    .buttonSizing(.flexible)
    .padding(.top, 8)

    CardFace {
      Text(CatchUpPage.title)
        .typeStyle(.section)
        .accessibilityAddTraits(.isHeader)
      DayDetail(words: away.map { PlanDate.weekdayName($0.day) }.joined(separator: ", "))
      if isFirst {
        start.buttonStyle(.mainAction)
      } else {
        start.buttonStyle(.outline)
      }
    }
  }
}

private struct NothingComing: View {
  var body: some View {
    Section {
      Text(
        "Nothing coming up", tableName: "Today",
        comment: "On a student's Today when no test or school event is near."
      )
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
      .listBlock()
    }
  }
}

private struct NothingLeft: View {
  let buddy: SchoolPerson.Buddy?

  var body: some View {
    if let buddy {
      Section {
        OwnBuddy(buddy: buddy, height: 112, expression: .cheer)
          .listBlock()
      }
    }

    AllDone(words: LocalizedStringResource("All done", table: "Today"))
  }
}
