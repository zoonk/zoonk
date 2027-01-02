import SwiftUI
import ZoonkSchoolsAPI

/// A family's page about one child.
struct ChildPage: SchoolPage {
  let childID: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { WithChild(id: childID, isOfToday: true) { ChildScreen(child: $0) } }
}

/// The child as Today knows them, so a page a tap leads to is drawn at once. One who isn't theirs
/// anymore isn't there.
struct WithChild<Content: View>: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  let id: String
  /// It says how their day goes, which another day's doesn't.
  var isOfToday = false
  @ViewBuilder let content: (FamilyChild) -> Content

  var body: some View {
    let family = dependencies.today.family

    Group {
      switch family.state {
      case .loaded
      where isOfToday
        && dependencies.today.isAnotherDays(in: sessions.current?.who.schools ?? []):
        AnotherDay(family: family)
      case .loaded(let day):
        if let child = day.children.first(where: { $0.id == id }) {
          content(child)
        } else {
          PageNotFound()
        }
      case .empty: PageNotFound()
      case .failed: PageNotRead(family)
      case .idle, .loading: PageLoading()
      }
    }
    .loads(family, refreshable: false)
  }
}

/// What a parent comes to do about one child, each a press away.
private struct ChildScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  let child: FamilyChild

  var body: some View {
    let school = sessions.current?.who.schools.first { $0.id == child.schoolId }

    ZoonkList {
      Section {
        ChildHead(child: child, timeZone: school?.timeZone ?? "UTC")
          .listRowSeparator(.hidden)
          .listBlock()
        ChildDoors(child: child)
          .followsBlock()
          .listRowSeparator(.hidden)
          .listBlock()
      }
    }
    .barTitleAfterHero(child.name)
    .bottomBar(note: dependencies.family.told.note(of: child.id)) {}
    .hearsWhatWasTold(of: child.id)
  }
}

extension ToldSchool {
  /// Somebody at the school reads it first. Otherwise the child's own row says that the school knows.
  func note(of childID: String?) -> BarNote? {
    guard let said, said.childID == childID, said.next == .sent else { return nil }
    return BarNote(
      LocalizedStringResource(
        "Sent", table: "Family", comment: "[sent-message] The school has what a family said."),
      tone: .status, reports: nil)
  }
}

extension View {
  /// On the page a family comes back to after saying days: says it to whoever hears the screen, and
  /// lets it go in a while.
  func hearsWhatWasTold(of childID: String?) -> some View {
    modifier(HearsWhatWasTold(childID: childID))
  }
}

private struct HearsWhatWasTold: ViewModifier {
  @Environment(SchoolDependencies.self) private var dependencies

  let childID: String?

  func body(content: Content) -> some View {
    let told = dependencies.family.told
    let next = told.said.flatMap { $0.childID == childID ? $0.next : nil }

    content
      .announcesStatus(
        next == .known ? String(localized: "The school knows", table: "Family") : nil
      )
      .task(id: next) {
        guard next != nil, (try? await Task.sleep(for: .seconds(8))) != nil else { return }
        told.said = nil
      }
  }
}

/// On a child's own page, and right on Today for a parent with one.
struct ChildDoors: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let child: FamilyChild
  /// Where the button that says they're away is under the page already.
  var isOnToday = false

  @State private var takingBack = OneChange()

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      if !child.saidAway.isEmpty {
        VStack(alignment: .leading, spacing: 8) {
          ForEach(child.saidAway, id: \.startsOn) { days in
            SaidAwayRow(days: days, today: child.today.day, isBusy: takingBack.running != nil) {
              takeBack(days)
            }
          }
          if takingBack.problem != nil { FailureLine(message: .notSaved) }
        }
      }

      Doors {
        // Once the school year has no class left, there's no day to be away from.
        if child.nextClassDay != nil, !isOnToday {
          Door(
            String(
              localized: "Say \(child.name) is away or late", table: "Family",
              comment:
                "[button] A parent tells the school that their child, %@, won't come or comes later."
            ),
            kind: .sick
          ) { router.open(WhyAwayPage(childID: child.id)) }
        }
        Door(ReportPage.title(of: child), kind: .grades) {
          router.open(ReportPage(childID: child.id))
        }
        Door(
          String(
            localized: "Write to school", table: "Family",
            comment: "[button] A parent writes to somebody at their child's school."),
          kind: .message
        ) { router.open(WhoToWritePage(childID: child.id)) }
        if !child.coming.isEmpty {
          Door(ComingPage.title(of: child), kind: .giveWork) {
            router.open(ComingPage(childID: child.id))
          }
        }
      }

      OpenRow {
        router.open(DetailsPage(childID: child.id))
      } label: {
        HStack(spacing: 12) {
          ArtView(art: .kind(.home), side: 40)
          Text(DetailsPage.title)
            .typeStyle(.rowTitle)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(minHeight: minimumRowHeight)
      }
      .buttonStyle(.press)
    }
    .onVisitEnd { takingBack.leave() }
  }

  private func takeBack(_ days: FamilyChild.SaidAwayPayloadPayload) {
    takingBack.run("undo", days) {
      await dependencies.family.takeBackAway(
        child.id, starts: days.startsOn, ends: days.endsOn, key: $0)
    }
  }
}

/// Days a family said their child won't come or comes later, until they pass or the family takes them
/// back.
private struct SaidAwayRow: View {
  let days: FamilyChild.SaidAwayPayloadPayload
  let today: String
  let isBusy: Bool
  let undo: () -> Void

  var body: some View {
    HStack(spacing: 8) {
      ListRow(
        SchoolDay.span(from: days.startsOn, to: days.endsOn, today: today),
        description: days.comesLater
          ? Text(
            "Coming later", tableName: "Family",
            comment: "A family said their child comes later.")
          : Text("Won’t be at school", tableName: "Family")
      ) {
        RowSymbol("checkmark").foregroundStyle(.success)
      }

      if days.canTakeBack {
        BusyButton(isBusy: isBusy, action: undo) { Text("Undo", tableName: "Family") }
          .buttonStyle(.ghost.onEdge(.trailing))
          .controlSize(.small)
      }
    }
  }
}

// MARK: - What's coming

/// What's due, what to be ready for and the days without school, soonest first.
struct ComingPage: SchoolPage {
  let childID: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { WithChild(id: childID) { ComingScreen(child: $0) } }

  /// "For Monday": what's due and what to know for their next day with classes.
  static func title(of child: FamilyChild) -> String {
    guard let day = child.nextClassDay, day != child.today.day else {
      return String(
        localized: "Coming up", table: "Family",
        comment: "[next-days] A page with what a child has to do and bring in the next days.")
    }

    return String(
      localized: "For \(PlanDate.weekdayName(day))", table: "Family",
      comment:
        "[day] A page with what a child has to do and bring for their next day at school. %@ is a weekday or a date."
    )
  }
}

private struct ComingScreen: View {
  let child: FamilyChild

  private func name(_ coming: FamilyChild.ComingPayloadPayload) -> String {
    coming.title
      ?? coming.name.map {
        SchoolSubject.name($0.additionalProperties, in: child.languages)
      } ?? ""
  }

  var body: some View {
    let title = ComingPage.title(of: child)

    ZoonkList {
      Section {
        ThingHead(title, art: .kind(.giveWork)) {
          if !child.coming.isEmpty {
            ReadAloudButton(
              language: Locale.appLanguage.identifier, lines: [title] + child.coming.map(name))
          }
        }

        if child.coming.isEmpty {
          Text(
            "Nothing coming up", tableName: "Today",
            comment: "On a student's Today when no test or school event is near."
          )
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .listBlock()
        }

        ForEach(child.coming.indices, id: \.self) { index in
          let coming = child.coming[index]
          let today = child.today.day

          AccessibilityStack(alignment: .center, spacing: 12) {
            ArtView(art: .topic(coming.picture, kind: kind(of: coming.kind)), side: 40)
            Text(withSigns: name(coming))
              .typeStyle(.rowTitle)
              .frame(maxWidth: .infinity, alignment: .leading)
            DayDetail(
              words: SchoolDay.test(
                SchoolDay.near(coming.day, today: today), on: coming.day,
                opensOn: coming.opensOn, today: today))
          }
          .frame(minHeight: minimumRowHeight)
          .accessibilityElement(children: .combine)
        }
      }
    }
    .barTitleAfterHero(title)
  }

  private func kind(of kind: FamilyChild.ComingPayloadPayload.KindPayload) -> PictureKind {
    switch kind {
    case .closed: .home
    case .event: .plan
    case .test: .test
    case .work, .unrecognized: .lesson
    }
  }
}

// MARK: - Whom to write to

struct WhoToWritePage: SchoolPage {
  let childID: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { WithChild(id: childID) { WhoToWrite(child: $0) } }
}

private struct WhoToWrite: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let child: FamilyChild

  var body: some View {
    let teachers = dependencies.family.teachers(child.id)
    let title = String(
      localized: "Who do you want to write to?", table: "Family",
      comment: "Asks a parent which teacher, or who else at the school, they write to.")

    Group {
      switch teachers.state {
      case .loaded(let teachers):
        ZoonkList {
          Section { PageHeader(title).listBlock() }
          Conversations(child: child, teachers: teachers)
        }
      case .failed: PageNotRead(teachers)
      case .empty, .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(title)
    .loads(teachers, dependencies.talks.talks)
  }
}

/// Whom a family can write to about this child: everyone they already talk with, and each teacher they
/// didn't write to yet.
private struct Conversations: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions

  let child: FamilyChild
  let teachers: [ChildTeacher]

  var body: some View {
    let talks = lastTalks
    let written = Set(talks.compactMap(\.withId))
    let others = teachers.filter { !written.contains($0.id) }
    let school = sessions.current?.who.schools.first { $0.id == child.schoolId }

    if !talks.isEmpty || !others.isEmpty {
      Section {
        ForEach(talks, id: \.id) { talk in
          TalkLink(
            talk: talk,
            about: [], subject: teachers.first { $0.id == talk.withId }.flatMap(subject),
            school: school)
        }

        ForEach(others, id: \.id) { teacher in
          Button {
            router.show(
              sheet: WriteToTeacherPage(
                childID: child.id, teacherID: teacher.id, teacher: teacher.name))
          } label: {
            FaceRow(
              person: FacePerson(id: teacher.id, initials: teacher.initials), size: 44,
              title: teacher.name,
              facts: subject(teacher).map { [$0] } ?? []
            )
            .disclosureChevron()
          }
          .tint(.primary)
        }
      }
    }
  }

  /// The last one with each person, newest first.
  private var lastTalks: [ListedTalk] {
    var seen: Set<String> = []
    return (dependencies.talks.talks.value ?? []).filter { talk in
      guard talk.childIds.contains(child.id), let id = talk.withId else {
        return false
      }
      return seen.insert(id).inserted
    }
  }

  private func subject(_ teacher: ChildTeacher) -> String? {
    teacher.subject.map { SchoolSubject.name($0.additionalProperties, in: child.languages) }
  }
}

/// A person's row, their face starting on the title's edge.
struct FaceRow: View {
  let person: FacePerson
  var size: CGFloat = 36
  let title: String
  var facts: [String] = []

  var body: some View {
    HStack(spacing: 12) {
      PersonFace(person: person, size: size)

      VStack(alignment: .leading, spacing: 1) {
        Text(verbatim: title)
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
        if !facts.isEmpty {
          FactSegments(facts)
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
        }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}
