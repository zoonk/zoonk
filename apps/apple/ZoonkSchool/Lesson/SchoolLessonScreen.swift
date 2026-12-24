import SwiftUI
import Synchronization

/// The lesson a class was given, played by the player both apps share.
struct SchoolLessonScreen: View {
  @State private var store: LessonPlayerStore

  init(given: GivenLesson, client: SchoolsClient, cache: SchoolCache) {
    _store = State(initialValue: Self.store(given: given, client: client, cache: cache))
  }

  var body: some View {
    LessonPlayerView(store: store, app: LessonAppViews(store: store))
      .environment(\.activityRenderers, .app)
  }

  private static func store(
    given: GivenLesson, client: SchoolsClient, cache: SchoolCache
  ) -> LessonPlayerStore {
    let visit = SchoolLessonVisit(given: given, api: SchoolLessonAPI(client: client), cache: cache)

    return LessonPlayerStore(
      lessonId: given.lessonID, services: visit, lessonResource: visit.lesson(),
      // A tablet goes from hand to hand, so "I can't talk now" and the like last for one visit.
      choices: .forOneVisit(), canRecord: false)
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
