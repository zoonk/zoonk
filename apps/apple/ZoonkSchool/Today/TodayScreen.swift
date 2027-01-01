import SwiftUI
import ZoonkSchoolsAPI

/// Whoever is signed in opens on their own day, and only theirs is asked for.
struct TodayScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  let person: SchoolPerson

  @State private var answers = FamilyAnswers()

  /// The school their menu shows, where its day may be theirs to see.
  private var school: SchoolHere? {
    sessions.here.school.flatMap { $0.isTown || $0.areas["attendance"] == nil ? nil : $0 }
  }

  /// Whoever teaches each child asked about, to say so beside their question.
  private var familyReads: [any CachedResource] {
    let asked = dependencies.today.family.value?.asked ?? []
    return Set(asked.flatMap(\.children).map(\.id)).sorted().map {
      dependencies.family.teachers($0)
    }
  }

  var body: some View {
    let store = dependencies.today

    switch person.kind {
    case .student:
      StudentDayPage(day: store.student)
    case .family,
      .adult where person.hasOnlyFamily:
      if store.isAnotherDays(in: person.schools) {
        AnotherDay(family: store.family)
          .barTitleAfterHero(String(localized: SchoolPlace.today.title))
      } else {
        let children = store.family.value?.children ?? []
        let only = children.count == 1 ? children.first?.id : nil

        DayPage(store.family, beside: familyReads) {
          FamilyDay(day: $0, schools: person.schools, answers: answers, isOnly: true)
        }
        .bottomBar(note: dependencies.family.told.note(of: only)) {
          FamilyAwayButton(children: children)
        }
        .hearsWhatWasTold(of: only)
        .asksFamily(answers, store.family)
      }
    case .adult where sessions.here.school?.onlyPays == true:
      // What the school pays is all there is for them here, after their own children.
      if person.hasFamily {
        DayPage(store.family, beside: familyReads) { _ in
          FamilyUnderDay(schools: person.schools, answers: answers)
          Bill(isAlone: false)
        }
        .asksFamily(answers, store.family)
      } else {
        PlacePage(.today) { Bill(isAlone: true) }
      }
    case .adult where person.worksAtSchool:
      // A teacher's own children come under their day, from whichever school they go to.
      let classes = school.map { store.schools[$0.id] }
      let others: [any CachedResource] =
        (person.hasTown ? [store.town] : []) + (classes.map { [$0] } ?? [])
        + (person.hasFamily ? [store.family] + familyReads : [])
      DayPage(store.teacher, beside: others) { day in
        let hasTown = person.hasTown && store.mayHaveTown

        if let classes, let school, !day.hasClasses, classes.mayHaveClasses {
          // Whoever runs the school and has no class of their own there.
          LeaderDay(read: classes, school: school, own: day, questions: store.questions)
        } else {
          TeacherDay(
            read: day, isOffline: store.teacher.lastReadFailed,
            hasMore: hasTown || classes?.mayHaveClasses == true, questions: store.questions)
          if let day = classes?.value {
            ClassCircles(day: day, mayTake: school?.areas["attendance"] == .change)
          }
        }
        if person.hasTown { TownDay(read: store.town) }
        if person.hasFamily { FamilyUnderDay(schools: person.schools, answers: answers) }
      }
      .onVisitEnd { dependencies.today.questions.leave() }
      .asksFamily(answers, store.family)
    // A kind of person newer than this build has no day here to show either.
    case .adult, .unknown:
      NoSchool()
    }
  }
}

/// What the school pays for is the web's: a cover where it's all there is, and a card where it isn't.
private struct Bill: View {
  @Environment(\.openURL) private var openURL

  let isAlone: Bool

  var body: some View {
    let title = String(
      localized: "Plan", table: "Today", comment: "[billing] What a school pays for and how much.")
    let page = WebAddress.school("settings/contract")

    Section {
      if isAlone {
        SchoolShelf {
          SchoolCover(.kind(.bill), title: title) {
            WebPageButton(
              words: Text(
                "See it", tableName: "Today", comment: "[button] Opens what the school pays for."),
              page: page
            )
            .buttonStyle(.mainAction)
          }
        }
        .listBlock()
      } else {
        Doors { Door(title, kind: .bill, isOnWeb: true) { openURL(page) } }.listBlock()
      }
    }
  }
}

/// Joining a school and opening one are the web's.
private struct NoSchool: View {
  var body: some View {
    PlacePage(.today) {
      Section {
        SchoolShelf {
          SchoolCover(
            .kind(.school), title: String(localized: "You’re not in a school yet", table: "Today")
          ) {
            WebPageButton(
              words: Text(
                "Add a school", tableName: "Today",
                comment: "Starts setting up the person's own school."),
              page: WebAddress.school("new")
            )
            .buttonStyle(.mainAction)
            WebPageButton(
              words: Text("I have a code", tableName: "Today"), page: WebAddress.school("join")
            )
            .buttonStyle(.outline)
            .onCover()
          }
        }
        .listBlock()
      }
    }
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
