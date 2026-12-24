import SwiftUI
import ZoonkSchoolsAPI

struct StudentDayPage: View {
  /// The page's own, since its rows leave as they're scrolled.
  @State private var opener = ItemOpener()

  let day: Resource<StudentToday>

  var body: some View {
    DayPage(day) { StudentDay(opener: opener, day: $0) }
      .onVisitEnd { opener.leave() }
  }
}

/// A student's Today: one thing to do, what's due, and nothing about what they owe.
private struct StudentDay: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions

  let opener: ItemOpener
  let day: StudentToday

  var body: some View {
    let order = OwnDayOrder(
      top: day.top?.value1, next: day.next, due: day.due, wasAway: day.catchUp != nil,
      isInClass: day.isInClass, isTest: { $0.kind == .test })
    let buddy = sessions.current?.who.buddy

    if let now = order.now {
      card(now)
        .standing(buddy)
    }

    if let away = day.catchUp {
      catchUp(away, isFirst: order.isAwayFirst)
        .standing(order.isAwayFirst ? buddy : nil)
    }

    if order.now == nil, day.catchUp == nil { NothingLeft(buddy: buddy) }
    if buddy == nil { PickBuddyCard() }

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

  /// The one thing to do now.
  private func card(_ item: StudentItem) -> some View {
    TopCard {
      SubjectLabel(
        subject: SchoolSubject.color(of: item.subject.key),
        words: Text(
          verbatim: SchoolSubject.name(item.subject.name.additionalProperties, in: day.languages)))
      Text(verbatim: item.title)
        .typeStyle(.section)
        .accessibilityAddTraits(.isHeader)
      if let length = item.length { DayDetail(words: length) }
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

  /// For whoever was away: one door to all of it, in the order the class did it.
  private func catchUp(_ away: StudentToday.CatchUpPayload, isFirst: Bool) -> some View {
    let start = Button {
      router.open(CatchUpPage())
    } label: {
      StartLabel()
    }
    .controlSize(.large)
    .buttonSizing(.flexible)
    .padding(.top, 8)

    return TopCard {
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
    item.dueOn.flatMap { $0 >= day.today ? SchoolDay.coming($0, today: day.today) : nil }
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

extension View {
  /// Their buddy stands on the first card's edge, in the title's own row, so it takes no room of its
  /// own.
  fileprivate func standing(_ buddy: SchoolPerson.Buddy?) -> some View {
    environment(\.standingBuddy, buddy)
  }
}

extension EnvironmentValues {
  /// Who stands on a day's first card.
  @Entry var standingBuddy: SchoolPerson.Buddy?
}
