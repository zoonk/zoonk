import SwiftUI
import ZoonkSchoolsAPI

/// A student's Today. One who doesn't read yet sees pictures, and everybody else what's now, what's
/// next as cards and how far their class is, with nothing about what they owe.
struct StudentDayPage: View {
  /// The page's own, since its rows leave as they're scrolled.
  @State private var opener = ItemOpener()
  @State private var languageChange = OneChange()
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  let day: Resource<StudentToday>

  var body: some View {
    Group {
      if let shown = day.value, sessions.current?.who.isYoung == true, !shown.isLanguageAlone {
        YoungDay(day: shown, opener: opener)
          .loads(day)
          .barTitleAfterHero(String(localized: SchoolPlace.today.title))
      } else {
        DayPage(day) { StudentDay(opener: opener, languageChange: languageChange, day: $0) }
      }
    }
    .onVisitEnd {
      opener.leave()
      languageChange.leave()
    }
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

  /// A language goes at its own pace, so it's what's now whenever nothing of the class's is.
  fileprivate var languageNow: OwnLanguage? {
    guard top == nil, let first = speaking.first else { return nil }
    return OwnLanguage(
      classSubjectID: first.subject.id, courseID: first.courseId,
      name: SchoolSubject.name(first.subject.name.additionalProperties, in: languages))
  }

  /// For a child who doesn't read yet, whose own page of pictures has no place for it.
  fileprivate var isLanguageAlone: Bool { languageNow != nil && catchUp == nil }

  fileprivate var now: StudentItem? {
    top?.value1 ?? (languageNow == nil ? next.first : nil)
  }

  /// The days they weren't here, as their names.
  fileprivate var daysMissed: String? {
    catchUp?.map { PlanDate.weekdayName($0.day) }.joined(separator: ", ")
  }
}

private struct StudentDay: View {
  /// Three cards, and the fourth says how many more there are.
  private static let most = 3

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions
  @State private var showsAll = false

  let opener: ItemOpener
  let languageChange: OneChange
  let day: StudentToday

  private var who: SchoolPerson? { sessions.current?.who }
  private var isTeen: Bool { who?.isTeen == true }
  private var today: String {
    day.today(at: dependencies.clock.now, in: sessions.here.school)
  }

  /// Without lessons there's nothing to do here, only days to know about.
  private var hasLessons: Bool { sessions.here.school?.hasLessons != false }

  var body: some View {
    let cards = cards

    Section {
      CoverShelf { cover(hasCards: !cards.isEmpty) }
        .listBlock()
    }

    if !cards.isEmpty {
      Section {
        VStack(alignment: .leading, spacing: 8) {
          // One over the limit fits where "1 more" would be.
          let isCut = !showsAll && cards.count > Self.most + 1
          Doors {
            ForEach(isCut ? Array(cards.prefix(Self.most)) : cards) { $0.door }
            if isCut { more(cards.count - Self.most) }
          }
          if opener.failed, day.now.map(opener.hasFailed) != true { NotSavedLine() }
        }
        .listBlock()
      }
    }

    if let share = day.goal?.value1.share {
      ClassGoalLine(share: share, hasBuddies: !isTeen, isQuiet: true)
    }
  }

  @ViewBuilder private func cover(hasCards: Bool) -> some View {
    if let now = day.now {
      SchoolCover(
        .item(now, languages: day.languages), title: now.title,
        line: [
          SchoolSubject.name(now.subject.name.additionalProperties, in: day.languages), dueDay(now),
        ].compactMap(\.self).joinedFacts(),
        failure: opener.hasFailed(now) ? NotSavedLine.words : nil
      ) {
        StartButton(item: now, opener: opener).buttonStyle(.mainAction)
      }
      // Its first screen is there before it's pressed.
      .task(id: now.key) { await dependencies.student.prepare(now) }
    } else if let language = day.languageNow {
      LanguageCover(language: language, change: languageChange)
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
        isTeen ? .kind(.goal) : .drawing { AnyView(TeamArt(side: $0)) },
        title: NothingLeft.words)
    } else if !hasCards {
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
    let wrote = String(localized: "Your teacher wrote", table: "Today")

    if hasLessons, who?.buddy == nil, !isTeen { cards.append(Card("buddy", pickBuddy)) }
    if let days = day.daysMissed, day.now != nil || day.languageNow != nil {
      cards.append(
        Card(
          "missed",
          Door(String(localized: CatchUpPage.title), kind: .missed, line: days) {
            router.open(CatchUpPage())
          }))
    }
    cards += day.replies.map { card($0, kind: .message, line: wrote) }
    cards += day.due.map {
      card($0, kind: $0.hasWords ? .message : nil, line: $0.hasWords ? wrote : dueDay($0))
    }
    cards += day.tests.map { card($0, line: testLine($0)) }
    cards += day.events.map { event in
      Card(
        "event \(event.day) \(event.title)",
        Door(
          event.title, kind: .plan, line: SchoolDay.near(event.day, today: today), open: nil))
    }
    cards += day.speaking.dropFirst(day.languageNow == nil ? 0 : 1).map { speaking in
      let name = SchoolSubject.name(
        speaking.subject.name.additionalProperties, in: day.languages)
      return Card(
        "language \(speaking.subject.id)",
        Door(name, art: .own(speaking.subject, languages: day.languages)) {
          router.open(SubjectPage(classSubjectID: speaking.subject.id, name: name))
        })
    }
    cards += day.next.filter { $0.key != day.now?.key }.map { card($0) }

    return cards
  }

  private func card(_ item: StudentItem, kind: PictureKind? = nil, line: String? = nil) -> Card {
    Card(
      item.key,
      ItemDoor(item: item, languages: day.languages, opener: opener, kind: kind, line: line))
  }

  private var pickBuddy: some View {
    Door(
      String(localized: "Choose your buddy", table: "Study"),
      art: .drawing { side in
        AnyView(
          HStack(alignment: .bottom, spacing: -2) {
            ForEach(buddyKinds.prefix(3), id: \.self) {
              BuddyFigure(look: .atSchool($0), height: side * 0.5)
            }
          }
          .fixedSize())
      }
    ) {
      router.show(sheet: BuddySheet())
    }
  }

  private func more(_ count: Int) -> some View {
    Door(
      String(
        localized: "waitingMore", defaultValue: "\(count) more", table: "Look",
        comment:
          "[button] Opens the list of everything that waits for somebody, past the first ones."),
      art: .drawing { side in
        AnyView(
          Image(systemName: "ellipsis")
            .resizable().scaledToFit()
            .foregroundStyle(.mutedForeground)
            .frame(width: side * 0.25)
            .frame(width: side * 0.6, height: side * 0.6)
            .background(Color(.background), in: .circle))
      }
    ) {
      showsAll = true
    }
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
    return dueDay(item)
  }

  /// A day that passed isn't shown: something late is simply next.
  private func dueDay(_ item: StudentItem) -> String? {
    guard let last = item.dueOn, last >= today else { return nil }
    return SchoolDay.test(
      SchoolDay.inLine(last, today: today), on: last, opensOn: item.opensOn, today: today
    ).labelCased(.appLanguage)
  }
}

enum NothingLeft {
  static var words: String {
    String(
      localized: "All done", table: "Today",
      comment: "On a student's Today when nothing is left to do.")
  }
}

/// As wide as a phone's band lets them be, and as a card's picture.
private struct TeamArt: View {
  @Environment(\.isCoverCard) private var isCard

  let side: CGFloat

  var body: some View { ClassTeam(height: side * (isCard ? 0.4 : 0.8)) }
}

/// A whole class as its four characters, glad to be at the flag.
struct ClassTeam: View {
  let height: CGFloat

  var body: some View {
    HStack(alignment: .bottom, spacing: -height * 0.08) {
      ForEach(ClassGoalLine.team, id: \.self) {
        BuddyFigure(look: .atSchool($0), height: height, expression: .cheer)
      }
    }
    .fixedSize()
    .accessibilityHidden(true)
  }
}

// MARK: - For a child who doesn't read yet

/// One picture and its play button, and the next ones small. A press on a small one says its name
/// and makes it the big one, so nothing starts by surprise.
private struct YoungDay: View {
  private struct Thing: Identifiable {
    let id: String
    let art: Art
    let title: String
    /// Nil is only to know about.
    let item: StudentItem?
  }

  /// As many as a small hand finds under the big one.
  private static let most = 4

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(\.horizontalSizeClass) private var sizeClass
  @State private var pickedID: String?
  @State private var aloud = Aloud()
  @State private var height: CGFloat = 0

  let day: StudentToday
  let opener: ItemOpener

  private var things: [Thing] {
    let items =
      [day.top?.value1].compactMap(\.self) + (day.catchUp ?? []).flatMap(\.items) + day.due
      + day.next + day.replies + day.tests
    let all =
      items.map {
        Thing(
          id: $0.key, art: $0.hasWords ? .kind(.message) : .item($0, languages: day.languages),
          title: $0.title, item: $0.isOpen ? $0 : nil)
      }
      + day.events.map {
        Thing(id: "event \($0.day) \($0.title)", art: .kind(.plan), title: $0.title, item: nil)
      }
    return Array(all.prefix(Self.most))
  }

  var body: some View {
    let things = things
    let current = things.first { $0.id == pickedID } ?? things.first

    ScrollView {
      VStack(spacing: 32) {
        if let current {
          let beside =
            sizeClass == .regular
            ? AnyLayout(HStackLayout(spacing: 48)) : AnyLayout(VStackLayout(spacing: 28))
          beside {
            big(current.title) { ArtView(art: current.art, side: $0 * 0.6) }
            if let item = current.item { play(item) }
          }
          small(things.filter { $0.id != current.id })
        } else {
          big(NothingLeft.words) { side in
            HStack(alignment: .bottom, spacing: 0) {
              ClassTeam(height: side * 0.22)
              StickerImage(name: PictureKind.goal.sticker).frame(width: side * 0.25)
            }
          }
        }
      }
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity)
      .taskColumn()
    }
    .scrollBounceBehavior(.basedOnSize)
    .background(Color(.background))
    .onGeometryChange(for: CGFloat.self, of: \.size.height) { height = $0 }
    .onDisappear { aloud.stop() }
  }

  /// Whatever the phone's height, the play button under it is in sight.
  private func big(_ words: String, @ViewBuilder picture: (CGFloat) -> some View) -> some View {
    let side = min(480, max(200, height * 0.52))
    return picture(side)
      .frame(maxWidth: side)
      .frame(height: side)
      .frame(maxWidth: side)
      .background(Color.success.opacity(0.14), in: .rect(cornerRadius: 40, style: .continuous))
      .overlay(alignment: .topTrailing) {
        ReadAloudButton(language: Locale.appLanguage.identifier, lines: [words]).padding(16)
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Text(verbatim: words))
  }

  private func play(_ item: StudentItem) -> some View {
    Button {
      guard !opener.isOpening(item) else { return }
      aloud.stop()
      opener.open(item, in: dependencies.student, router)
    } label: {
      Image(systemName: "play.fill")
        .resizable().scaledToFit()
        .frame(width: 40, height: 40)
        .offset(x: 3)
        .coveredBySpinner(opener.isOpening(item))
        .foregroundStyle(Color(.background))
        .frame(width: 96, height: 96)
        .background(Color(.foreground), in: .circle)
    }
    .buttonStyle(.press)
    .accessibilityLabel(StartLabel.words)
    .overlay(alignment: .bottom) {
      if opener.hasFailed(item) { NotSavedLine().fixedSize().offset(y: 32) }
    }
    .task(id: item.key) { await dependencies.student.prepare(item) }
  }

  private func small(_ things: [Thing]) -> some View {
    HStack(spacing: 16) {
      ForEach(things) { thing in
        Button {
          pickedID = thing.id
          aloud.read([thing.title], language: Locale.appLanguage.identifier)
        } label: {
          let side: CGFloat = sizeClass == .regular ? 112 : 80
          ArtView(art: thing.art, side: side * 0.6)
            .frame(width: side, height: side)
            .background(Color.muted.opacity(0.7), in: .rect(cornerRadius: 20, style: .continuous))
        }
        .buttonStyle(.press)
        .accessibilityLabel(Text(verbatim: thing.title))
      }
    }
  }
}
