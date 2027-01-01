import SwiftUI
import ZoonkSchoolsAPI

/// One person's app: their places in a tab bar on a phone and a sidebar on an iPad.
struct PersonApp: View {
  @Environment(SchoolSessions.self) private var sessions
  @State private var router = SchoolRouter()

  let person: PersonHere
  /// The child whose report somebody asked for before they were in.
  @Binding var reportToOpen: String?

  private var places: [SchoolPlace] {
    SchoolPlace.places(for: person.who, at: sessions.here.school)
  }

  var body: some View {
    @Bindable var router = router

    UnderAlarms {
      TabView(selection: $router.place) {
        ForEach(places, id: \.self) { place in
          Tab(value: place) {
            PlaceRoot(place: place, isOnlyPlace: places.count == 1, person: person)
          } label: {
            Label {
              Text(place.title)
            } icon: {
              Image(systemName: place.symbol)
            }
          }
        }
      }
      .modifier(PlacesStyle(hasOne: places.count == 1))
    }
    .asksWhichIsRight()
    .saysWhatWasRefused()
    .modifier(SchoolLayer(depth: 0))
    .modifier(WatchesAlarms(who: person.who))
    .environment(router)
    #if DEBUG
      .onAppear {
        if let lesson = StoredPerson.launched?.openLesson { router.open(lesson) }
      }
    #endif
    .onChange(of: reportToOpen, initial: true) {
      if let childID = reportToOpen, person.who.hasFamily {
        router.open(.today)
        router.open(ReportPage(childID: childID))
      }
      reportToOpen = nil
    }
    .onChange(of: sessions.here.school?.id) { before, _ in
      if before != nil { router.forgetPages() }
    }
    .onChange(of: places) {
      // Another school, or what the school changed: a place that's gone can't stay open.
      if !places.contains(router.place) { router.open(.today) }
    }
  }
}

/// An iPad has its places in a sidebar too. With one place there's nothing to open it for.
private struct PlacesStyle: ViewModifier {
  let hasOne: Bool

  func body(content: Content) -> some View {
    if hasOne {
      content.tabViewStyle(.tabBarOnly)
    } else {
      content.tabViewStyle(.sidebarAdaptable)
    }
  }
}

private struct PlaceRoot: View {
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  @Environment(\.horizontalSizeClass) private var sizeClass
  @State private var barWidth: CGFloat = 0
  @State private var isTitleInBar = false

  let place: SchoolPlace
  /// With one place there's no bar.
  let isOnlyPlace: Bool
  let person: PersonHere

  private var hasWeek: Bool {
    let day = dependencies.today.teacher
    return place == .today && day.value?.hasClasses == true && !day.lastReadFailed
  }

  /// The school whoever works there finds somebody of from here. Its own page has a field for it.
  private var findsAt: SchoolHere? {
    guard place != .messages, place != .school, let school = sessions.here.school,
      !school.areas.isEmpty, !school.onlyPays
    else { return nil }
    return school
  }

  /// Beside the name: the bar's margins, the mark, the chevron, the week, the search and the account. An
  /// iPad's tabs sit in the middle of the same bar.
  private var nameWidth: CGFloat {
    let buttons: CGFloat = hasWeek && findsAt != nil ? 104 : hasWeek || findsAt != nil ? 60 : 0
    return sizeClass == .regular ? 220 : max(barWidth - 172 - buttons, 96)
  }

  var body: some View {
    NavigationStack(path: router.path(of: place)) {
      place.root(for: person.who)
        .onGeometryChange(for: CGFloat.self, of: \.size.width) { barWidth = $0 }
        .onPreferenceChange(BarTitleShownKey.self) { isTitleInBar = $0 }
        .toolbar {
          if person.who.kind == .student {
            StudentBar(person: person)
          } else {
            PersonBar(
              person: person, nameWidth: nameWidth, hasTitle: isTitleInBar, hasWeek: hasWeek,
              isWeekInMenu: sizeClass == .regular && barWidth < 1000,
              findsAt: findsAt)
          }
        }
        .toolbarVisibility(isOnlyPlace ? .hidden : .automatic, for: .tabBar)
        .failureScreen(place.failureScreen)
        .navigationDestination(for: AnySchoolPage.self) {
          $0.screen.raisesHand(for: person.who)
        }
    }
  }
}

/// What opens over the places, or over a task: the next task and the sheet a page asked for.
private struct SchoolLayer: ViewModifier {
  @Environment(SchoolRouter.self) private var router

  let depth: Int

  func body(content: Content) -> some View {
    content
      .environment(\.isCoveredByTask, router.tasks.count > depth)
      .presentsCover(item: router.task(over: depth)) { task in
        AnyView(UnderAlarms { task.screen }.modifier(SchoolLayer(depth: depth + 1)))
          .environment(router)
          .environment(\.isTaskScreen, true)
          .zoonkStyles()
          // Without one of its own, a sheet closing over a task takes the task's background with it.
          .presentationBackground(Color(.background))
      }
      .presentsSheet(item: router.sheet(over: depth)) { sheet in
        sheet.screen
          .environment(router)
          .zoonkSheet()
      }
  }
}
