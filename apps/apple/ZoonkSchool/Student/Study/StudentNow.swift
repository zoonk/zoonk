import SwiftUI
import ZoonkSchoolsAPI

extension SchoolSchemas.StudentDay {
  /// A language goes at its own pace, so it's what's now whenever nothing of the class's is.
  func languageNow(in languages: [String]) -> OwnLanguage? {
    guard top == nil, let first = speaking.first else { return nil }
    return OwnLanguage(
      classSubjectID: first.subject.id, courseID: first.courseId,
      name: SchoolSubject.name(first.subject.name.additionalProperties, in: languages))
  }

  /// A language's page opens on its practice, which is nowhere else, and what's due is the first card
  /// after it.
  var withPracticeFirst: Self {
    guard let first = top?.value1, !speaking.isEmpty else { return self }
    var day = self
    day.top = nil
    if first.kind == .test {
      day.tests.insert(first, at: 0)
    } else {
      day.due.insert(first, at: 0)
    }
    return day
  }

  /// For a child who doesn't read yet, whose own page of pictures has no place for it.
  func isLanguageAlone(in languages: [String]) -> Bool {
    languageNow(in: languages) != nil && catchUp == nil
  }

  fileprivate var now: StudentItem? {
    top?.value1 ?? (speaking.isEmpty ? next.first : nil)
  }

  /// The days they weren't here, as their names.
  fileprivate var daysMissed: String? {
    catchUp?.map { PlanDate.weekdayName($0.day) }.joined(separator: ", ")
  }
}

/// What's now as the cover and what's after it as cards: on their Today, and in one subject.
struct StudentNow<First: View, After: View>: View {
  /// Three cards, and the fourth says how many more there are.
  private static var most: Int { 3 }

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions
  @State private var showsAll = false

  let day: SchoolSchemas.StudentDay
  let events: [StudentToday.EventsPayloadPayload]
  let languages: [String]
  let today: String
  /// Before anything was given or done, nothing is finished either.
  let hasBegun: Bool
  /// Its name is the page's own.
  let isSubject: Bool
  let opener: ItemOpener
  let languageChange: OneChange
  /// Before every other card.
  let first: First
  /// The page's own doors, after what there is to do.
  let after: After

  init(
    day: SchoolSchemas.StudentDay, events: [StudentToday.EventsPayloadPayload] = [],
    languages: [String], today: String, hasBegun: Bool = true, isSubject: Bool = false,
    opener: ItemOpener, languageChange: OneChange,
    @ViewBuilder first: () -> First = { EmptyView() },
    @ViewBuilder after: () -> After = { EmptyView() }
  ) {
    self.day = day
    self.events = events
    self.languages = languages
    self.today = today
    self.hasBegun = hasBegun
    self.isSubject = isSubject
    self.opener = opener
    self.languageChange = languageChange
    self.first = first()
    self.after = after()
  }

  /// Without lessons there's nothing to do here, only days to know about.
  private var hasLessons: Bool { sessions.here.school?.hasLessons != false }

  var body: some View {
    let cards = cards

    if hasCover(hasCards: !cards.isEmpty) {
      Section {
        CoverShelf { cover }
          .listBlock()
      }
    }

    Section {
      VStack(alignment: .leading, spacing: 8) {
        // One over the limit fits where "1 more" would be.
        let isCut = !showsAll && cards.count > Self.most + 1
        Doors {
          first
          ForEach(isCut ? Array(cards.prefix(Self.most)) : cards) { $0.door }
          if isCut { MoreDoor(count: cards.count - Self.most) { showsAll = true } }
          after
        }
        if opener.failed, day.now.map(opener.hasFailed) != true { NotSavedLine() }
      }
      .listBlock()
    }
  }

  private func hasCover(hasCards: Bool) -> Bool {
    if day.now != nil || !day.speaking.isEmpty || day.catchUp != nil { return true }
    return hasBegun && (hasLessons || !hasCards)
  }

  @ViewBuilder private var cover: some View {
    if let now = day.now {
      SchoolCover(
        .item(now, languages: languages), title: now.title,
        line: [
          isSubject
            ? nil : SchoolSubject.name(now.subject.name.additionalProperties, in: languages),
          dueLine(now),
        ].compactMap(\.self).joinedFacts(),
        failure: opener.hasFailed(now) ? NotSavedLine.words : nil
      ) {
        StartButton(item: now, opener: opener).buttonStyle(.mainAction)
      } chip: {
        if let path = now.path { PathDots(done: path.done, of: path.of) }
      }
      // Its first screen is there before it's pressed.
      .task(id: now.key) { await dependencies.student.prepare(now) }
    } else if let language = day.languageNow(in: languages) {
      LanguageCover(language: language, showsName: !isSubject, change: languageChange)
    } else if let days = day.daysMissed {
      SchoolCover(.kind(.missed), title: String(localized: CatchUpPage.title), line: days) {
        Button {
          router.open(CatchUpPage())
        } label: {
          Text("Open", tableName: "Today", comment: "[open-action] Opens what waits for someone.")
        }
        .buttonStyle(.mainAction)
      }
    } else if hasLessons {
      SchoolCover(
        sessions.current?.who.isTeen == true
          ? .kind(.goal) : .drawing { AnyView(TeamArt(side: $0)) },
        title: NothingLeft.words)
    } else {
      SchoolCover(
        .kind(.nothing),
        title: String(
          localized: "Nothing coming up", table: "Today",
          comment: "On a student's Today when no test or school event is near."))
    }
  }

  // MARK: What's after it

  private struct Card: Identifiable {
    let id: String
    let door: AnyView

    init(_ id: String, _ door: some View) {
      self.id = id
      self.door = AnyView(door)
    }
  }

  private var cards: [Card] {
    var cards: [Card] = []
    let hasLanguage = day.languageNow(in: languages) != nil

    if let days = day.daysMissed, day.now != nil || hasLanguage {
      cards.append(
        Card(
          "missed",
          Door(String(localized: CatchUpPage.title), kind: .missed, line: days) {
            router.open(CatchUpPage())
          }))
    }
    cards += day.replies.map { card($0, line: Self.checked) }
    cards += day.due.map {
      card($0, line: dueLine($0))
    }
    cards += day.tests.map { card($0, line: testLine($0)) }
    cards += events.map { event in
      Card(
        "event \(event.day) \(event.title)",
        Door(
          event.title, kind: .plan, line: SchoolDay.near(event.day, today: today), open: nil))
    }
    cards += day.speaking.dropFirst(hasLanguage ? 1 : 0).map { speaking in
      let name = SchoolSubject.name(speaking.subject.name.additionalProperties, in: languages)
      return Card(
        "language \(speaking.subject.id)",
        Door(name, art: .own(speaking.subject, languages: languages)) {
          router.open(SubjectPage(classSubjectID: speaking.subject.id, name: name))
        })
    }
    cards += day.next.filter { $0.key != day.now?.key }.map { card($0) }

    return cards
  }

  private func card(_ item: StudentItem, line: String? = nil) -> Card {
    Card(
      item.key,
      ItemDoor(item: item, languages: languages, opener: opener, line: line))
  }

  private func testLine(_ item: StudentItem) -> String? {
    if item.isAgain {
      return String(
        localized: "Try again", table: "Today",
        comment: "Takes a test they already handed in once more.")
    }
    if item.isMissed {
      return String(
        localized: "With your teacher", table: "Today",
        comment: "A test a student missed, which only their teacher can give them.")
    }
    guard let last = item.dueOn, last >= today else { return nil }
    return SchoolDay.test(
      SchoolDay.inLine(last, today: today), on: last, opensOn: item.opensOn, today: today
    ).labelCased(.appLanguage)
  }

  private static var checked: String {
    String(
      localized: "Your teacher checked it", table: "Today",
      comment: "On a student's Today, under work of theirs that came back from their teacher.")
  }

  /// A day that passed isn't shown: something late is simply next.
  private func dueLine(_ item: StudentItem) -> String? {
    // A path has no day. It says what comes next on it.
    if item.path != nil {
      return item.kind == .practice ? StopKind.practice.words : StopKind.lesson.words
    }
    if item.hasWords { return Self.checked }
    // A test is on its days, and anything else is done by its own.
    if item.kind == .test { return testLine(item) }
    return item.dueOn.flatMap { $0 >= today ? SchoolDay.by($0, today: today) : nil }
  }
}
