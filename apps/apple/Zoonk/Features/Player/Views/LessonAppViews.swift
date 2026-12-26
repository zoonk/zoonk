import SwiftUI

/// What Zoonk draws around the lesson the shared player plays.
@MainActor
struct LessonAppViews {
  let store: LessonPlayerStore
  let visit: LearnerLessonVisit
  let ending: LessonEndSlot?
  let isHosted: Bool
  /// A tap that writes, reads or opens a lesson that isn't written yet, which can wait for minutes.
  let waits: ScreenTasks
  let report: (FeedbackContext) -> Void

  init(
    store: LessonPlayerStore, visit: LearnerLessonVisit, ending: LessonEndSlot?, isHosted: Bool,
    waits: ScreenTasks, report: @escaping (FeedbackContext) -> Void
  ) {
    self.store = store
    self.visit = visit
    self.ending = ending
    self.isHosted = isHosted
    self.waits = waits
    self.report = report
  }

  /// Nobody but Zoonk reads a learner's answer.
  nonisolated static var waitingVerdict: LessonVerdict? { nil }

  /// A saved lesson tells its story, whose bar holds only the way out and its dots.
  var endIsStory: Bool { true }
  /// A host's end titles the screen with the lesson's own name.
  var endShowsTitle: Bool { ending != nil }

  /// The lesson's own page while nobody has written it, whose stage has the title.
  var unwrittenHasTitle: Bool { !visit.holdsLessonOne }

  /// A save is made from the active goal, so there's no bookmark without one.
  var savesLessons: Bool { !isHosted && visit.goalID != nil }

  /// Main's bookmark before "…", while playing. It holds its place while the run says whether the
  /// learner saved the lesson (`saved` nil), so the bar never moves as it answers.
  func saveButton(for lesson: PlayableLesson) -> some View {
    LearnerLessonSave(lesson: lesson, goalID: visit.goalID ?? "")
  }

  @ViewBuilder
  func reportItem(for step: LessonStep) -> some View {
    if !isHosted {
      ReportProblemItem {
        report(FeedbackContext(contentID: step.id, contentKind: .step, screen: "lesson-step"))
      }
    }
  }

  func refused(_ refusal: LessonRunRefusal, retry: @escaping () -> Void) -> some View {
    LessonUnavailableView(refusal: refusal, retry: retry)
  }

  func sessionRequired(_ outline: LessonOutline?) -> some View {
    LessonGuestGateView(outline: outline)
  }

  var setupRequired: some View {
    LearnerLessonSetup(goalID: visit.setupGoalID)
  }

  func notWritten(_ outline: LessonOutline) -> some View {
    LearnerLessonWait(store: store, visit: visit, outline: outline, waits: waits)
  }

  func end(
    _ completion: LessonPlayerState.Completion, state: LessonPlayerState,
    finish: @escaping () -> Void, close: @escaping () -> Void
  ) -> some View {
    LearnerLessonEnd(
      store: store, visit: visit, state: state, completion: completion, ending: ending,
      finish: finish, close: close)
  }

  /// Leaving a set's story leaves the session under it too.
  func closesStory(_ summary: LessonCompletionSummary?) -> Bool {
    summary?.block != nil && visit.leaveSession()
  }
}

extension View {
  /// The lesson's "…", with skipping the set's stop it was opened for.
  func lessonOptions<Items: View>(
    _ app: LessonAppViews, isShown: Bool, isCompleted: Bool, label: Text,
    @ViewBuilder items: () -> Items
  ) -> some View {
    studySkipOptions(
      isCompleted ? nil : app.visit.blockID.map { .task(blockID: $0) }, showsOptions: isShown,
      label: label, options: items)
  }

  func lessonSaves(_ app: LessonAppViews) -> some View {
    lessonSaveVisit()
  }
}

private struct LearnerLessonSave: View {
  @Environment(SavedLessonsStore.self) private var savedLessons: SavedLessonsStore?

  let lesson: PlayableLesson
  let goalID: String

  var body: some View {
    LessonSaveButton(
      target: LessonSaveTarget(
        lessonId: lesson.id, title: lesson.title, chapterTitle: lesson.chapterTitle),
      goalId: goalID, server: savedLessons?.runSaved(lessonId: lesson.id) ?? lesson.saved)
  }
}

/// The goal's setup asks for something first, so it opens in the lesson's place.
private struct LearnerLessonSetup: View {
  @Environment(AppRouter.self) private var router

  let goalID: String?

  var body: some View {
    PageLoading()
      .onAppear {
        router.dismissTask()
        if let goalID {
          router.open(.goalSetup(goalId: goalID))
        } else {
          router.showRoot(of: .today)
        }
      }
  }
}

private struct LearnerLessonWait: View {
  let store: LessonPlayerStore
  let visit: LearnerLessonVisit
  let outline: LessonOutline
  let waits: ScreenTasks

  var body: some View {
    if visit.holdsLessonOne {
      WaitHold(isReady: visit.writing == .written, announcement: .lessonOneReady) { stage in
        switch stage {
        case .waiting(let holding):
          FirstLessonWaitView(
            outline: outline, writing: visit.writing,
            progress: visit.writingProgress, goalID: visit.goalID,
            holding: holding, write: write
          )
          .lonePage()
        case .ready:
          PageLoading()
        }
      } onMoveOn: {
        waits.run {
          if visit.writing == .written { await store.load(refresh: true) }
        }
      }
    } else {
      LessonWaitingView(
        outline: outline, writing: visit.writing,
        progress: visit.writingProgress, alternative: visit.alternative, goalID: visit.goalID,
        write: write
      )
      .lonePage()
    }
  }

  private func write() {
    waits.run { await store.follow(visit.writeLesson()) }
  }
}

private struct LearnerLessonEnd: View {
  @Environment(LearnerSummaryStore.self) private var learnerSummary: LearnerSummaryStore?
  @Environment(GoalContentStore.self) private var goalContent

  let store: LessonPlayerStore
  let visit: LearnerLessonVisit
  let state: LessonPlayerState
  let completion: LessonPlayerState.Completion
  let ending: LessonEndSlot?
  let finish: () -> Void
  let close: () -> Void

  var body: some View {
    let chapter = completionChapter
    let next = store.lesson.flatMap { chapter?.value?.nextPlannedLesson(after: $0.id) }

    LessonCompletionView(
      completion: completion, correct: state.correctCount, answered: state.answeredCount,
      soundsEnabled: store.soundsEnabled,
      guestEnding: guestEnding, triedGoalID: visit.tried?.goalID,
      chapterRoute: chapter?.value.map(chapterRoute),
      nextLessonID: next?.lessonId,
      isChapterLoading: chapter?.state == .idle || chapter?.state == .loading,
      lesson: store.lesson,
      ending: ending,
      dismissPlacementOffer: { await visit.dismissPlacementOffer(runID: store.state?.runId) },
      finish: finish, close: close
    )
    .loads(chapter.map { [$0] } ?? [], refreshable: false)
  }

  private var completionChapter: Resource<GoalChapter>? {
    guard ending == nil, !visit.endsAsGuest, visit.studySessionID == nil,
      completion.summary?.block == nil, completion.summary?.isFirstCompletion == true,
      let goalID = visit.goalID, let chapterID = store.lesson?.chapterID
    else { return nil }

    return goalContent.chapter(goalId: goalID, chapterId: chapterID)
  }

  private func chapterRoute(_ chapter: GoalChapter) -> AppRoute {
    let id = chapter.chapter.chapterId
    return learnerSummary?.summary.value?.shownGoal?.kind == .language
      ? .languageUnit(chapterId: id) : .chapter(chapterId: id)
  }

  private var guestEnding: LessonGuestEnding? {
    guard visit.endsAsGuest || visit.endsAsTried, let lesson = store.lesson else {
      return nil
    }

    return LessonGuestEnding(lessonTitle: lesson.title, fit: visit.fit, isTried: visit.endsAsTried)
  }
}
