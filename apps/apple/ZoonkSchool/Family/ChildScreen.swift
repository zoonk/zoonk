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
  @Environment(SchoolRouter.self) private var router

  let child: FamilyChild

  @State private var takingBack = OneChange()
  @State private var telling = TellingAway()

  var body: some View {
    let details = dependencies.family.child(child.id)

    ZoonkList {
      Section {
        PageHeader(child.name, mark: Face(initials: child.initials, size: 40))

        sayAway.followsBlock().listBlock()
      }

      if !child.saidAway.isEmpty {
        Section {
          ForEach(child.saidAway, id: \.startsOn) { days in
            SaidAwayRow(days: days, today: child.today.day, isBusy: takingBack.running != nil) {
              takeBack(days)
            }
          }
        } footer: {
          if takingBack.problem != nil { FailureLine(message: .notSaved) }
        }
      }

      switch details.state {
      case .loaded(let known): ChildDetailRows(details: known, child: child)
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
        if details.value?.report != nil {
          row(
            LocalizedStringResource(
              "How \(child.name) is doing", table: "Family",
              comment: "The title of a family's page with how their child is doing at school."),
            symbol: "chart.bar"
          ) {
            router.open(ReportPage(childID: child.id))
          }
        }

        row(LocalizedStringResource("Your family", table: "Family"), symbol: "person.2") {
          router.open(DetailsPage(childID: child.id))
        }
      }
    }
    .loads(details)
    .barTitleAfterHero(child.name)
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
      takingBack.leave()
      telling.said = nil
    }
  }

  private var sayAway: some View {
    Button {
      router.show(
        sheet: SayAwayPage(
          childID: child.id, name: child.name, today: child.today.day, telling: telling))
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
  }

  private func takeBack(_ days: FamilyChild.SaidAwayPayloadPayload) {
    takingBack.run("undo", days) {
      await dependencies.family.takeBackAway(
        child.id, starts: days.startsOn, ends: days.endsOn, key: $0)
    }
  }

  private func row(
    _ title: LocalizedStringResource, symbol: String, open: @escaping () -> Void
  ) -> some View {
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

  var body: some View {
    DaysAtSchool(read: details.days)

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

    if !details.teachers.isEmpty {
      Section {
        ForEach(details.teachers, id: \.id) { teacher in
          Button {
            router.show(
              sheet: WriteToTeacherPage(
                childID: child.id, teacherID: teacher.id, teacher: teacher.name))
          } label: {
            FaceRow(
              initials: teacher.initials, title: teacher.name,
              facts: teacher.subject.map {
                [SchoolSubject.name($0.additionalProperties, in: child.languages)]
              } ?? []
            )
            .disclosureChevron()
          }
          .tint(.primary)
        }
      } header: {
        SectionTitle(Text("Write to a teacher", tableName: "Family"))
      }
    }
  }
}

/// A person's row, their face starting on the title's edge.
struct FaceRow: View {
  let initials: String
  let title: String
  var facts: [String] = []

  var body: some View {
    HStack(spacing: 12) {
      Face(initials: initials)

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
