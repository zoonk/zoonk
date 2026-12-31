import SwiftUI

@MainActor
final class LessonPlayerDependencies {
  let api: LessonPlayerAPI
  let cache: AppCache
  let preferences: Resource<LearningPreferences>
  let saveSounds: @MainActor (Bool) async -> Bool
  /// False when it didn't save.
  let saveReadingScript: @MainActor (ReadingScript, _ language: String) async -> Bool
  let blockFinished: @MainActor (_ sessionID: String, BlockMoment) -> Void
  let runStarting: @MainActor (_ lessonID: String) -> @MainActor (_ saved: Bool) -> Void
  /// Starts a set's stop, as Learn's tap does, and says what opens it.
  let startStop: @MainActor (StopPlace) async -> MutationResult<StudyDestination>
  private var lessons: [String: Resource<LessonLoad>] = [:]

  init(
    api: LessonPlayerAPI, cache: AppCache, preferences: Resource<LearningPreferences>,
    saveSounds: @escaping @MainActor (Bool) async -> Bool,
    saveReadingScript: @escaping @MainActor (ReadingScript, String) async -> Bool,
    blockFinished: @escaping @MainActor (_ sessionID: String, BlockMoment) -> Void,
    runStarting: @escaping @MainActor (_ lessonID: String) -> @MainActor (_ saved: Bool) -> Void,
    startStop: @escaping @MainActor (StopPlace) async -> MutationResult<StudyDestination>
  ) {
    self.api = api
    self.cache = cache
    self.preferences = preferences
    self.saveSounds = saveSounds
    self.saveReadingScript = saveReadingScript
    self.blockFinished = blockFinished
    self.runStarting = runStarting
    self.startStop = startStop
  }

  func apply(
    _ answer: Components.Schemas.TeachingChangeDecision, in lessonId: String, to stepId: String
  ) {
    for resource in lessons.values {
      guard case .ready(let lesson) = resource.value, lesson.id == lessonId else { continue }
      resource.update { $0.applying(answer, to: stepId) }
      if answer.change.status == .undone { resource.invalidate() }
    }
  }

  /// A host that plays the lesson its own way, as an explanation, reshapes what's played; the tutor's
  /// suggestions still come with the lesson.
  func lesson(id: String, hostedAs host: LessonHost? = nil) -> Resource<LessonLoad> {
    let key = host.map { "\($0.title):\(id)" } ?? id
    // A lesson follows the learner's goals and active goal: a language plan's skipped activities, and
    // the active goal's versions for a lesson in no plan. A language lesson opens with the words due
    // back, which every lesson, Review and notebook answer can move.
    return lessons.kept(key) {
      cache.resource(
        audience: .viewer, domains: [.goals, .learnerModel, .learningProfile, .lessonProgress(id)]
      ) { [api] session in
        let load = try await api.getLesson(id: id, token: session?.bearerToken)
        guard let host, case .ready(let lesson) = load else { return load }
        return .ready(
          PlayableLesson(
            id: lesson.id, title: host.title, language: lesson.language,
            targetLanguage: lesson.targetLanguage, chapterTitle: lesson.chapterTitle,
            steps: host.steps, drawing: host.drawing, icons: host.icons, summary: lesson.summary,
            tutorSuggestions: lesson.tutorSuggestions,
            appliedFigures: lesson.appliedFigures, pendingChangeId: lesson.pendingChangeId))
      }
    }
  }
}

/// What a host plays of a lesson: an explanation goes by its question's title, as Learn names it,
/// and leaves out the summary it shows as its recap.
struct LessonHost: Sendable {
  let title: String
  let steps: [LessonStep]
  var drawing: LessonDrawing?
  var icons: [String: LessonIcon?]?
}

extension EnvironmentValues {
  @Entry var lessonPlayer: LessonPlayerDependencies?
}

struct LessonPlayerScreen: View {
  @Environment(\.lessonPlayer) private var player
  @Environment(\.spokenAnswerRecording) private var recording

  let lessonId: String
  var sessionId: String?
  var fromCatalog = false
  var activated = false
  var blockId: String?
  var stop: StopPlace?
  var firstAnswer: String?
  var tried: TriedLesson?
  var goalId: String?
  var host: LessonHost?
  var ending: LessonEndSlot?
  @Environment(AppRouter.self) private var router

  var body: some View {
    if let player {
      LearnerLesson(store: store(player), ending: ending, isHosted: host != nil)
        .id(lessonId)
    }
  }

  private func store(_ player: LessonPlayerDependencies) -> LessonPlayerStore {
    let router = router
    var opensStop: (@MainActor () async -> MutationResult<StudyDestination>)?

    if let stop {
      opensStop = { await player.startStop(stop) }
    }

    return LessonPlayerStore(
      lessonId: lessonId,
      services: LearnerLessonVisit(
        lessonID: lessonId, studySessionID: sessionId, blockID: blockId, fromCatalog: fromCatalog,
        tried: tried, startsForGoalID: goalId ?? tried?.goalID, dependencies: player,
        lessonFinished: router.ratings.lessonFinished,
        leaveTask: router.leaveTask, opensStop: opensStop,
        opensElsewhere: { destination in
          // What the stop opens instead starts from Learn, as the tap would have opened it.
          router.showRoot(of: .learn)
          router.openStudy(destination)
        }),
      lessonResource: player.lesson(id: lessonId, hostedAs: host),
      firstAnswer: firstAnswer, activated: activated, canRecord: recording.input != nil)
  }
}

/// The shared player with what's around a lesson for the learner: its writing, their goal's clock
/// and the story it ends on.
private struct LearnerLesson: View {
  @Environment(\.scenePhase) private var scenePhase
  @Environment(LearnerSummaryStore.self) private var learnerSummary: LearnerSummaryStore?
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(ReadyLessonsStore.self) private var readyLessons
  @State private var store: LessonPlayerStore
  /// The screen the open form reports, kept while it's open, so the next screen doesn't change it.
  @State private var reportedStep: FeedbackContext?
  @State private var waits = ScreenTasks()
  let ending: LessonEndSlot?
  /// True where a host plays the lesson its own way, as an explanation: it saves no lesson and
  /// reports no screen, as main's.
  let isHosted: Bool

  init(store: LessonPlayerStore, ending: LessonEndSlot?, isHosted: Bool) {
    _store = State(initialValue: store)
    self.ending = ending
    self.isHosted = isHosted
  }

  var body: some View {
    if let visit = store.services as? LearnerLessonVisit {
      LessonPlayerView(
        store: store,
        app: LessonAppViews(
          store: store, visit: visit, ending: ending, isHosted: isHosted, waits: waits
        ) {
          reportedStep = $0
        }
      )
      .environment(\.lessonVisit, visit)
      .reportProblemSheet($reportedStep)
      .onChange(of: scenePhase) { _, phase in
        guard phase == .active, case .notWritten = store.screen else { return }
        waits.run { await store.follow(visit.readFailedWritingAgain()) }
      }
      .onDisappear { waits.cancel() }
      // A visitor who starts the lesson as a guest gets the session first and the summary after it.
      .onChange(of: learnerSummary?.summary.value?.identity.isAnonymous, initial: true) {
        _, isAnonymous in
        visit.isGuest = isAnonymous == true
      }
      .onChange(of: holdsFirstLesson, initial: true) { _, holds in
        visit.holdsWritten = holds
      }
      .loads(activeSetup.map { [$0] } ?? [], refreshable: false)
      .loads(
        activeSetup?.value.map { [readyLessons.lessons(ReadyLessonsQuery(goalID: $0.goal.id))] }
          ?? [],
        refreshable: false
      )
      .onChange(of: learnerSummary?.summary.value?.activeGoalID, initial: true) { _, goalID in
        visit.goalID = goalID

        if scenePhase == .active, store.state?.currentStep != nil {
          visit.reportFirstScene()
        }
      }
      .onChange(
        of: FirstScene(shown: store.state?.currentStep != nil, phase: scenePhase), initial: true
      ) {
        _, scene in
        if scene.shown, scene.phase == .active {
          visit.reportFirstScene()
        }
      }
    }
  }

  /// The active goal's setup, read only while this lesson waits: is this its lesson 1?
  private var activeSetup: Resource<GoalOnboarding>? {
    guard case .notWritten = store.screen, let goalID = learnerSummary?.summary.value?.activeGoalID
    else { return nil }
    return onboarding.onboarding(goalID: goalID)
  }

  /// Main's: only a goal's lesson 1, asked for, with lessons to try, waits for Start.
  private var holdsFirstLesson: Bool {
    guard let setup = activeSetup?.value, setup.firstLesson?.value1.id == store.lessonId else {
      return false
    }
    return readyLessons.lessons(ReadyLessonsQuery(goalID: setup.goal.id)).value?.lessons.isEmpty
      == false
  }
}

private struct FirstScene: Equatable {
  let shown: Bool
  let phase: ScenePhase
}
