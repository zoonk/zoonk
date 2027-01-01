import SwiftUI

struct SearchScreen: View {
  static let prompt = Text(
    "Search or ask…", tableName: "Search",
    comment: "Placeholder of the search field that also asks the buddy or starts a goal")

  @Environment(AppRouter.self) private var router
  @Environment(PeopleStore.self) private var people
  @Environment(CourseCatalogStore.self) private var catalog
  @Environment(ExamStore.self) private var exams
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var plans
  @Environment(SessionStore.self) private var session
  @Environment(LearnStore.self) private var home
  @Environment(\.horizontalSizeClass) private var horizontalSizeClass
  @Environment(\.openURL) private var openURL
  @ScaledMetric(relativeTo: .body) private var markColumn = MarkColumnMetrics.width
  @State private var query = ""
  /// The field takes the keyboard as the screen opens, as main's palette does.
  @State private var isSearching: Bool
  @State private var isFeedbackPresented = false
  @State private var goalSwitch = GoalSwitch()
  /// Continue's start, which opens the stop once it lands.
  @State private var continuing = VisitRequest<StopOpening>()

  /// `isFieldActive` for ⌘K over a task, where Search opens with its field taking the keyboard.
  init(isFieldActive: Bool = false) {
    _isSearching = State(initialValue: isFieldActive)
  }

  var body: some View {
    PaneSplit(primaryShare: 0.55) {
      ZoonkList {
        header
        groupSections(leadingGroups)
      }
    } secondary: {
      ZoonkList {
        groupSections(trailingGroups)
        catalogSection
        groupSections(trailingFallback)
      }
    } single: {
      ZoonkList {
        header
        groupSections(groups)
        catalogSection
        groupSections(fallback.map { [$0] } ?? [])
      }
    }
    .modifier(SearchTitle(isFieldPinned: horizontalSizeClass == .compact))
    // On a phone the tab bar doesn't turn the search tab into a field, so it stays under the
    // title; wider windows keep the system's place in the bar, which leaves the tabs reachable.
    .searchable(
      text: $query,
      isPresented: $isSearching,
      placement: horizontalSizeClass == .compact
        ? .navigationBarDrawer(displayMode: .always) : .automatic,
      prompt: Self.prompt
    )
    // The goal can arrive after the learner types, and its plan is read only then.
    .task(id: [query, learner.summary.value?.shownGoal?.id]) {
      await searchCatalog()
    }
    .catalogDestinations()
    .feedbackSheet(
      isPresented: $isFeedbackPresented, context: FeedbackContext(screen: "command-palette")
    )
    .alert(
      Text(
        "We couldn’t switch goals. Try again.", tableName: "Search",
        comment: "Switching to another goal from search didn't go through"),
      isPresented: Bindable(goalSwitch).failed
    ) {}
    .reportsShownFailure(.change, when: goalSwitch.failed)
    .alert(
      Text(
        "Couldn’t open your next step. Try again.", tableName: "Search",
        comment: "Continue from search couldn't start the goal's next step"),
      isPresented: Binding {
        continuing.outcome == .failed
      } set: {
        if !$0 { continuing.outcome = nil }
      }
    ) {}
    .reportsShownFailure(.change, when: continuing.outcome == .failed)
    .onVisitEnd {
      goalSwitch.leave()
      continuing.leave()
    }
  }

  /// Before a query, the places to go face what the learner can do. A query's own matches face the
  /// catalog and the ways to ask, which lead when nothing of the learner's matches.
  private var leadingGroups: [SearchGroup] {
    guard text != nil else {
      return groups.filter { $0.id != "places" }
    }

    return groups.isEmpty ? fallback.map { [$0] } ?? [] : groups
  }

  private var trailingGroups: [SearchGroup] {
    text == nil ? groups.filter { $0.id == "places" } : []
  }

  private var trailingFallback: [SearchGroup] {
    groups.isEmpty ? [] : fallback.map { [$0] } ?? []
  }

  /// On a phone the field is pinned under the bar, so the bar names the page; a header under the
  /// field would head nothing.
  @ViewBuilder
  private var header: some View {
    if horizontalSizeClass != .compact {
      Section {
        PageHeader(AppTab.search.title)
      }
    }
  }

  private func groupSections(_ groups: [SearchGroup]) -> some View {
    ForEach(groups) { group in
      Section {
        ForEach(group.items) { item in
          Button {
            perform(item.action)
          } label: {
            ListRow(Text(item.title), description: item.detail.map { Text(verbatim: $0) }) {
              if item.id == "buddy" {
                BuddyCharacter(
                  look: learner.summary.value?.buddy ?? BuddyLook(), expression: .happy, crop: .face
                )
                // Main's `size-5` face in the rows' `size-4` mark column.
                .frame(width: markColumn * 1.25, height: markColumn * 1.25)
                .frame(width: markColumn, height: markColumn)
              } else {
                RowSymbol(item.systemImage)
              }
            } trailing: {
              if let meta = item.meta {
                Text(verbatim: meta)
              }
            }
          }
          .disabled(item.id == "continue" && continuing.isRunning)
          .foregroundStyle(.primary)
        }
      } header: {
        SearchGroupLabel(title: Text(group.title))
      }
    }
  }

  @ViewBuilder
  private var catalogSection: some View {
    if let searched, let found = people.list(.search(searched)).value, !found.people.isEmpty {
      Section {
        PersonRows(rows: found.people, showsVerified: false)
      } header: {
        SearchGroupLabel(
          title: Text("People", tableName: "People", comment: "People found by name."))
      }
    }
    if let results = catalogResults {
      if !results.companies.isEmpty {
        Section {
          ForEach(results.companies) { item in
            let route: AppRoute =
              item.productSlug.map { .product(slug: $0, brandSlug: item.slug) }
              ?? .brand(slug: item.slug)
            PageLink(route: route) {
              ListRow(item.name) {
                RowSymbol(item.productSlug == nil ? "storefront" : "shippingbox")
              } trailing: {
                if let brand = item.brandName { Text(verbatim: brand) }
              }
            }
          }
        } header: {
          SearchGroupLabel(title: Text(AppTab.brands.title))
        }
      }
    }
    if let matches = found?.catalog, !matches.isEmpty {
      Section {
        ForEach(matches) { match in
          RowLink(value: match.destination) {
            Label {
              VStack(alignment: .leading, spacing: 4) {
                Text(withSigns: match.title)
                if let course = match.course {
                  Text(course)
                    .typeStyle(.note)
                    .foregroundStyle(.mutedForeground)
                }
              }
            } icon: {
              Image(systemName: match.systemImage)
            }
          }
        }
      } header: {
        SearchGroupLabel(
          title: Text(
            "In the catalog", tableName: "Search", comment: "Search results from the catalog"))
      }
    }
  }

  private var text: String? {
    catalogText(query.split(whereSeparator: \.isWhitespace).joined(separator: " "))
  }

  /// Main looks up the plan, people and the catalog from two characters.
  private var searched: String? {
    text.flatMap { $0.count < 2 ? nil : $0 }
  }

  private var groups: [SearchGroup] {
    searchGroups(
      summary: learner.summary.value, isSignedIn: !session.state.isSignedOut,
      found: found, isLanguage: syllabus?.value?.goal.kind == "language",
      mocks: exam?.value?.mocks ?? [], searching: text != nil
    )
    .compactMap { group in
      guard let text else {
        return group.isShownWithoutQuery ? group : nil
      }

      // A year of weekly mocks would bury the rest: main shows the six newest that match.
      let matching = group.items.filter { $0.matches(text) }
      let items = group.id == "mocks" ? Array(matching.prefix(6)) : matching
      return items.isEmpty ? nil : SearchGroup(id: group.id, title: group.title, items: items)
    }
  }

  private var found: SearchFound? {
    searched.map { SearchFound(text: $0, syllabus: syllabus?.value, catalog: catalogResults) }
  }

  private var syllabus: Resource<GoalSyllabus>? {
    learner.summary.value?.shownGoal.map { plans.syllabus(goalId: $0.id) }
  }

  private var exam: Resource<ExamView>? {
    guard learner.summary.value?.places.exam == true,
      let goal = learner.summary.value?.shownGoal
    else {
      return nil
    }

    return exams.exam(goalId: goal.id)
  }

  private var catalogResults: CatalogSearchResults? {
    searched.flatMap { catalog.search(query: $0)?.value }
  }

  private var fallback: SearchGroup? {
    text.map { searchFallback(question: $0, summary: learner.summary.value) }
  }

  private func searchCatalog() async {
    guard let searched, let results = catalog.search(query: searched) else {
      return
    }

    let plan = syllabus
    let exam = exam
    async let planLoaded: Void = { await plan?.load() }()
    async let examLoaded: Void = { await exam?.load() }()

    do {
      try await Task.sleep(for: .milliseconds(250))
    } catch {
      return
    }

    let matchingPeople = people.list(.search(searched))
    async let names: Void = matchingPeople.load()
    await results.load()
    await names
    await planLoaded
    await examLoaded
  }

  private func perform(_ action: SearchItem.Action) {
    switch action {
    case .ask(let question):
      router.openBuddy(.new(ask: question))
    case .blog:
      openURL(AccountLinks.blog)
    case .open(let route):
      router.open(route)
    case .select(let tab):
      router.showRoot(of: tab)
    case .present(let sheet):
      router.present(sheet)
    case .feedback:
      isFeedbackPresented = true
    case .startStop(let request):
      continuing.open(request, home: home, router: router)
    case .switchGoal(let goalID):
      goalSwitch.start(goalID, learner: learner, router: router)
    }
  }
}

/// Main's `CommandGroupLabel`: a search group's small uppercase label, quieter than a page's
/// section titles.
private struct SearchGroupLabel: View {
  let title: Text

  var body: some View {
    title
      .uppercaseLabel()
      .foregroundStyle(.faint)
      .accessibilityAddTraits(.isHeader)
  }
}

private struct SearchTitle: ViewModifier {
  let isFieldPinned: Bool

  func body(content: Content) -> some View {
    if isFieldPinned {
      content.navigationTitle(Text(AppTab.search.title))
    } else {
      content.barTitleAfterHero(String(localized: AppTab.search.title))
    }
  }
}
