import SwiftUI
import ZoonkSchoolsAPI

/// Whoever is signed in opens on their own day, and only theirs is asked for.
struct TodayScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  let person: SchoolPerson

  @State private var visit = ChildVisit()
  @State private var questions = FinishQuestions()

  private var worksHere: Bool { person.schools.contains { !$0.roles.isEmpty } }

  /// The school their menu shows, where its day may be theirs to see.
  private var school: SchoolHere? {
    sessions.here.school.flatMap { $0.isTown || $0.areas["attendance"] == nil ? nil : $0 }
  }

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
        let children = store.family.value?.children ?? []

        DayPage(
          store.family,
          beside: children.count == 1 ? ChildVisit.reads(children[0].id, dependencies) : []
        ) {
          FamilyDay(day: $0, schools: person.schools, visit: visit)
        }
        .visitsChild(visit)
      }
    case .adult where worksHere:
      // A teacher's own children come under their day, from whichever school they go to.
      let classes = school.map { store.schools[$0.id] }
      let others: [any CachedResource] =
        (person.hasTown ? [store.town] : []) + (classes.map { [$0] } ?? [])
        + (person.hasFamily ? [store.family] : [])
      DayPage(store.teacher, beside: others) { day in
        let hasTown = person.hasTown && store.mayHaveTown

        if let classes, let school, !day.hasClasses, classes.mayHaveClasses {
          // Whoever runs the school and has no class of their own there.
          LeaderDay(read: classes, school: school, own: day, questions: questions)
        } else {
          TeacherDay(
            read: day, isOffline: store.teacher.lastReadFailed,
            hasMore: hasTown || classes?.mayHaveClasses == true, questions: questions)
          if let day = classes?.value {
            ClassCircles(day: day, mayTake: school?.areas["attendance"] == .change)
          }
        }
        if person.hasTown { TownDay(read: store.town) }
        if person.hasFamily { FamilyUnderDay(schools: person.schools) }
      }
      .toolbar { week(store.teacher) }
      .onVisitEnd { questions.leave() }
    // A kind of person newer than this build has no day here to show either.
    case .adult, .unknown:
      NoSchool()
    }
  }

  /// The week is the web's own page, and only someone with classes has one to look at.
  @ToolbarContentBuilder private func week(_ read: Resource<TeacherToday>) -> some ToolbarContent {
    if read.value?.hasClasses == true, !read.lastReadFailed {
      ToolbarItem(placement: .topBarTrailing) {
        Link(destination: WebAddress.school("week")) {
          Label {
            Text("Week", tableName: "Today", comment: "A teacher's classes of one week.")
          } icon: {
            Image(systemName: "calendar")
          }
        }
      }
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
    }
    .bottomBar {
      WebPageButton(
        words: Text(
          "Add a school", tableName: "Today",
          comment: "Starts setting up the person's own school."), page: WebAddress.school("new")
      )
      .quietAction()
      WebPageButton(
        words: Text("I have a code", tableName: "Today"), page: WebAddress.school("join")
      )
      .buttonStyle(.mainAction)
    }
    .barTitleAfterHero(String(localized: SchoolPlace.today.title))
    .lonePage()
  }
}

struct DayPage<Value: Equatable & Sendable, Action: View, Lead: View, Content: View>: View {
  let day: Resource<Value>
  let others: [any CachedResource]
  @ViewBuilder let action: (Value) -> Action
  @ViewBuilder let lead: (Value) -> Lead
  @ViewBuilder let content: (Value) -> Content

  init(
    _ day: Resource<Value>, beside others: [any CachedResource] = [],
    @ViewBuilder action: @escaping (Value) -> Action,
    @ViewBuilder lead: @escaping (Value) -> Lead,
    @ViewBuilder content: @escaping (Value) -> Content
  ) {
    self.day = day
    self.others = others
    self.action = action
    self.lead = lead
    self.content = content
  }

  var body: some View {
    Group {
      switch day.state {
      case .loaded(let value):
        PlacePage(.today, action: { action(value) }, lead: { lead(value) }) { content(value) }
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

extension DayPage where Action == EmptyView {
  init(
    _ day: Resource<Value>, @ViewBuilder lead: @escaping (Value) -> Lead,
    @ViewBuilder content: @escaping (Value) -> Content
  ) {
    self.init(day, action: { _ in EmptyView() }, lead: lead, content: content)
  }
}

extension DayPage where Lead == EmptyView {
  init(
    _ day: Resource<Value>, beside others: [any CachedResource] = [],
    @ViewBuilder action: @escaping (Value) -> Action,
    @ViewBuilder content: @escaping (Value) -> Content
  ) {
    self.init(day, beside: others, action: action, lead: { _ in EmptyView() }, content: content)
  }
}

extension DayPage where Action == EmptyView, Lead == EmptyView {
  init(
    _ day: Resource<Value>, beside others: [any CachedResource] = [],
    @ViewBuilder content: @escaping (Value) -> Content
  ) {
    self.init(day, beside: others, action: { _ in EmptyView() }, content: content)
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
