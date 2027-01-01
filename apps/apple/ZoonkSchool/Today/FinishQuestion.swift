import OpenAPIRuntime
import SwiftUI
import ZoonkSchoolsAPI

/// What became of a class.
enum Finish: Hashable {
  case yes
  /// It happened, and there's more of its topic to teach.
  case notAll
  case noClass
}

/// What's asked at the end of one class, with the note and the photos somebody added before they
/// answered. They go with the answer.
@MainActor
@Observable
final class FinishQuestion {
  let meeting: TeacherMeeting
  /// Somebody who was away would see what was on the board.
  let takesPhotos: Bool
  let change = OneChange()
  let board = BoardPhotos()
  var note = ""

  init(_ meeting: TeacherMeeting, takesPhotos: Bool) {
    self.meeting = meeting
    self.takesPhotos = takesPhotos
  }

  /// One with nothing planned has nothing to finish.
  var isPlanned: Bool { !meeting.plans.isEmpty }

  var hasMore: Bool { !words.isEmpty || !board.photos.isEmpty }

  private var words: String { note.trimmingCharacters(in: .whitespacesAndNewlines) }

  var title: String {
    isPlanned
      ? OwnDay.didYouFinish
      : String(
        localized: "Did \(meeting.className) have class?", table: "Today",
        comment: "Asked to a teacher at the end of a class that had nothing planned.")
  }

  var problem: LocalizedStringResource? {
    if board.isUnusable {
      return LocalizedStringResource("That photo can’t be used. Take it again.", table: "Today")
    }

    return change.problem.map { _ in
      LocalizedStringResource("That didn’t save. Try again.", table: "Today")
    }
  }

  func say(
    _ answer: Finish, _ dependencies: SchoolDependencies,
    then next: @escaping @MainActor () -> Void = {}
  ) {
    guard let subject = meeting.classSubjectId else { return }
    let (client, cache, today, meeting) = (
      dependencies.client, dependencies.cache, dependencies.today, meeting
    )
    let words = words
    let board = answer == .noClass ? nil : board

    change.run(answer.name, [AnyHashable(answer), words]) { key in
      await cache.change(invalidating: [.today, .classes]) { session in
        // An answer takes the class off the page, so its photos go first.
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
                classSubjectId: subject, day: meeting.day, isFinished: answer == .yes, note: words,
                slot: meeting.sessionSlot, state: answer == .noClass ? .skipped : .taught))
          ).ok
        }
        today.said(answer, of: meeting)
      }
    } then: { _ in
      today.questions.answered(meeting)
      next()
    }
  }
}

extension Finish {
  /// Its button's, while it saves.
  var name: String { "\(self)" }
}

/// What somebody wrote at the end of each class. Today and the class's own page ask the same one, and it
/// stays as the clock moves either on, until it's answered or they leave.
@MainActor
final class FinishQuestions {
  private var all: [String: FinishQuestion] = [:]

  func of(_ meeting: TeacherMeeting, takesPhotos: Bool) -> FinishQuestion {
    if let one = all[meeting.key] { return one }
    let one = FinishQuestion(meeting, takesPhotos: takesPhotos)
    all[meeting.key] = one
    return one
  }

  /// A note or a photo not sent yet stays in front of them, also once the class it's about is over.
  func unsent(in meetings: [TeacherMeeting]) -> TeacherMeeting? {
    meetings.first { all[$0.key]?.hasMore == true }
  }

  func leave() {
    for one in all.values { one.change.leave() }
  }

  func answered(_ meeting: TeacherMeeting) { all[meeting.key] = nil }

  func forget() { all = [:] }
}

/// The two answers, which weigh the same.
struct FinishAnswers: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let question: FinishQuestion
  var then: @MainActor () -> Void = {}

  var body: some View {
    answer(
      .yes,
      Text(
        "Yes", tableName: "Today",
        comment: "[pass-option] An answer to a question on the screen."))
    if question.isPlanned {
      answer(
        .notAll,
        Text(
          "Not all of it", tableName: "Today",
          comment: "[button] There's more of the class's topic to teach."))
    } else {
      answer(
        .noClass,
        Text(
          "No", tableName: "Today",
          comment: "[pass-option] An answer to a question on the screen."))
    }
  }

  private func answer(_ answer: Finish, _ words: Text) -> some View {
    BusyButton(isBusy: question.change.running == answer.name) {
      question.say(answer, dependencies, then: then)
    } label: {
      words
    }
    .buttonStyle(.outline)
    .onCover()
    .disabled(question.change.running != nil && question.change.running != answer.name)
  }
}

/// Small, under the answers.
struct NoClassButton: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let question: FinishQuestion
  var then: @MainActor () -> Void = {}

  var body: some View {
    BusyButton(isBusy: question.change.running == Finish.noClass.name) {
      question.say(.noClass, dependencies, then: then)
    } label: {
      Text(
        "There was no class", tableName: "Today",
        comment: "[button] A class of the timetable that didn't happen that day.")
    }
    .buttonStyle(.ghost)
    .buttonTone(.quiet)
    .controlSize(.small)
  }
}

/// The note and the photos, one press away from the cover.
struct FinishMoreButton: View {
  @Environment(SchoolRouter.self) private var router

  let question: FinishQuestion

  var body: some View {
    MoreButton(question: question) {
      router.show(sheet: FinishPage(question: question, asks: false))
    }
  }
}

/// With a check once something was written or photographed.
private struct MoreButton: View {
  let question: FinishQuestion
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      HStack(spacing: 4) {
        if question.hasMore { Image(systemName: "checkmark").accessibilityHidden(true) }
        if question.takesPhotos {
          Text(
            "Note or photo", tableName: "Today",
            comment: "[button] Opens where a teacher writes a note or takes photos of the board.")
        } else {
          Text(
            "Note", tableName: "Today",
            comment: "[button] Opens where a teacher writes a note.")
        }
      }
    }
    .buttonStyle(.ghost)
    .buttonTone(.quiet)
    .controlSize(.small)
  }
}

private struct FinishMoreSheet: View {
  @Environment(\.dismiss) private var dismiss

  let question: FinishQuestion

  var body: some View {
    DetailsSheet(title: FinishMore.title) {
      FinishMore(question: question)
    } footer: {
      Button {
        dismiss()
      } label: {
        Text(
          "Done", tableName: "Teacher",
          comment: "[button] Ends what a person was doing and closes it.")
      }
      .buttonStyle(.mainAction)
    }
  }
}

/// For whoever gives the next class, and whoever was away.
private struct FinishMore: View {
  private static let mostWords = 1000
  static let title = Text(
    "For next class", tableName: "Today",
    comment: "What a teacher writes at the end of a class for whoever gives the next one.")

  @Bindable var question: FinishQuestion
  @State private var way: FileWay?

  var body: some View {
    Section {
      WritingField(text: $question.note, limit: Self.mostWords, prompt: Self.title)
        .listBlock()
    }
    .picksFiles($way, add: add)

    if question.takesPhotos { Section { photos.listBlock() } }
  }

  /// The camera, then what it took, none of it sent yet.
  private var photos: some View {
    let board = question.board

    return BoardTiles {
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
    let board = question.board
    Task { for read in picked { board.add(await read()) } }
  }
}

/// The same question about a class that's over, from its card. Without `asks` it's only the note and the
/// photos, whose question is on the cover.
struct FinishPage: SchoolPage {
  let question: FinishQuestion
  var asks = true

  static func == (one: Self, other: Self) -> Bool {
    one.question === other.question && one.asks == other.asks
  }
  func hash(into hasher: inout Hasher) {
    hasher.combine(ObjectIdentifier(question))
    hasher.combine(asks)
  }

  var failureScreen: FailureScreen { .today }
  @ViewBuilder var screen: some View {
    if asks { FinishSheet(question: question) } else { FinishMoreSheet(question: question) }
  }
}

private struct FinishSheet: View {
  @Environment(\.dismiss) private var dismiss
  @State private var showsMore = false

  let question: FinishQuestion

  var body: some View {
    let meeting = question.meeting
    let topic = meeting.plans.compactMap(\.title).joined(separator: ", ")

    DetailsSheet(
      title: Text(verbatim: question.title), note: question.problem.map { BarNote($0) }
    ) {
      Section {
        VStack(alignment: .leading, spacing: 16) {
          Text(verbatim: [meeting.className, topic].filter { !$0.isEmpty }.joined(separator: ", "))
            .typeStyle(.reading)
            .foregroundStyle(.mutedForeground)
          SharedButtonRow { FinishAnswers(question: question) { dismiss() } }
            .controlSize(.large)
          HStack(spacing: 4) {
            if question.isPlanned { NoClassButton(question: question) { dismiss() } }
            if !showsMore {
              MoreButton(question: question) { showsMore = true }
            }
          }
          .frame(maxWidth: .infinity)
        }
        .listBlock()
      }
      if showsMore { FinishMore(question: question) }
    } footer: {
      EmptyView()
    }
  }
}
