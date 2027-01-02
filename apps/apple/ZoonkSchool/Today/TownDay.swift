import SwiftUI
import ZoonkSchoolsAPI

typealias TownSchool = ZoonkSchoolsAPI.Components.Schemas.TownSchool
typealias TownTest = ZoonkSchoolsAPI.Components.Schemas.TownTest
typealias StudentsHere = ZoonkSchoolsAPI.Components.Schemas.StudentsHere
private typealias KeyToCheck = ZoonkSchoolsAPI.Components.Schemas.KeyToCheck

/// A town office's day: the one school to call and why, the tests it gives and what else waits, then
/// every school.
struct TownDay: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(\.openURL) private var openURL

  let read: Resource<TownToday>

  var body: some View {
    if let day = read.value {
      let needy = day.needy(at: dependencies.clock.now)

      Section {
        SchoolShelf(
          things: day.things(needy.dropFirst(), router, openURL),
          openAll: { router.open(TownWaitingPage()) }
        ) {
          if let first = needy.first {
            SchoolToCall(school: first.school, need: first.need)
          } else {
            SchoolCover(
              .kind(.nothing),
              title: day.schools.contains { $0.here != nil }
                ? String(
                  localized: "Every school is fine", table: "Today",
                  comment: "A town's office: every school took attendance and none needs a call.")
                : String(localized: "No classes today", table: "Today"), ground: .next)
          }
        }
        .listBlock()
      }

      if !day.schools.isEmpty { TownSchoolCards(schools: day.schools) }
    } else if read.lastReadFailed {
      Section { PartNotRead(read: read).listBlock() }
    }
  }
}

extension Art {
  /// A school's mark where a picture goes.
  static func crest(name: String, color: String?, url: String?) -> Art {
    .drawing { side in
      // A mark grows with the words, and here it has a picture's size already.
      AnyView(
        SchoolCrest(name: name, color: color, url: url.flatMap(URL.init), size: side * 0.86)
          .dynamicTypeSize(.large))
    }
  }

  fileprivate static func crest(_ school: TownSchool) -> Art {
    crest(name: school.name, color: school.color, url: school.crestUrl)
  }
}

extension TownToday {
  /// A school that's open and hasn't said who's there comes before one that hasn't begun.
  fileprivate func needy(at now: Date) -> [(school: TownSchool, need: SchoolNeed)] {
    let all = schools.compactMap { school in school.need(at: now).map { (school: school, need: $0) }
    }
    return all.filter { $0.school.start == .ready } + all.filter { $0.school.start != .ready }
  }
}

/// The school that needs a call before the others, with who runs it where the town has their number.
private struct SchoolToCall: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(\.openURL) private var openURL

  let school: TownSchool
  let need: SchoolNeed

  var body: some View {
    let read = dependencies.today.townSchools[school.id]
    let leader = read.value?.leaders?.first { $0.phone != nil }

    SchoolCover(
      .crest(school), title: school.name,
      line: [need.words, leader?.phoneShown].compactMap(\.self).joinedFacts(), ground: .needed
    ) {
      Button {
        if let phone = leader?.phone,
          let url = URL(string: "tel:\(phone.filter { !$0.isWhitespace })")
        {
          openURL(url)
        } else {
          router.open(TownSchoolPage(schoolID: school.id, name: school.name))
        }
      } label: {
        if let leader {
          Text(
            "Call \(leader.name)", tableName: "Today",
            comment: "[phone] Opens the phone's own dialer on a principal's number.")
        } else {
          Text(
            "See the school", tableName: "Today",
            comment: "[button] Opens one school of a town, for the town's office.")
        }
      }
      .buttonStyle(.mainAction)
    }
    .loads(read, refreshable: false)
  }
}

/// A town's schools under its day, each with how many are here as a line that fills.
private struct TownSchoolCards: View {
  /// A town of more has the rest one press away, on the page that finds one by name.
  private static let most = 12

  @Environment(SchoolRouter.self) private var router

  let schools: [TownSchool]

  private let chevron = Text(Image(systemName: "chevron.forward"))
    .foregroundStyle(.mutedForeground)
    .accessibilityLabel(Text(verbatim: ""))

  var body: some View {
    let said = schools.compactMap(\.here?.value1)

    Section {
      Doors {
        ForEach(schools.prefix(Self.most), id: \.id) { school in
          let here = school.here?.value1

          Button {
            router.open(TownSchoolPage(schoolID: school.id, name: school.name))
          } label: {
            PictureCard(name: school.name, isSmall: true) { side in
              SchoolCrest(
                name: school.name, color: school.color, url: school.crestUrl.flatMap(URL.init),
                size: side * 0.8)
            } corner: {
              EmptyView()
            } foot: {
              Meter(value: Double(here?.here ?? 0), total: Double(max(here?.of ?? 1, 1)))
                .frame(width: 64)
                .accessibilityHidden(true)
            }
          }
          .buttonStyle(.press)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(Text(verbatim: school.name))
          .accessibilityValue(
            school.hereWords.map { Text(verbatim: $0) }
              ?? Text(
                "No attendance yet", tableName: "Today",
                comment: "Classes whose attendance nobody took yet.")
          )
          .accessibilityAddTraits(.isButton)
        }
      }
      .listBlock()
    } header: {
      Button {
        router.open(TownSchoolsPage())
      } label: {
        SectionTitle(Text("\(Text("Schools", tableName: "Today")) \(chevron)")) {
          if !said.isEmpty {
            Text(
              verbatim: hereWords(
                said.reduce(0) { $0 + $1.here }, of: said.reduce(0) { $0 + $1.of },
                isSoFar: schools.contains(where: \.isSoFar)))
          }
        }
      }
      .buttonStyle(.plain)
    }
  }
}

extension TownToday {
  /// Answer keys and tests, then the schools that need their office.
  @MainActor
  fileprivate func things(
    _ needy: some Collection<(school: TownSchool, need: SchoolNeed)>, _ router: SchoolRouter,
    _ openURL: OpenURLAction
  ) -> [WaitingThing] {
    let keys = keysToCheck.map { key in
      WaitingThing(
        id: key.roundTestId, art: .kind(.loginCode),
        title: String(
          localized: "Answer key to check", table: "Today",
          comment:
            "To whoever made a test: a teacher says the answer key of one of its questions is wrong."
        ), line: key.about, isOnWeb: true
      ) {
        openURL(WebAddress.school("results/rounds/\(key.roundId)/\(key.roundTestId)"))
      }
    }
    let given = tests.map { test in
      WaitingThing(
        id: test.roundId, art: .kind(.test), title: test.title, line: test.classesDone,
        isOnWeb: true
      ) { openURL(WebAddress.school("results/rounds/\(test.roundId)")) }
    }
    return keys + given
      + needy.map { school, need in
        WaitingThing(
          id: school.id, art: .crest(school), title: school.name, line: need.words
        ) { router.open(TownSchoolPage(schoolID: school.id, name: school.name)) }
      }
  }
}

/// All that waits for a town's office, in the order of its day.
private struct TownWaitingPage: SchoolPage {
  var failureScreen: FailureScreen { .today }
  var screen: some View { TownWaitingScreen() }
}

private struct TownWaitingScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(\.openURL) private var openURL

  var body: some View {
    let read = dependencies.today.town

    WaitingList(
      things: read.value.map { day in
        day.things(day.needy(at: dependencies.clock.now), router, openURL)
      }
    )
    .loads(read)
  }
}

/// Every school of a town, to find one by name or those that need its office.
private struct TownSchoolsPage: SchoolPage {
  var failureScreen: FailureScreen { .today }
  var screen: some View { TownSchoolsScreen() }
}

private struct TownSchoolsScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  var body: some View {
    let read = dependencies.today.town
    let title = String(localized: "Schools", table: "Today")

    Group {
      switch read.state {
      case .loaded(let day):
        ZoonkList {
          Section { PageHeader(title) }
          TownSchools(schools: day.schools)
        }
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(title)
    .loads(read)
  }
}

private struct TownSchools: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let schools: [TownSchool]

  var body: some View {
    let now = dependencies.clock.now

    Section {
      DayList(
        items: schools, id: \.id,
        words: DayListWords(
          find: Text("School name", tableName: "Today"),
          needs: {
            Text(
              "\($0) schools to look at", tableName: "Today",
              comment: "Shows only the schools that need something from their town's office.")
          },
          nothing: Text("No school by that name", tableName: "Today")),
        name: \.name, hasNeed: { $0.need(at: now) != nil }
      ) { school in
        RowLink(value: AnySchoolPage(TownSchoolPage(schoolID: school.id, name: school.name))) {
          TownSchoolRow(school: school, need: school.need(at: now))
        }
      }
    }
  }
}

/// How many came, at the end of a school's or a class's row, with a bar beside it where there's room.
struct CameToday: View {
  @Environment(\.horizontalSizeClass) private var width

  let came: StudentsHere

  var body: some View {
    HStack(spacing: 16) {
      if width == .regular {
        Meter(value: Double(came.here), total: Double(max(came.of, 1)))
          .frame(width: 192)
          .accessibilityHidden(true)
      }
      DayDetail(words: came.words)
        .frame(minWidth: width == .regular ? 80 : nil, alignment: .trailing)
    }
  }
}

private struct TownSchoolRow: View {
  let school: TownSchool
  let need: SchoolNeed?

  /// How many study there, or how many of them were counted while only some classes took attendance.
  private var studied: String {
    guard let of = school.here?.value1.of, let all = school.students, of < all else {
      return students(school.students)
    }

    return String(
      localized: "\(of) of \(all) students counted so far", table: "Today",
      comment:
        "On a school of a town, while only some of its classes took attendance: how many of its students they have."
    )
  }

  var body: some View {
    ListRow(
      school.name,
      // What it needs its office for takes the place of how many study there.
      description: need.map { needLine($0.words) }
        ?? (school.start == .ready ? Text(verbatim: studied) : nil)
    ) {
      SchoolCrest(
        name: school.name, color: school.color, url: school.crestUrl.flatMap(URL.init), size: 32)
    } trailing: {
      if let came = school.here?.value1 { CameToday(came: came) }
    }
  }
}

/// How many students, and never a number for a handful of them.
func students(_ count: Int?) -> String {
  count.map { String(localized: "\($0) students", table: "Teacher") }
    ?? String(localized: "Fewer than 5 students", table: "Today")
}

/// Something only the town's office can move, with the mark every such thing has.
func needLine(_ words: String) -> Text {
  let mark = Text(Image(systemName: "exclamationmark.circle"))
    .foregroundStyle(Color(.warning))
    .accessibilityLabel(Text(verbatim: ""))
  return Text("\(mark) \(Text(verbatim: words).foregroundStyle(Color(.foreground)))")
}

/// The one thing a school needs its town's office for now, the one that holds back the others first.
enum SchoolNeed: Hashable {
  case nobodyIn, noStudents, attendance
  case test(String)

  var words: String {
    switch self {
    case .nobodyIn:
      String(
        localized: "Nobody signed in yet", table: "Today",
        comment: "[school-need] Nobody who works at this school ever signed in.")
    case .noStudents:
      String(
        localized: "No students yet", table: "Today",
        comment: "[school-need] A school that brought no list of its students yet.")
    case .attendance: String(localized: "Attendance not taken", table: "Today")
    case .test(let title):
      String(
        localized: "Hasn’t given “\(title)”", table: "Today",
        comment:
          "[school-need] None of a school's classes began a test its town gave them. The title is the town's own."
      )
    }
  }
}

extension TownSchool {
  func need(at now: Date) -> SchoolNeed? {
    switch start {
    case .nobodyIn: .nobodyIn
    case .noStudents: .noStudents
    case .ready, .unrecognized:
      if let lateAt, lateAt <= now { .attendance } else { testToGive.map(SchoolNeed.test) }
    }
  }
}

/// "61 of 64 here", and "so far" while some class hasn't taken its attendance.
func hereWords(_ here: Int, of: Int, isSoFar: Bool) -> String {
  !isSoFar
    ? String(
      localized: "\(here) of \(of) here", table: "Look",
      comment: "How many students are here, of how many in the class. Opens attendance.")
    : String(
      localized: "\(here) of \(of) here so far", table: "Look",
      comment:
        "How many students are at school today, of those counted, while some classes took no attendance yet."
    )
}

/// Whether some class of a school that has classes today hasn't said who's here. A school that takes none
/// never is.
func isSoFar(_ here: StudentsHere?, of students: Int?, lateAt: Date?) -> Bool {
  here.map { one in students.map { one.of < $0 } ?? false } ?? (lateAt != nil)
}

extension TownSchool {
  fileprivate var isSoFar: Bool {
    ZoonkSchool.isSoFar(here?.value1, of: students, lateAt: lateAt)
  }

  fileprivate var hereWords: String? {
    here.map { ZoonkSchool.hereWords($0.value1.here, of: $0.value1.of, isSoFar: isSoFar) }
  }
}

extension StudentsHere {
  /// "61 of 64".
  var words: String {
    String(
      localized: "\(here) of \(of)", table: "Today",
      comment: "How many students are at school today, of the whole class.")
  }
}

extension TownTest {
  var classesDone: String {
    String(
      localized: "\(done) of \(of) classes took it", table: "Today",
      comment: "How many classes took a test, of all that have it.")
  }
}

extension KeyToCheck {
  /// "Mathematics, Grade 6".
  fileprivate var about: String {
    [subjectName.additionalProperties, gradeName.additionalProperties]
      .map { SchoolSubject.name($0, in: languages) }
      .joined(separator: ", ")
  }
}
