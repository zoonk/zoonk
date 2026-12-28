import SwiftUI

/// Asking a whole class, with cards or by a show of hands. A `testID` asks a test it was given.
struct RoomPage: SchoolPage {
  let classID: String
  let className: String
  var classSubjectID: String?
  var skillID: String?
  var testID: String?

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .room }
  var screen: some View { RoomScreen(page: self) }
}

private struct RoomScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var place: RoomPlace

  init(page: RoomPage) {
    _place = State(
      initialValue: RoomPlace(
        classID: page.classID, classSubjectID: page.classSubjectID, skillID: page.skillID,
        testID: page.testID))
  }

  var body: some View {
    let store = dependencies.teacher.room

    NavigationStack {
      Group {
        if let run = store.run(at: place) {
          if run.isOver {
            RoomEnd(run: run, store: store)
          } else {
            RoomPlay(run: run, store: store)
          }
        } else {
          RoomBefore(place: $place, store: store)
        }
      }
      .toolbarTitleDisplayMode(.inline)
    }
    // What this device kept is on the screen before the school answers.
    .task(id: place) { await store.restore(place) }
  }
}

private struct RoomBefore: View {
  @Environment(\.dismiss) private var dismiss

  @Binding var place: RoomPlace
  let store: RoomStore

  var body: some View {
    let read = store.room(place)

    Group {
      switch read.state {
      case .loaded(let room):
        // Another subject's or skill's questions start with their own tables and ways.
        let today = store.asked(room)
        RoomStart(room: today, place: $place) { usesCards, teams in
          store.start(today, usesCards: usesCards, teams: teams)
        }
        .id(place)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .taskTitle(Text(verbatim: read.value?.className ?? ""))
    .taskClose { CloseButton { dismiss() } }
    .loads(read, refreshable: false)
  }
}

/// What a teacher is about to ask and how the class answers. One press starts it.
private struct RoomStart: View {
  private static let shown = 5

  @State private var usesCards: Bool
  @State private var isRace = false
  /// Nil until the teacher moves somebody: the tables of the class's last race.
  @State private var picked: [[String]]?

  let room: Room
  @Binding var place: RoomPlace
  /// With who sits at each table of a race, or nobody when it isn't one.
  let start: (_ usesCards: Bool, _ teams: [[String]]) -> Void

  init(
    room: Room, place: Binding<RoomPlace>,
    start: @escaping (_ usesCards: Bool, _ teams: [[String]]) -> Void
  ) {
    self.room = room
    _place = place
    self.start = start
    _usesCards = State(initialValue: room.offersCards)
  }

  private var isTest: Bool { room.set?.testID != nil }
  private var teams: [[String]] { room.seated(at: picked ?? room.teams) }

  var body: some View {
    ZoonkList {
      Section {
        if !isTest, room.subjects.count > 1 {
          PickChips(
            choices(room.subjects), picked: room.classSubjectID,
            name: Text("Subjects", tableName: "Teacher")
          ) {
            place.classSubjectID = $0
            place.skillID = nil
          }
          .listBlock()
        }
      }

      Section {
        if !isTest, room.skills.count > 1 {
          FlowLayout(spacing: 8) {
            ForEach(choices(room.skills)) { skill in
              ToggleChip(isOn: skill.id == room.set?.skillID, kind: .one) {
                place.skillID = skill.id
              } label: {
                Text(withSigns: skill.name)
              }
            }
          }
          .accessibilityElement(children: .contain)
          .accessibilityLabel(Text("Skills", tableName: "Teacher"))
          .listBlock()
        }
      }

      if let set = room.set {
        Section { PageHeader(set.title).listBlock() }

        Section {
          if !isRace { questions(isTest ? set.questions : Array(set.questions.prefix(Self.shown))) }
        }

        Section {
          if !isTest {
            FlowLayout(spacing: 8) {
              way(
                Text(
                  "Questions", tableName: "Teacher",
                  comment: "[question-label] Asks a class a few questions."), !isRace
              ) { isRace = false }
              way(
                Text(
                  "Race", tableName: "Teacher",
                  comment: "Tables of a class racing by what they know."), isRace
              ) { isRace = true }
            }
            .listBlock()
          }
        }

        Section {
          if isRace { PickTeams(students: room.here, teams: teams) { picked = $0 }.listBlock() }
        }

        Section {
          if room.offersCards, !isTest {
            FlowLayout(spacing: 8) {
              way(
                Text(
                  "Cards", tableName: "Teacher", comment: "Paper cards a class holds up to answer."),
                usesCards
              ) { usesCards = true }
              way(
                Text(
                  "Hands", tableName: "Teacher", comment: "Students raise their hands to answer."),
                !usesCards
              ) { usesCards = false }
            }
            .listBlock()
          }
        }

        Section { if usesCards { HoldCard().listBlock() } }
      } else {
        if room.lessons.isEmpty, room.topics.isEmpty {
          Section {
            Text(
              "Plan this class’s first lesson, and its questions show up here.",
              tableName: "Teacher"
            )
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .listBlock()

            WebPageButton(
              words: Text("Lesson plans", tableName: "Teacher"),
              page: WebAddress.school("classes/\(room.classID)/plan")
            )
            .buttonStyle(.mainAction)
            .controlSize(.large)
            .buttonSizing(.flexible)
            .listBlock()
          }
        }
      }

      if !isTest {
        webRows(room.lessons, under: Text("Show a lesson", tableName: "Teacher"), symbol: "display")
        {
          WebAddress.school(
            "classes/\(room.classID)/show/\($0.id)",
            query: ["asking": "1", "subject": room.classSubjectID])
        }
      }

      if room.set == nil {
        webRows(
          room.topics, under: Text("Create a lesson with questions", tableName: "Teacher"),
          symbol: "plus"
        ) {
          WebAddress.school("library/\($0.id)/plan", query: ["class": room.classSubjectID])
        }
      }
    }
    .bottomBar {
      if room.set != nil {
        Button {
          start(usesCards && room.offersCards, isRace ? teams : [])
        } label: {
          Text(
            "Start", tableName: "Teacher",
            comment: "[start-button] Starts asking a class questions.")
        }
        .buttonStyle(.mainAction)
      }
    }
  }

  /// What the web's own pages do with one of these.
  @ViewBuilder private func webRows(
    _ all: [Room.Titled], under title: Text, symbol: String, page: @escaping (Room.Titled) -> URL
  ) -> some View {
    if !all.isEmpty {
      Section {
        ForEach(all) { one in
          WebPageRow(words: Text(withSigns: one.title), symbol: symbol, page: page(one))
        }
      } header: {
        SectionTitle(title)
      }
    }
  }

  private func choices(_ all: [Room.Choice]) -> [PickChips<String>.Choice] {
    all.map { .init(id: $0.id, name: SchoolSubject.name($0.name, in: room.languages)) }
  }

  private func way(_ words: Text, _ isOn: Bool, pick: @escaping () -> Void) -> some View {
    ToggleChip(isOn: isOn, kind: .one, action: pick) { words }
  }

  private func questions(_ questions: [RoomQuestion]) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(questions.enumerated(), id: \.element.id) { index, question in
        HStack(alignment: .firstTextBaseline, spacing: 12) {
          Text(index + 1, format: .number)
            .foregroundStyle(.mutedForeground)
            .frame(minWidth: 12)
          LessonTextBlocks(question.question)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .typeStyle(.body)
        .accessibilityElement(children: .combine)
      }
    }
    .listBlock()
  }
}
