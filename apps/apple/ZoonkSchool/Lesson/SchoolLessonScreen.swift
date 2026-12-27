import SwiftUI
import Synchronization

/// The lesson a class was given, played by the player both apps share.
struct SchoolLessonScreen: View {
  let work: GivenWork
  let student: StudentStore

  @State private var store: LessonPlayerStore
  @State private var signing = SigningChoice()

  init(work: GivenWork, student: StudentStore) {
    self.work = work
    self.student = student
    _store = State(initialValue: Self.store(work: work, student: student))
  }

  var body: some View {
    LessonPlayerView(store: store, app: LessonAppViews(store: store, signing: signing))
      .environment(\.activityRenderers, .app)
      .signed(signing, words: words)
      .measuresWindow()
      .onChange(of: student.lessonFacts[work.lesson]?.signing, initial: true) { _, offer in
        signing.take(offer, student)
      }
  }

  /// Of the screen they're on, while there's one to answer or read.
  private var words: String? {
    guard let state = store.state, state.phase != .completed else { return nil }
    return state.currentStep.flatMap(SignedWords.of)
  }

  private static func store(work: GivenWork, student: StudentStore) -> LessonPlayerStore {
    LessonPlayerStore(
      lessonId: work.lesson.lessonID, services: SchoolLessonVisit(work: work, student: student),
      lessonResource: student.lesson[work.lesson],
      // A tablet goes from hand to hand, so "I can't talk now" and the like last for one visit.
      choices: .forOneVisit(), canRecord: false,
      defaults: student.lessons.lessons(of: student.cache.session.current?.ownerID ?? ""))
  }
}

extension LessonTodayChoices {
  fileprivate static func forOneVisit() -> LessonTodayChoices {
    let chosen = VisitChoices()

    return LessonTodayChoices(
      today: { "visit" }, read: { choice in chosen.read(choice) },
      write: { choice, value in chosen.write(choice, value) })
  }
}

private final class VisitChoices: Sendable {
  private let chosen = Mutex<[LessonTodayChoices.Choice: String]>([:])

  func read(_ choice: LessonTodayChoices.Choice) -> String? {
    chosen.withLock { $0[choice] }
  }

  func write(_ choice: LessonTodayChoices.Choice, _ value: String?) {
    chosen.withLock { $0[choice] = value }
  }
}
