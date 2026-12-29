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

/// What Today already knew of them is drawn at once, and the rest comes in under it.
private struct ChildScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  let child: FamilyChild

  @State private var visit = ChildVisit()

  var body: some View {
    let school = sessions.current?.who.schools.first { $0.id == child.schoolId }

    ZoonkList {
      Section {
        TitleBlock {
          PageHeader(child.name, mark: Face(initials: child.initials, size: 40))
        } about: {
          SchoolLine(school: school, className: child.className)
        }
      }

      ChildParts(child: child, visit: visit)
    }
    .barTitleAfterHero(child.name)
    .loads(ChildVisit.reads(child.id, dependencies))
    .visitsChild(visit)
  }
}

/// What a family is doing on a page about their child, which ends as they leave it.
@MainActor
@Observable
final class ChildVisit {
  let takingBack = OneChange()
  let telling = TellingAway()

  /// What `ChildParts` shows, for its page to load.
  static func reads(_ childID: String, _ dependencies: SchoolDependencies) -> [any CachedResource] {
    [dependencies.family.child(childID), dependencies.talks.talks]
  }
}

extension View {
  /// Says what came of what a family told the school on this page.
  func visitsChild(_ visit: ChildVisit) -> some View { modifier(VisitsChild(visit: visit)) }
}

private struct VisitsChild: ViewModifier {
  let visit: ChildVisit

  func body(content: Content) -> some View {
    let telling = visit.telling

    content
      // The row says it to whoever sees the page.
      .announcesStatus(
        telling.said == .known ? String(localized: "The school knows", table: "Family") : nil
      )
      .bottomBar(
        note: telling.said == .sent
          ? BarNote(LocalizedStringResource("Sent", table: "Family"), tone: .status, reports: nil)
          : nil
      ) {}
      .task(id: telling.said) {
        guard telling.said != nil, (try? await Task.sleep(for: .seconds(8))) != nil else { return }
        telling.said = nil
      }
      .onVisitEnd {
        visit.takingBack.leave()
        telling.said = nil
      }
  }
}

/// What a parent comes to know of one child: the days, the marks, whom to write to and what the
/// school has of them. Its page loads
/// `ChildVisit.reads` and calls `visitsChild`.
struct ChildParts: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let child: FamilyChild
  let visit: ChildVisit
  /// The questions the page asks already, over all this.
  var shown: Set<String> = []

  var body: some View {
    let details = dependencies.family.child(child.id)

    DaysAtSchool(
      read: details.value?.days, hasAhead: child.nextClassDay != nil || !child.saidAway.isEmpty
    ) {
      // Once the school year has no class left, there's no day to be away from.
      if let day = child.nextClassDay {
        sayAway(from: day).listBlock().rowInsets(.bottom, 8).listRowSeparator(.hidden)
      }

      ForEach(child.saidAway, id: \.startsOn) { days in
        SaidAwayRow(
          days: days, today: child.today.day, isBusy: visit.takingBack.running != nil
        ) {
          takeBack(days)
        }
      }

      if visit.takingBack.problem != nil { FailureLine(message: .notSaved) }
    }

    switch details.state {
    case .loaded(let known): ChildDetailRows(details: known, child: child, shown: shown)
    case .failed:
      Section { PartNotRead(read: details).listBlock() }
    case .empty, .idle, .loading:
      Section {
        ProgressView()
          .frame(maxWidth: .infinity, minHeight: 120)
          .listBlock()
      }
    }

    Section {
      ChildRow(LocalizedStringResource("Your family", table: "Family"), symbol: "person.2") {
        router.open(DetailsPage(childID: child.id))
      }
    }
  }

  private func sayAway(from day: String) -> some View {
    Button {
      router.show(
        sheet: SayAwayPage(
          childID: child.id, name: child.name, firstDay: day, today: child.today.day,
          telling: visit.telling))
    } label: {
      Label {
        Text(
          "Away or late", tableName: "Family",
          comment: "[button] Says ahead that a child won't come to school, or comes later.")
      } icon: {
        Image(systemName: "calendar.badge.minus")
      }
    }
    .buttonStyle(.outline)
    .controlSize(.large)
    .buttonSizing(.flexible)
  }

  private func takeBack(_ days: FamilyChild.SaidAwayPayloadPayload) {
    visit.takingBack.run("undo", days) {
      await dependencies.family.takeBackAway(
        child.id, starts: days.startsOn, ends: days.endsOn, key: $0)
    }
  }
}

private struct ChildRow: View {
  let title: LocalizedStringResource
  let symbol: String
  let open: () -> Void

  init(_ title: LocalizedStringResource, symbol: String, open: @escaping () -> Void) {
    self.title = title
    self.symbol = symbol
    self.open = open
  }

  var body: some View {
    Button(action: open) {
      ListRow(title) { RowSymbol(symbol) }
        .disclosureChevron()
    }
    .tint(.primary)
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
          ? SayAwayPage.comingLater : Text("The school knows", tableName: "Family")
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

private struct ChildDetailRows: View {
  @Environment(SchoolRouter.self) private var router

  let details: ChildDetails
  let child: FamilyChild
  let shown: Set<String>

  var body: some View {
    if let report = details.report {
      if let term = report.terms.first {
        TermMarks(report: report, term: term) { reportRow }
      } else {
        Section { reportRow }
      }
    }

    if let writing = details.writing {
      let words = SchoolSubject.name(writing.about.additionalProperties, in: child.languages)

      Section {
        VStack(alignment: .leading, spacing: 12) {
          if let photo = writing.photo?.value1 {
            StagePhoto(name: photo.name, workID: photo.workId)
          }

          HStack(alignment: .top, spacing: 16) {
            Text(verbatim: words)
              .typeStyle(.lead)
              .frame(maxWidth: .infinity, alignment: .leading)
            ReadAloudButton(language: Locale.appLanguage.identifier, lines: [words])
          }
        }
        .listRowSeparator(.hidden)
        .listBlock()
      } header: {
        SectionTitle(
          Text(
            "Writing", tableName: "Family",
            comment: "Over how one child has learned to write so far."))
      }
    }

    if !details.notes.isEmpty {
      Section {
        ForEach(details.notes, id: \.id) { note in
          let kind = noteKindName(key: note.kind.key, name: note.kind.name)

          ListRow(
            note.words ?? kind,
            descriptionFacts: [note.words == nil ? nil : kind, note.writtenBy].compactMap(\.self)
          ) {
            EmptyView()
          } trailing: {
            Text(verbatim: PlanDate.text(note.day, today: child.today.day))
          }
        }
      } header: {
        SectionTitle(Text("Teachers’ notes", tableName: "Family"))
      }
    }

    Conversations(child: child, teachers: details.teachers, shown: shown)
  }

  /// A press away: what each teacher wrote, the earlier terms and the paper.
  private var reportRow: some View {
    ChildRow(
      LocalizedStringResource(
        "How \(child.name) is doing", table: "Family",
        comment: "The title of a family's page with how their child is doing at school."),
      symbol: "chart.bar"
    ) {
      router.open(ReportPage(childID: child.id))
    }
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
  let shown: Set<String>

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
            about: teachers.first { $0.id == talk.withId }.flatMap(subject).map { [$0] } ?? [],
            school: school)
        }

        ForEach(others, id: \.id) { teacher in
          Button {
            router.show(
              sheet: WriteToTeacherPage(
                childID: child.id, teacherID: teacher.id, teacher: teacher.name))
          } label: {
            FaceRow(
              initials: teacher.initials, size: 40, title: teacher.name,
              facts: subject(teacher).map { [$0] } ?? []
            )
            .disclosureChevron()
          }
          .tint(.primary)
        }
      } header: {
        SectionTitle(Text("Messages", tableName: "Family"))
      }
    }
  }

  /// The last one with each person, newest first.
  private var lastTalks: [ListedTalk] {
    var seen: Set<String> = []
    return (dependencies.talks.talks.value ?? []).filter { talk in
      guard talk.childIds.contains(child.id), !shown.contains(talk.id), let id = talk.withId else {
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
  let initials: String
  var size = 32.0
  let title: String
  var facts: [String] = []

  var body: some View {
    HStack(spacing: 12) {
      Face(initials: initials, size: size)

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
