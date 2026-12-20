import Foundation

struct SearchItem: Equatable, Identifiable {
  enum Action: Equatable {
    /// The question waits in the buddy's composer for the learner's own send.
    case ask(String)
    case blog
    case feedback
    case open(AppRoute)
    case present(AppSheet)
    case select(AppTab)
    /// The goal's next stop, started as a tap on Today starts it.
    case startStop(StopPlace)
    case switchGoal(String)
  }

  let id: String
  let title: String
  let systemImage: String
  /// Quiet words at the row's end, such as how long it takes.
  var meta: String?
  var badge = 0
  var keywords: String?
  let action: Action

  func matches(_ text: String) -> Bool {
    title.localizedStandardContains(text) || keywords?.localizedStandardContains(text) == true
  }
}

struct SearchGroup: Equatable, Identifiable {
  let id: String
  let title: String
  let items: [SearchItem]
  var isShownWithoutQuery = true
}

/// Mirrors main's palette groups and their order.
func searchGroups(
  summary: LearnerSummary?, isSignedIn: Bool, syllabus: GoalSyllabus? = nil,
  mocks: [ExamMockSummary] = [], searching: Bool
) -> [SearchGroup] {
  guard isSignedIn else {
    return [
      visitorPages(searching: searching), helpGroup(showsAccount: true, searching: searching),
    ]
  }
  guard let summary else { return [helpGroup(showsAccount: searching, searching: searching)] }

  return [
    actions(summary),
    places(summary),
    otherGoals(summary),
    explanations(summary),
    plan(syllabus),
    finishedMocks(mocks),
    settingsGroup(isGuest: summary.identity.isAnonymous),
    helpGroup(showsAccount: searching, searching: searching),
  ].filter { !$0.items.isEmpty }
}

func searchFallback(question: String, summary: LearnerSummary?) -> SearchGroup {
  let startGoal = SearchItem(
    id: "start-goal",
    title: summary?.followedGoals.isEmpty == false
      ? String(
        localized: "Start a new goal: “\(question)”", table: "Search",
        comment: "Starts another goal from what the learner typed in search")
      : String(
        localized: "Start a goal: “\(question)”", table: "Search",
        comment: "Starts a goal from what the learner typed in search"),
    systemImage: "target",
    action: .open(.startGoal(goal: question)))

  guard let summary, canAskBuddy(summary) else {
    return SearchGroup(
      id: "fallback",
      title: String(
        localized: "Start a goal", table: "Search"),
      items: [startGoal])
  }

  let ask = SearchItem(
    id: "ask",
    title: String(
      localized: "Ask \(buddyName(summary)): “\(question)”", table: "Search",
      comment: "Asks the study buddy what the learner typed in search; the first value is its name"),
    systemImage: "bubble.left.and.text.bubble.right",
    action: .ask(question))

  return SearchGroup(
    id: "fallback",
    title: String(localized: "Ask", table: "Search", comment: "Search group to ask the buddy"),
    items: [ask, startGoal])
}

private func actions(_ summary: LearnerSummary) -> SearchGroup {
  let places = summary.places
  var items: [SearchItem] = []

  if let next = summary.next, let goalID = summary.activeGoalID {
    items.append(
      SearchItem(
        id: "continue", title: next.displayTitle, systemImage: "play",
        meta: next.minutes.map { studyDuration(minutes: $0) },
        action: .startStop(StopPlace(goalID: goalID, stopKey: next.key))))
  }

  if places.exam {
    items.append(
      SearchItem(
        id: "mock",
        title: String(
          localized: "Take a mock exam", table: "Search",
          comment: "Search action that opens the mock exam chooser"),
        systemImage: LearnKind.mock.systemImage,
        action: .open(.mockChooser)))
  }

  if places.readyMistakes > 0 {
    items.append(
      SearchItem(
        id: "practice-mistakes",
        title: String(
          localized: "Practice your mistakes", table: "Search",
          comment: "Search action that practices the mistakes ready for review"),
        systemImage: LearnKind.mistakes.systemImage,
        badge: places.readyMistakes,
        action: .open(.mistakePractice())))
  }

  if canAskBuddy(summary) {
    items.append(
      SearchItem(
        id: "ask-buddy",
        title: String(
          localized: "Ask \(buddyName(summary))…", table: "Search",
          comment: "Search action that opens the buddy's chat; the value is its name"),
        systemImage: "bubble.left.and.text.bubble.right",
        action: .select(.buddy)))
  }

  return SearchGroup(
    id: "actions",
    title: String(localized: "Actions", table: "Search", comment: "Search group of actions"),
    items: items)
}

private func places(_ summary: LearnerSummary) -> SearchGroup {
  let places = summary.places
  var items = [
    tab(.today),
    tab(.plan),
    SearchItem(
      id: "buddy", title: buddyName(summary), systemImage: AppTab.buddy.systemImage,
      keywords: String(
        localized: "Buddy", table: "Search", comment: "Search word that finds the buddy by role"),
      action: .select(.buddy)),
    SearchItem(
      id: "collection", title: String(localized: CollectionCopy.title), systemImage: "eyeglasses",
      keywords: [
        String(localized: "Glasses", table: "Buddy", comment: "Title of the buddy's glasses"),
        String(localized: CollectionCopy.challengeWins),
        String(
          localized: "badges, trophy, medal", table: "Search",
          comment:
            "Words people type to find the Collection in the search, never shown. Add the words people use in this language."
        ),
      ].joined(separator: " "),
      action: .open(.collection)),
    SearchItem(
      id: "mistakes", title: String(localized: AppTab.mistakes.title),
      systemImage: AppTab.mistakes.systemImage, badge: places.readyMistakes,
      action: .open(.mistakes)),
  ]

  if places.lessons {
    items.append(place(.lessons, route: .lessons()))
  }

  items.append(
    SearchItem(
      id: "certificates",
      title: String(
        localized: "Certificates", table: "Search",
        comment: "Search row for the learner's certificates"),
      systemImage: "rosette",
      action: .present(.account(.certificates))))

  if places.exam {
    items.append(place(.exam, route: .exam()))
  }

  if places.speaking {
    items.append(place(.speaking, route: .speaking))
  }

  if places.mindMaps {
    items.append(place(.mindMaps, route: .mindMaps()))
  }

  items += [
    SearchItem(
      id: "logbook",
      title: String(
        localized: "Weekly summary", table: "Search", comment: "Search row for the weekly summary"),
      systemImage: "book.closed",
      action: .open(.logbook)),
    place(.statistics, route: .statistics()),
    SearchItem(
      id: "courses",
      title: String(
        localized: "Explore courses", table: "Search", comment: "Search row for the catalog"),
      systemImage: "books.vertical",
      action: .open(.catalog)),
  ]

  return SearchGroup(
    id: "places",
    title: String(localized: "Go to", table: "Search", comment: "Search group of places"),
    items: items)
}

private func otherGoals(_ summary: LearnerSummary) -> SearchGroup {
  let shownID = summary.shownGoal?.id

  return SearchGroup(
    id: "goals",
    title: String(
      localized: "Your goals", table: "Search", comment: "Search group of the learner's goals"),
    items: summary.followedGoals.filter { $0.id != shownID }.map { goal in
      SearchItem(
        id: "goal-\(goal.id)",
        title: String(
          localized: "Switch to \(goal.displayName)", table: "Search",
          comment: "Search row that switches to another goal; the value is its name"),
        systemImage: "arrow.left.arrow.right",
        keywords: goal.title,
        action: .switchGoal(goal.id))
    })
}

private func explanations(_ summary: LearnerSummary) -> SearchGroup {
  SearchGroup(
    id: "explanations",
    title: String(
      localized: "Quick explanations", table: "Search",
      comment: "Search group of unfinished quick explanations"),
    items: summary.openExplanations.map { goal in
      SearchItem(
        id: "explanation-\(goal.id)", title: goal.displayName, systemImage: "lightbulb",
        action: .open(.explain(goalId: goal.id)))
    },
    isShownWithoutQuery: false)
}

private func finishedMocks(_ mocks: [ExamMockSummary]) -> SearchGroup {
  SearchGroup(
    id: "mocks",
    title: String(
      localized: "Mock exams", table: "Search", comment: "Search group of the finished mock exams"),
    items: mocks.compactMap { mock in
      mock.blockId.map { blockId in
        SearchItem(
          id: "mock-\(blockId)",
          title: String(
            localized: "Mock exam \(mock.number.formatted(.number.locale(.appLanguage)))",
            table: "Search",
            comment: "A finished mock exam in search, by its number"),
          systemImage: LearnKind.mock.systemImage, action: .open(.mock(blockId: blockId)))
      }
    },
    isShownWithoutQuery: false)
}

private func plan(_ syllabus: GoalSyllabus?) -> SearchGroup {
  guard let syllabus else {
    return SearchGroup(id: "plan", title: "", items: [])
  }

  let isLanguage = syllabus.goal.kind == "language"

  let subjects =
    syllabus.hasSubjectPages
    ? syllabus.subjects.map { subject in
      SearchItem(
        id: "subject-\(subject.key)", title: subject.name, systemImage: "square.grid.2x2",
        action: .open(.subject(subjectKey: subject.key)))
    } : []

  let chapters = syllabus.subjects.flatMap(\.chapters).compactMap { chapter -> SearchItem? in
    chapter.chapterId.map { chapterId in
      SearchItem(
        id: "chapter-\(chapterId)", title: chapter.title, systemImage: "rectangle.stack",
        action: .open(
          isLanguage ? .languageUnit(chapterId: chapterId) : .chapter(chapterId: chapterId)))
    }
  }

  return SearchGroup(
    id: "plan",
    title: String(
      localized: "Your plan", table: "Search",
      comment: "Search group of the plan's subjects and chapters"),
    items: subjects + chapters,
    isShownWithoutQuery: false)
}

/// Every settings page is also found by the word "Settings", as on main.
private func setting(
  _ id: String, _ title: String, _ systemImage: String, page: AccountPage? = nil,
  keywords: String? = nil
) -> SearchItem {
  let settings = String(
    localized: "Settings", table: "Search", comment: "Search row for the settings")

  return SearchItem(
    id: id, title: title, systemImage: systemImage,
    keywords: page == nil
      ? keywords : [settings, keywords].compactMap { $0 }.joined(separator: " "),
    action: .present(.account(page)))
}

private var settingsRow: SearchItem {
  setting(
    "settings",
    String(localized: "Settings", table: "Search", comment: "Search row for the settings"),
    "gearshape")
}

private var preferencesRow: SearchItem {
  setting(
    "preferences",
    String(
      localized: "Preferences", table: "Search",
      comment: "[app-settings] Search row for Preferences"),
    "slider.horizontal.3", page: .preferences,
    keywords: String(
      localized: "Appearance", table: "Search",
      comment: "A word people type to find Preferences in the search, never shown"))
}

private var remindersRow: SearchItem {
  setting(
    "reminders",
    String(localized: "Reminders", table: "Search", comment: "Search row for study reminders"),
    "bell", page: .reminders)
}

private func settingsGroup(isGuest: Bool) -> SearchGroup {
  var items = [
    settingsRow,
    preferencesRow,
    remindersRow,
    setting(
      "memory",
      String(localized: "Memory", table: "Search", comment: "Search row for what Zoonk remembers"),
      "brain", page: .memory),
    SearchItem(
      id: "subscription",
      title: String(
        localized: "Subscription", table: "Search", comment: "Search row for Zoonk Plus"),
      systemImage: "sparkles",
      action: .present(.subscription)),
  ]

  if !isGuest {
    items.insert(
      setting(
        "profile",
        String(localized: "Profile", table: "Search", comment: "Search row for the profile"),
        "person", page: .profile),
      at: 1)
  }

  return SearchGroup(
    id: "settings",
    title: String(localized: "My account", table: "Search", comment: "Search group of settings"),
    items: items,
    isShownWithoutQuery: false)
}

private func helpGroup(showsAccount: Bool, searching: Bool) -> SearchGroup {
  let feedback = SearchItem(
    id: "feedback",
    title: String(
      localized: "Send feedback", table: "Search", comment: "Search row that opens feedback"),
    systemImage: "bubble.left",
    keywords: String(
      localized: "bug, problem, report, idea, suggestion, feature request, contact",
      table: "Search",
      comment:
        "Words people type to find Send feedback in the search, never shown. Keep “bug” and add the words people use in this language."
    ),
    action: .feedback)
  // Found by name: a phone has no keys to list, so it isn't offered before the learner types.
  let shortcuts =
    searching
    ? [
      SearchItem(
        id: "shortcuts",
        title: String(
          localized: "Keyboard shortcuts", table: "Search",
          comment: "Search row that opens the list of keyboard shortcuts"),
        systemImage: "keyboard",
        keywords: String(
          localized: "keys, hotkeys, keyboard", table: "Search",
          comment:
            "Words people type to find Keyboard shortcuts in the search, never shown. Add the words people use in this language."
        ),
        action: .present(.keyboardShortcuts))
    ] : []
  let help = String(localized: "Help", table: "Search", comment: "[support] Search group of help")
  guard showsAccount else {
    return SearchGroup(id: "help", title: help, items: [feedback] + shortcuts)
  }

  return SearchGroup(
    id: "help", title: "Zoonk",
    items: [
      SearchItem(
        id: "blog",
        title: String(
          localized: "Blog", table: "Feedback", comment: "Zoonk's blog, in the Follow Zoonk list"),
        systemImage: "newspaper", action: .blog),
      feedback,
      SearchItem(
        id: "support", title: help, systemImage: "questionmark.circle",
        action: .present(.feedback(screen: "support"))),
    ] + shortcuts)
}

/// Main's visitor pages: the settings a visitor has are found by name.
private func visitorPages(searching: Bool) -> SearchGroup {
  let settings =
    searching
    ? [
      settingsRow,
      preferencesRow,
      remindersRow,
      setting(
        "language",
        String(
          localized: "Language", table: "Search",
          comment: "[language-label] Search row for the app language, on the Preferences page"),
        "character.bubble", page: .preferences),
    ] : []

  return SearchGroup(
    id: "places",
    title: String(localized: "Go to", table: "Search", comment: "Search group of places"),
    items: [
      SearchItem(
        id: "courses",
        title: String(
          localized: "Explore courses", table: "Search", comment: "Search row for the catalog"),
        systemImage: "books.vertical",
        action: .open(.catalog)),
      SearchItem(
        id: "start",
        title: String(
          localized: "Start a goal", table: "Search", comment: "Search row to start a goal"),
        systemImage: "target",
        action: .open(.startGoal())),
    ] + settings + [
      SearchItem(
        id: "pricing",
        title: String(
          localized: "Pricing", table: "Search",
          comment: "Search row for someone not logged in that opens the plans and their prices"),
        systemImage: "tag",
        action: .present(.subscription)),
      SearchItem(
        id: "login",
        title: String(localized: "Log in", table: "Search", comment: "Search row to log in"),
        systemImage: "person.crop.circle",
        action: .present(.signIn)),
    ])
}

private func tab(_ tab: AppTab) -> SearchItem {
  SearchItem(
    id: "\(tab)", title: String(localized: tab.title), systemImage: tab.systemImage,
    action: .select(tab))
}

private func place(_ tab: AppTab, route: AppRoute) -> SearchItem {
  SearchItem(
    id: "\(tab)", title: String(localized: tab.title), systemImage: tab.systemImage,
    action: .open(route))
}

private func canAskBuddy(_ summary: LearnerSummary) -> Bool {
  !summary.identity.isAnonymous && !summary.followedGoals.isEmpty
}

private func buddyName(_ summary: LearnerSummary) -> String {
  summary.buddyDisplayName
}
