import SwiftUI
import ZoonkSchoolsAPI

typealias SchoolToday = ZoonkSchoolsAPI.Components.Schemas.SeeSchoolDayOutput
typealias ClassDay = SchoolToday.ClassesPayloadPayload

extension Resource<SchoolToday> {
  /// True until the school says there's no day to draw.
  var mayHaveClasses: Bool {
    switch state {
    case .loaded(let school): school.day != nil && !school.classes.isEmpty
    case .failed(.notFound), .empty: false
    case .failed, .idle, .loading: true
    }
  }
}

extension SchoolToday {
  fileprivate var isToday: Bool { day == today }

  /// Away today, and nobody knows why.
  fileprivate var unexplainedToday: Int {
    isToday ? classes.reduce(0) { $0 + $1.unexplained } : 0
  }

  /// The classes that owe their attendance by now.
  fileprivate func untaken(at now: Date) -> [ClassDay] {
    isToday ? classes.filter { $0.circle(at: now) == .untaken } : []
  }
}

extension ClassDay {
  /// What its circle says, for whoever runs the school: late to be taken, or taken with nobody
  /// unexplained.
  func circle(at now: Date) -> ClassCircle.State {
    if untaken.contains(where: { $0.lateAt <= now }) { return .untaken }
    return came != nil && unexplained == 0 ? .accounted : .plain
  }
}

extension SchoolRouter {
  /// A class that owes its attendance opens where it's taken, for whoever may take it.
  fileprivate func open(_ one: ClassDay, on day: String, isUntaken: Bool, mayTake: Bool) {
    if isUntaken, mayTake {
      open(
        AttendancePage(
          place: RollPlace(classID: one.id, day: day, slot: one.untaken.first?.slot)))
    } else {
      open(ClassPage(classID: one.id, name: one.name))
    }
  }
}

/// A school's day for whoever runs it, answers its phone or looks after its students: the children
/// nobody explained, or that nobody is, then every class as its circle.
struct LeaderDay: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(Alarms.self) private var alarms

  let read: Resource<SchoolToday>
  let school: SchoolHere
  /// What waits for them of their own.
  let own: TeacherToday
  let questions: FinishQuestions

  @Environment(\.openURL) private var openURL

  private var mayTake: Bool { school.areas["attendance"] == .change }

  var body: some View {
    switch read.state {
    case .loaded(let day):
      let things = OwnDay(own, isOffline: read.lastReadFailed, dependencies)
      Section {
        let waiting = things.things(.init(things, router, questions, openURL))
        let openAll = { router.open(WaitingPage()) }
        if !alarms.hasAny(at: school.id) || day.unexplainedToday > 0 {
          SchoolShelf(things: waiting, openAll: openAll) {
            LeaderCover(day: day, school: school, mayTake: mayTake)
          }
          .listBlock()
        } else if !waiting.isEmpty {
          // With a child missing since another day nobody is told that all is well: the bar over the
          // page is what there is to say.
          SchoolShelf(things: waiting, openAll: openAll) { EmptyView() }.listBlock()
        }
      }
      ClassCircles(day: day, mayTake: mayTake)
    case .failed(.notFound), .empty: EmptyView()
    case .failed: Section { PartNotRead(read: read).listBlock() }
    case .idle, .loading:
      Section { ProgressView().frame(maxWidth: .infinity, minHeight: 120).listBlock() }
    }
  }
}

/// The children nobody explained first, then the classes that owe their attendance. With neither, a good
/// day says so and asks for nothing.
private struct LeaderCover: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let day: SchoolToday
  let school: SchoolHere
  let mayTake: Bool

  private let mostNamed = 3
  private var isToday: Bool { day.isToday }

  var body: some View {
    let count = day.unexplainedToday
    let untaken = day.untaken(at: dependencies.clock.now)

    if count > 0 {
      let away = day.classes.filter { $0.unexplained > 0 }
      SchoolCover(
        art(away, count: count),
        title: String(
          localized: "\(count) away, and nobody knows why", table: "Today",
          comment: "Children who aren't at school, whom nobody explained yet."),
        line: nameSome(away.map(\.name), most: mostNamed), ground: .needed
      ) {
        WebPageButton(
          words: Text(
            "See who", tableName: "Today", comment: "[button] Opens who isn't at school."),
          page: WebAddress.school("absences", query: ["school": school.id])
        )
        .buttonStyle(.mainAction)
      }
    } else if !untaken.isEmpty {
      SchoolCover(
        .kind(.classRecord),
        title: String(
          localized: "No attendance yet", table: "Today",
          comment: "Classes whose attendance nobody took yet."),
        line: nameSome(untaken.map(\.name), most: mostNamed), ground: .next
      ) {
        if let date = day.day, let only = untaken.first, untaken.count == 1 {
          Button {
            router.open(only, on: date, isUntaken: true, mayTake: mayTake)
          } label: {
            Text(
              "Open \(only.name)", tableName: "Today",
              comment: "On a button. Opens one class, such as 6A, whose attendance nobody took.")
          }
          .buttonStyle(.mainAction)
        } else {
          WebPageButton(
            words: Text(
              "See which", tableName: "Today", comment: "[button] Opens the classes it is about."),
            page: WebAddress.school("today/not-taken", query: ["school": school.id])
          )
          .buttonStyle(.mainAction)
        }
      }
    } else {
      SchoolCover(.kind(.nothing), title: calm, line: hereAndAway, ground: .next)
    }
  }

  /// Their faces, where everybody away in those classes is one of them.
  private func art(_ classes: [ClassDay], count: Int) -> Art {
    let missing = classes.flatMap(\.missing)
    return missing.count == count
      ? .faces(missing.prefix(3).map { FacePerson(id: $0.id, name: $0.name) }) : .kind(.call)
  }

  private var calm: String {
    if !isToday { return String(localized: "No classes today", table: "Today") }
    if day.came == nil { return String(localized: "Nothing waiting for you", table: "Today") }

    return day.classes.allSatisfy { $0.came != nil }
      ? String(
        localized: "Everybody’s accounted for", table: "Today",
        comment: "Over the day of a school when every child who's away was explained.")
      : String(
        localized: "Everybody’s accounted for so far", table: "Today",
        comment:
          "Over the day of a school when every child who's away was explained, while some class has taken no attendance."
      )
  }

  private var hereAndAway: String? {
    guard isToday, let came = day.came else { return nil }
    return String(
      localized: "\(came.here) here, \(came.of - came.here) away", table: "Today",
      comment: "How many students are at school today and how many aren't.")
  }
}

/// Every class of the school as its circle: who's accounted for, who isn't, and who took no attendance
/// yet.
struct ClassCircles: View {
  /// Past so many, they're smaller, so a school of sixty is still one look.
  private static let many = 24

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let day: SchoolToday
  /// Whether they may also take a class's attendance.
  let mayTake: Bool

  var body: some View {
    if let date = day.day, !day.classes.isEmpty {
      let now = dependencies.clock.now
      let isToday = date == day.today
      let size: CGFloat = day.classes.count > Self.many ? 48 : 60

      Section {
        LazyVGrid(
          columns: [GridItem(.adaptive(minimum: size + 8), spacing: 8)], spacing: 16
        ) {
          ForEach(day.classes, id: \.id) { one in
            let state = isToday ? one.circle(at: now) : .plain

            Button {
              router.open(one, on: date, isUntaken: state == .untaken, mayTake: mayTake)
            } label: {
              ClassCircle(
                name: one.name, state: state, needed: isToday ? one.unexplained : 0, size: size)
            }
            .buttonStyle(.press)
          }
        }
        .listBlock()
      } header: {
        SectionTitle(
          Text("Classes", tableName: "Today", comment: "The groups of students a school teaches.")
        ) { detail(on: date, isToday: isToday) }
      }
    }
  }

  @ViewBuilder private func detail(on date: String, isToday: Bool) -> some View {
    if !isToday {
      Text(
        verbatim: PlanDate.format(date, .row, today: day.today, weekday: true)
          .labelCased(.appLanguage))
    } else if let came = day.came {
      Text(
        verbatim: hereWords(
          came.here, of: came.of, isSoFar: day.classes.contains { $0.came == nil }))
    }
  }
}
