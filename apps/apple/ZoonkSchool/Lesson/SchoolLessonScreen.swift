import SwiftUI
import Synchronization

/// The lesson a class was given, played by the player both apps share.
struct SchoolLessonScreen: View {
  let work: GivenWork
  let student: StudentStore

  @State private var visit: SchoolLessonVisit
  @State private var store: LessonPlayerStore
  @State private var signing = SigningChoice()

  init(work: GivenWork, student: StudentStore) {
    self.work = work
    self.student = student
    let visit = SchoolLessonVisit(work: work, student: student)
    _visit = State(initialValue: visit)
    _store = State(initialValue: Self.store(visit, work: work, student: student))
  }

  var body: some View {
    LessonPlayerView(
      store: store,
      app: LessonAppViews(
        store: store, signing: signing, assignmentID: work.lesson.assignmentID)
    )
    .environment(\.activityRenderers, .app)
    .environment(\.spokenAnswerRecording, .school(visit))
    .signed(signing, words: words)
    .measuresWindow()
    .task { await student.nextOnPath[work.lesson.assignmentID].prepare() }
    .onChange(of: student.lessonFacts[work.lesson]?.signing, initial: true) { _, offer in
      signing.take(offer, student)
    }
  }

  /// Of the screen they're on, while there's one to answer or read.
  private var words: String? {
    guard let state = store.state, state.phase != .completed else { return nil }
    return state.currentStep.flatMap(SignedWords.of)
  }

  private static func store(_ visit: SchoolLessonVisit, work: GivenWork, student: StudentStore)
    -> LessonPlayerStore
  {
    LessonPlayerStore(
      lessonId: work.lesson.lessonID, services: visit,
      lessonResource: student.lesson[work.lesson],
      // A tablet goes from hand to hand, so "I can't talk now" and the like last for one visit.
      choices: .forOneVisit(), canRecord: SchoolMicrophone.hasOne,
      defaults: student.lessons.lessons(of: student.cache.session.current?.ownerID ?? ""))
  }
}

extension SpokenAnswerRecording {
  fileprivate static func school(_ visit: SchoolLessonVisit) -> SpokenAnswerRecording {
    SpokenAnswerRecording { context in
      AnyView(SchoolLineRecorder(context: context, visit: visit))
    }
  }
}

private struct SchoolLineRecorder: View {
  let context: SpokenAnswerContext
  let visit: SchoolLessonVisit

  var body: some View {
    if !context.isLocked {
      VoiceAnswerRecorder<HeardLine>(
        grade: { recording in
          guard visit.isHeard else { return .graded(.unheard) }
          guard await context.waitForRun() else { return .failed }
          return await visit.hear(recording, stepID: context.stepId, usedHelp: context.usedHelp)
        },
        onGraded: { line, recording in
          switch line {
          case .graded(let grade):
            context.onGraded(
              SpokenAnswerVerdict(
                grade, dispute: visit.dispute(of: grade, audio: recording.audio)))
          case .unheard: context.onUnheard(recording)
          }
        },
        onCheckingChanged: context.onCheckingChanged)
    }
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
