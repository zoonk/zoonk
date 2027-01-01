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
      if let shown = day.value, sessions.current?.who.isYoung == true,
        !shown.day.isLanguageAlone(in: shown.languages)
      {
        YoungDay(shown: shown, opener: opener)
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

/// What day it is at their school. A day kept for an opening with no signal may be yesterday's, whose
/// "tomorrow" is today.
@MainActor
func schoolToday(
  _ read: String, _ dependencies: SchoolDependencies
) -> String {
  let known = dependencies.sessions.here.school.flatMap {
    SchoolDays(at: dependencies.clock.now, zones: [$0.id: $0.timeZone]).today(at: $0.id)
  }
  return max(read, known ?? read)
}

private struct StudentDay: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions

  let opener: ItemOpener
  let languageChange: OneChange
  let day: StudentToday

  var body: some View {
    let who = sessions.current?.who
    let isTeen = who?.isTeen == true

    StudentNow(
      day: day.day, events: day.events, languages: day.languages,
      today: schoolToday(day.today, dependencies), opener: opener, languageChange: languageChange
    ) {
      // A buddy is there to do lessons with.
      if sessions.here.school?.hasLessons != false, who?.buddy == nil, !isTeen { pickBuddy }
    }

    if let share = day.goal?.value1.share {
      ClassGoalLine(share: share, hasBuddies: !isTeen, isQuiet: true)
    }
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
}

enum NothingLeft {
  static var words: String {
    String(
      localized: "All done", table: "Today",
      comment: "On a student's Today when nothing is left to do.")
  }
}

/// As wide as a phone's band lets them be, and as a card's picture.
struct TeamArt: View {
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

  let shown: StudentToday
  let opener: ItemOpener

  private var things: [Thing] {
    let (day, languages) = (shown.day, shown.languages)
    let items =
      [day.top?.value1].compactMap(\.self) + (day.catchUp ?? []).flatMap(\.items) + day.due
      + day.next + day.replies + day.tests
    let all =
      items.map {
        Thing(
          id: $0.key, art: $0.hasWords ? .kind(.message) : .item($0, languages: languages),
          title: $0.title, item: $0.isOpen ? $0 : nil)
      }
      + shown.events.map {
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
