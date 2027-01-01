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
    .taskTitle(
      Text(
        "Ask the class", tableName: "Teacher",
        comment: "On a button. A teacher asks questions to a whole class at once.")
    )
    .taskClose { CloseButton { dismiss() } }
    .loads(read, refreshable: false)
  }
}

/// What a teacher is about to ask, how the class answers, and the other ways to ask. One press starts it.
private struct RoomStart: View {
  private enum Opened: Identifiable {
    case cards, lessons, others, questions
    var id: Self { self }
  }

  private static let shown = 5

  @Environment(\.openURL) private var openURL
  @State private var usesCards: Bool
  @State private var isRace = false
  /// Nil until the teacher moves somebody: the tables of the class's last race.
  @State private var picked: [[String]]?
  @State private var opened: Opened?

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
    if let set = room.set, isRace {
      ZoonkList {
        Section { PickTeams(students: room.here, teams: teams) { picked = $0 }.listBlock() }
      }
      .bottomBar {
        Button {
          isRace = false
        } label: {
          Text("Back", tableName: "Teacher", comment: "Goes back to the page before.")
        }
        .buttonStyle(.outline)
        startButton(set, teams)
      }
    } else {
      ZoonkList {
        if !isTest, room.subjects.count > 1 { Section { subjects.listBlock() } }

        if let set = room.set {
          Section { cover(set).listBlock() }
          Section { doors.listBlock() }
        } else {
          nothingToAsk
        }
      }
      .presentsSheet(item: $opened) { sheet($0) }
    }
  }

  private var subjects: some View {
    SubjectRow(
      subjects: room.subjects.map { one in
        SubjectRow.Subject(
          id: one.id, name: SchoolSubject.name(one.name, in: room.languages),
          art: .subject(one.key, languages: room.languages)
        ) {
          place.classSubjectID = one.id
          place.skillID = nil
        }
      }, current: room.classSubjectID)
  }

  private func startButton(_ set: Room.Questions, _ teams: [[String]]) -> some View {
    Button {
      start(usesCards && room.offersCards, teams)
    } label: {
      Text(
        "Start", tableName: "Teacher", comment: "[start-button] Starts asking a class questions.")
    }
    .buttonStyle(.mainAction)
  }

  private func questions(of set: Room.Questions) -> [RoomQuestion] {
    isTest ? set.questions : Array(set.questions.prefix(Self.shown))
  }

  private func cover(_ set: Room.Questions) -> some View {
    SchoolShelf {
      SchoolCover(
        .kind(.askClass), title: set.title,
        line: String(
          localized: "\(questions(of: set).count) questions", table: "Teacher",
          comment: "[practice-count] The questions of a quick check.")
      ) {
        startButton(set, [])
      } fields: {
        if room.offersCards, !isTest {
          Menu {
            Toggle(isOn: answers(byCards: true)) { Text(Self.cards) }
            Toggle(isOn: answers(byCards: false)) { Text(Self.hands) }
          } label: {
            HStack(spacing: 6) {
              Image(systemName: usesCards ? "qrcode" : "hand.raised")
              Text(usesCards ? Self.cards : Self.hands)
              Image(systemName: "chevron.up.chevron.down").typeStyle(.meta)
            }
          }
          .menuSwitches()
          .menuStyle(.button)
          .buttonStyle(.outline)
          .onCover()
          .accessibilityLabel(Text("How the class answers", tableName: "Teacher"))
          .accessibilityValue(Text(usesCards ? Self.cards : Self.hands))
        }
      }
      .openingLine { opened = .questions }
    }
  }

  private func answers(byCards: Bool) -> Binding<Bool> {
    Binding {
      usesCards == byCards
    } set: { _ in
      usesCards = byCards
    }
  }

  /// The other ways to ask, each a press away.
  @ViewBuilder private var doors: some View {
    Doors {
      if !isTest {
        Door(
          String(
            localized: "A race", table: "Teacher",
            comment: "Tables of a class racing by what they know."), kind: .goal
        ) { isRace = true }
        if room.skills.count > 1 {
          Door(String(localized: Self.others), kind: .unknown) { opened = .others }
        }
        if !room.lessons.isEmpty {
          Door(String(localized: Self.showLesson), kind: .wall) { opened = .lessons }
        }
      }
      if usesCards, room.offersCards {
        Door(String(localized: Self.cards), kind: .papers) { opened = .cards }
      }
    }
  }

  private static let cards = LocalizedStringResource(
    "Cards", table: "Teacher", comment: "Paper cards a class holds up to answer.")
  private static let hands = LocalizedStringResource(
    "Hands", table: "Teacher", comment: "Students raise their hands to answer.")
  private static let others = LocalizedStringResource("Other questions", table: "Teacher")
  private static let showLesson = LocalizedStringResource("Show a lesson", table: "Teacher")

  /// A class whose lessons ask with pictures has no questions of this kind, and its lessons go on the
  /// wall whole.
  @ViewBuilder private var nothingToAsk: some View {
    Section {
      if room.lessons.isEmpty {
        SchoolShelf { planFirst }.listBlock()
      } else {
        lessons.listBlock()
      }
    }
  }

  /// Nothing was planned yet, so its next topic is, and its questions are here after that.
  private var planFirst: some View {
    SchoolCover(
      room.topic.map { .picture($0.picture, fallback: PictureKind.lesson.sticker) } ?? .kind(.plan),
      title: room.topic?.title ?? String(localized: "Plan a lesson first", table: "Teacher"),
      line: room.topic == nil
        ? String(localized: "Its questions show up here", table: "Teacher")
        : String(localized: "Its questions show up here once it’s planned", table: "Teacher"),
      ground: room.topic == nil ? .next : .unwritten
    ) {
      if let topic = room.topic {
        WebPageButton(
          words: Text(
            "Make the plan", tableName: "Teacher",
            comment: "[button] Has a class's plan written, with its lessons."),
          page: WebAddress.school(
            "library/\(topic.id)/plan", query: ["class": room.classSubjectID])
        )
        .buttonStyle(.mainAction)
      } else {
        WebPageButton(
          words: Text(
            "Open the plan", tableName: "Teacher",
            comment: "[button] Opens what a class is going to be taught."),
          page: WebAddress.school(
            "classes/\(room.classID)/plan", query: ["subject": room.classSubjectID])
        )
        .buttonStyle(.mainAction)
      }
    }
  }

  /// Any lesson the class is at can go on its board, on the web's own page.
  private var lessons: some View {
    titled(room.lessons) {
      WebAddress.school(
        "classes/\(room.classID)/show/\($0.id)",
        query: ["asking": "1", "subject": room.classSubjectID])
    }
  }

  private func titled(_ all: [Room.Titled], page: @escaping (Room.Titled) -> URL) -> some View {
    Doors {
      ForEach(all) { one in
        Door(
          one.title, art: .picture(one.picture, fallback: PictureKind.lesson.sticker),
          isOnWeb: true
        ) { openURL(page(one)) }
      }
    }
  }

  @ViewBuilder private func sheet(_ opened: Opened) -> some View {
    switch opened {
    case .cards:
      DetailsSheet(title: Text(Self.cards)) { Section { HoldCard().listBlock() } }
    case .lessons:
      DetailsSheet(title: Text(Self.showLesson)) { Section { lessons.listBlock() } }
    case .others:
      DetailsSheet(title: Text(Self.others)) {
        Section {
          Doors {
            ForEach(room.skills) { skill in
              Door(
                SchoolSubject.name(skill.name, in: room.languages),
                art: .picture(skill.picture, fallback: PictureKind.askClass.sticker),
                isPicked: skill.id == room.set?.skillID
              ) {
                self.opened = nil
                place.skillID = skill.id
              }
            }
          }
          .listBlock()
        }
      }
    case .questions:
      DetailsSheet(
        title: Text(
          "Questions", tableName: "Teacher",
          comment: "[question-label] The questions a class is answering.")
      ) {
        Section { if let set = room.set { list(questions(of: set)).listBlock() } }
      }
    }
  }

  private func list(_ questions: [RoomQuestion]) -> some View {
    VStack(alignment: .leading, spacing: 16) {
      ForEach(questions.enumerated(), id: \.element.id) { index, question in
        HStack(alignment: .firstTextBaseline, spacing: 12) {
          Text(index + 1, format: .number)
            .foregroundStyle(.mutedForeground)
            .frame(minWidth: 12)
          LessonTextBlocks(question.question)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .typeStyle(.reading)
        .accessibilityElement(children: .combine)
      }
    }
  }
}
