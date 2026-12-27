import SwiftUI

/// Whoever is signed in opens on their own day, and only theirs is asked for.
struct TodayScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let person: SchoolPerson

  private var worksHere: Bool { person.schools.contains { !$0.roles.isEmpty } }

  var body: some View {
    let store = dependencies.today

    switch person.kind {
    case .student:
      StudentDayPage(day: store.student)
    case .family,
      .adult where person.hasFamily && !worksHere:
      if store.isAnotherDays(in: person.schools) {
        AnotherDay(family: store.family)
          .barTitleAfterHero(String(localized: SchoolPlace.today.title))
      } else {
        DayPage(store.family) { FamilyDay(day: $0, schools: person.schools, isOnly: true) }
      }
    case .adult where worksHere:
      // A teacher's own children come under their day, from whichever school they go to.
      let others: [any CachedResource] =
        (person.followsTownTests ? [store.town] : []) + (person.hasFamily ? [store.family] : [])
      DayPage(store.teacher, beside: others) { day in
        TeacherDay(
          read: day, isOffline: store.teacher.lastReadFailed,
          hasMore: person.followsTownTests && store.mayHaveTownTests)
        if person.followsTownTests { TownDay(read: store.town) }
        if person.hasFamily { FamilyUnderDay(schools: person.schools) }
      }
    // A kind of person newer than this build has no day here to show either.
    case .adult, .unknown:
      NoSchool()
    }
  }
}

/// Joining a school and opening one are the web's.
private struct NoSchool: View {
  var body: some View {
    StateMessage {
      Label {
        Text("You’re not in a school yet", tableName: "Today")
      } icon: {
        Image(systemName: "building.columns")
      }
    } actions: {
      WebPageButton(
        words: Text("I have a code", tableName: "Today"), page: WebAddress.school("join")
      )
      .buttonStyle(.mainAction)
      WebPageButton(
        words: Text(
          "Add a school", tableName: "Today",
          comment: "Starts setting up the person's own school."), page: WebAddress.school("new")
      )
      .buttonStyle(.outline)
    }
    .barTitleAfterHero(String(localized: SchoolPlace.today.title))
    .lonePage()
  }
}

struct DayPage<Value: Equatable & Sendable, Lead: View, Content: View>: View {
  let day: Resource<Value>
  let others: [any CachedResource]
  @ViewBuilder let lead: (Value) -> Lead
  @ViewBuilder let content: (Value) -> Content

  init(
    _ day: Resource<Value>, beside others: [any CachedResource] = [],
    @ViewBuilder lead: @escaping (Value) -> Lead,
    @ViewBuilder content: @escaping (Value) -> Content
  ) {
    self.day = day
    self.others = others
    self.lead = lead
    self.content = content
  }

  var body: some View {
    Group {
      switch day.state {
      case .loaded(let value):
        PlacePage(.today, lead: { lead(value) }) { content(value) }
      case .failed(let error):
        PageNotRead(error: error) { await day.refresh() }
          .barTitleAfterHero(String(localized: SchoolPlace.today.title))
      case .idle, .loading, .empty:
        PageLoading()
          .barTitleAfterHero(String(localized: SchoolPlace.today.title))
      }
    }
    .loads([day] + others)
  }
}

extension DayPage where Lead == EmptyView {
  init(
    _ day: Resource<Value>, beside others: [any CachedResource] = [],
    @ViewBuilder content: @escaping (Value) -> Content
  ) {
    self.init(day, beside: others, lead: { _ in EmptyView() }, content: content)
  }
}

/// The one thing Today puts first.
struct TopCard<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    Section {
      CardFace { content }
        .listBlock()
    }
  }
}

/// That card without a row of its own.
struct CardFace<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 12) { content }
      .padding(20)
      .frame(maxWidth: .infinity, alignment: .leading)
      .overlay {
        RoundedRectangle(cornerRadius: Radius.xxl).strokeBorder(Color(.border))
      }
      .accessibilityElement(children: .contain)
  }
}

/// Nothing left to do, said as the good thing it is.
struct AllDone: View {
  let words: LocalizedStringResource

  var body: some View {
    Section {
      HStack(spacing: 10) {
        Image(systemName: "checkmark")
          .foregroundStyle(Color(.success))
          .accessibilityHidden(true)
        Text(words)
      }
      .typeStyle(.body)
      .listBlock()
    }
  }
}

struct DayDetail: View {
  let words: String
  /// Numbers and codes line up in `data`. Plain words are `meta`.
  var style = TypeStyle.data

  var body: some View {
    Text(verbatim: words)
      .typeStyle(style)
      .foregroundStyle(.mutedForeground)
  }
}
