import OpenAPIRuntime
import SwiftUI
import ZoonkSchoolsAPI

/// What became of a class.
enum HowItWent: Hashable {
  case taught
  /// It happened, and there's more of its topic to teach.
  case started
  case skipped
}

/// One line for the class diary, in the last minutes of the class.
struct HowItWentPage: SchoolPage {
  let meeting: TeacherMeeting
  /// Somebody who was away would see what was on the board.
  let takesPhotos: Bool

  var failureScreen: FailureScreen { .today }
  var screen: some View { HowItWentSheet(meeting: meeting, takesPhotos: takesPhotos) }
}

private struct HowItWentSheet: View {
  private static let mostWords = 1000

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @State private var picked = HowItWent.taught
  @State private var note = ""
  @State private var change = OneChange()
  @State private var board = BoardPhotos()
  @State private var way: FileWay?

  let meeting: TeacherMeeting
  let takesPhotos: Bool

  private var hasBoard: Bool { takesPhotos && picked != .skipped }

  var body: some View {
    let next = Text("For next class", tableName: "Today")

    DetailsSheet(
      title: Text(verbatim: meeting.className),
      note: note(of: board, change)
    ) {
      Section {
        TapChips {
          chip(Text("We had class", tableName: "Today"), .taught)
          if !meeting.plans.isEmpty {
            chip(
              Text(
                "We didn’t finish", tableName: "Today",
                comment: "The class happened and there's more of its topic to teach."), .started)
          }
          chip(Text("No class today", tableName: "Today"), .skipped)
        }
        .listBlock()
      }

      Section {
        WritingField(text: $note, limit: Self.mostWords, prompt: next)
          .listBlock()
      }

      if hasBoard { Section { photos.listBlock() } }
    } footer: {
      BusyButton(isBusy: change.running != nil, action: save) {
        Text("Save", tableName: "Today")
      }
      .buttonStyle(.mainAction)
    }
    .picksFiles($way, add: add)
    .onDisappear { change.leave() }
  }

  /// The camera, then what it took, none of it sent yet.
  private var photos: some View {
    BoardTiles {
      ForEach(board.photos.enumerated(), id: \.element.id) { index, photo in
        let label = HandedInFile.Kind.photo.label(index + 1)

        WorkTile(shape: .board) {
          if let image = UIImage(data: photo.file.data) {
            Image(uiImage: image).resizable().scaledToFill()
          }
        }
        .accessibilityElement()
        .accessibilityLabel(Text(verbatim: label))
        .accessibilityAddTraits(.isImage)
        .removable(label, by: board.canRemove(photo) ? { board.remove(photo) } : nil)
      }

      if board.canAdd {
        AddFileMenu(add: add, way: $way) {
          AddTile(
            symbol: "camera", words: Text("Add a photo", tableName: "Study"), shape: .board)
        }
      }
    }
  }

  private func add(_ picked: [@Sendable () async -> PickedFile]) {
    let board = board
    Task { for read in picked { board.add(await read()) } }
  }

  private func note(of board: BoardPhotos, _ change: OneChange) -> BarNote? {
    if board.isUnusable {
      return BarNote(
        LocalizedStringResource("That photo can’t be used. Take it again.", table: "Today"))
    }

    return change.problem.map { _ in
      BarNote(LocalizedStringResource("That didn’t save. Try again.", table: "Today"))
    }
  }

  private func chip(_ words: Text, _ how: HowItWent) -> some View {
    ToggleChip(isOn: picked == how, kind: .one) {
      picked = how
    } label: {
      words
    }
  }

  private func save() {
    let how = picked
    let words = note.trimmingCharacters(in: .whitespacesAndNewlines)
    let (client, cache, today, meeting) = (
      dependencies.client, dependencies.cache, dependencies.today, meeting
    )
    guard let subject = meeting.classSubjectId else { return }
    let board = hasBoard ? board : nil

    change.run("save", [AnyHashable(how), words]) { key in
      await cache.change(invalidating: [.today, .classes]) { session in
        // Saying how it went takes the class off the page, so its photos go first.
        try await board?.send { photo in
          _ = try await client.ask(session) {
            try await $0.sendBoardPhoto(
              body: .multipartForm([
                .input(
                  .init(
                    payload: .init(
                      body: .init(
                        day: meeting.day, slot: meeting.sessionSlot, classSubjectId: subject,
                        photoId: photo.id.uuidString.lowercased())))),
                .file(
                  .init(
                    payload: .init(body: .init(photo.file.data)), filename: photo.file.name)),
              ])
            ).ok
          }
        }
        try await client.change(session, key: key) { client, key in
          _ = try await client.sayHowItWent(
            headers: .init(idempotencyKey: key),
            body: .json(
              .init(
                classSubjectId: subject, day: meeting.day, isFinished: how == .taught, note: words,
                slot: meeting.sessionSlot, state: how == .skipped ? .skipped : .taught))
          ).ok
        }
        today.said(how, of: meeting)
      }
    } then: { _ in
      dismiss()
    }
  }
}
