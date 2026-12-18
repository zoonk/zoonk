import SwiftUI

/// How a test-out opens: the learner's tap on an offer starts one (or goes on with their open one
/// of that scope), and an address opens a sitting by its id.
enum TestOutOpening: Hashable, Sendable {
  case start(TestOutScope)
  case sitting(id: String)
}

/// One test-out, of a chapter or of a language level. Main's `/test-out/[testOutId]` page.
struct TestOutScreen: View {
  let opening: TestOutOpening

  /// Main keeps the sitting in its address, so a reload opens it again. The window keeps the same
  /// address and opens it when the system relaunches the app.
  static let openSittingKey = "testOut.openSitting"

  static func address(testOutId: String) -> URL? {
    URL(string: "https://www.zoonk.com/test-out/\(testOutId)")
  }

  @SceneStorage(TestOutScreen.openSittingKey) private var openSitting: URL?

  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @Environment(\.practiceHooks) private var hooks
  @Environment(LearnerSummaryStore.self) private var summary
  @Environment(\.dismiss) private var dismiss
  @Environment(\.locale) private var locale
  @State private var visit = TestOutVisit()
  @State private var showsSaveReport = false
  @AccessibilityFocusState private var nothingToSkipFocused: Bool

  private var goalId: String? { summary.summary.value?.activeGoalID }

  var body: some View {
    NavigationStack {
      content
        .testTask(
          name: Text(
            "Test", tableName: "Practice", comment: "[step-kind] Names a test-out's screen")
        ) {
          dismiss()
        }
    }
    .onChange(of: visit.sitting?.id) { _, id in
      openSitting = id.flatMap { Self.address(testOutId: $0) }
    }
    .onDisappear { openSitting = nil }
    .task(id: "\(session.authenticatedSession?.bearerToken ?? ""):\(goalId ?? "")") {
      guard let goalId else { return }
      visit = TestOutVisit()
      await visit.open(opening, goalId: goalId, practice: practice, session: session)
    }
    .clearsRefusal { visit.clearStartFailure() }
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: "test-out", reportType: .saveFailure), isReport: true)
  }

  @ViewBuilder
  private var content: some View {
    switch visit.load {
    case .loading where summary.summary.value != nil && goalId == nil:
      PracticeRedirect { hooks.navigate(.today) }
    case .loading:
      PageLoading()
    case .failed(let error):
      PracticeLoadFailureView(error: error) {
        guard let goalId else { return }
        Task { await visit.open(opening, goalId: goalId, practice: practice, session: session) }
      }
    case .nothingToSkip:
      StateMessage {
        Label {
          Text(
            "Nothing to skip", tableName: "Practice",
            comment: "A test-out with no lessons left to skip.")
        } icon: {
          Image(systemName: "checkmark.circle")
        }
      } description: {
        Text(
          "Your plan already skips it.", tableName: "Practice",
          comment: "Why a test-out has nothing to skip.")
      }
      .accessibilityElement(children: .combine)
      .accessibilityFocused($nothingToSkipFocused)
      .onAppear { nothingToSkipFocused = true }
      .lonePage()
    case .preparing:
      PracticeQuestionsPreparingView(
        topic: topic, isStarting: visit.isStarting, isWriting: visit.isWriting,
        failure: visit.startFailure
      ) {
        guard let goalId else { return }
        Task {
          await visit.startAgain(opening, goalId: goalId, practice: practice, session: session)
        }
      }
    case .ready(let sitting):
      if let result = sitting.sitting.result {
        TestOutResultView(
          result: result.value1, celebration: visit.celebration,
          onboardingMissions: visit.onboardingMissions, sittingId: sitting.id, goalId: goalId,
          undo: visit.undo,
          onUndo: { changeId in
            guard let goalId else { return }
            Task { await visit.undoSkip(changeId, goalId: goalId, practice: practice) }
          },
          onContinue: { dismiss() })
      } else {
        TestOutRun(
          title: String(localized: "Test: \(topic)", table: "Practice"), sittingID: sitting.id,
          questions: sitting.questions, labels: sitting.labels,
          lessonsAhead: sitting.sitting.lessonsAhead, given: visit.given,
          isPending: visit.isPending, failures: visit.failures,
          onReport: { showsSaveReport = true },
          onAnswer: { answer in
            guard let goalId else { return }
            visit.answer(answer, goalId: goalId, practice: practice)
          },
          onRetry: {
            guard let goalId else { return }
            visit.retry(goalId: goalId, practice: practice)
          },
          onStop: {
            guard let goalId else { return }
            visit.stop(goalId: goalId, practice: practice)
          })
      }
    }
  }

  /// "Photosynthesis", "Spanish B2": a chapter by its name, a level with its language.
  private var topic: String {
    guard let sitting = visit.sitting?.sitting else { return "" }

    if let level = sitting.level?.rawValue, let language = sitting.targetLanguage {
      return "\(locale.languageTitle(language)) \(level)"
    }

    return sitting.chapterTitle ?? ""
  }
}

/// The test's score, then what it earned; undoing the skip takes the finished chapter back. A
/// result opened again was celebrated when it was sent, so it opens without Done's sound.
private struct TestOutResultView: View {
  let result: Components.Schemas.TestOutResult
  let celebration: Components.Schemas.TestOut.CelebrationPayload?
  /// The missions this visit's finish ended; none for a result opened again.
  let onboardingMissions: OnboardingMissions?
  let sittingId: String
  let goalId: String?
  let undo: TestOutVisit.Undo
  let onUndo: (String) -> Void
  let onContinue: () -> Void

  private var undone: Bool { undo == .done || (result.undone && undo == .idle) }

  var body: some View {
    let chapter = undone ? nil : celebration?.finishedChapter?.value1

    ResultStory(
      earned: StoryBeat.earned(
        from: celebration.flatMap { DayResult($0) },
        chapter: chapter.map { ($0.chapterId, $0.title) }, id: "testOut:\(sittingId)"
      ).telling(onboardingMissions),
      goalID: chapter?.goalId ?? goalId,
      openingSound: celebration != nil
    ) { page in
      resultPage(next: page.next)
        .taskProgressBar(page.dots)
    } wayOn: {
      continueButton
    }
  }

  private var continueButton: some View {
    PracticeMainButton(title: LocalizedStringResource("Continue", table: "Practice")) {
      onContinue()
    }
  }

  private func resultPage(next: (() -> Void)?) -> some View {
    PracticeTaskLayout(isResult: true) {
      PracticeResultTitle(title: undone ? detail : title, detail: undone ? nil : detail)
      VStack(alignment: .leading, spacing: 12) {
        PracticeResultNumbers(
          correct: stoppedEarly ? nil : result.correct, total: result.total, facts: facts)
        if result.total > 0 {
          Meter(
            value: Double(stoppedEarly ? result.answered : result.correct),
            total: Double(result.total)
          )
          .accessibilityHidden(true)
        }
      }
    } response: {
      if undo == .failed {
        FailureLine(
          message: LocalizedStringResource(
            "We couldn’t put the lessons back. Try again.", table: "Practice",
            comment: "Undoing a test-out's skip failed.")
        )
        .typeStyle(.body)
      }
    } actions: {
      if let changeId = result.changeId, !undone {
        BusyButton(isBusy: undo == .pending, icon: .undo) {
          onUndo(changeId)
        } label: {
          Text(
            "Undo", tableName: "Practice",
            comment: "Puts a test-out's skipped lessons back in the plan.")
        }
        .buttonStyle(.outline)
        .controlSize(.large)
        .buttonSizing(.flexible)
      }

      if let next {
        ResultContinueButton(action: next)
      } else {
        continueButton
      }
    }
    .announcesStatus(String(localized: detail))
  }

  private var stoppedEarly: Bool { result.answered < result.total }

  private var title: LocalizedStringResource {
    if result.passed {
      return LocalizedStringResource("You passed the test", table: "Practice")
    }

    return stoppedEarly
      ? LocalizedStringResource(
        "Your answers are saved", table: "Practice",
        comment: "A test's result after the learner stopped it early.")
      : LocalizedStringResource(
        "Your next lessons", table: "Practice",
        comment: "How a test affects the lessons in the learner’s plan.")
  }

  private var facts: [String] {
    guard stoppedEarly else { return [] }
    return [
      String(
        localized: "\(result.answered) of \(result.total) answered", table: "Practice",
        locale: .appLanguage,
        comment: "A test stopped early: the questions answered of its questions."),
      String(
        localized: "\(result.correct) right", table: "Practice", locale: .appLanguage,
        comment: "A test stopped early: how many of its answers were right."),
    ]
  }

  private var detail: LocalizedStringResource {
    if undone {
      return result.lessonsSkipped == 1
        ? LocalizedStringResource(
          "The lesson is back in your plan.", table: "Practice",
          comment: "After undoing a test-out's skip of one lesson.")
        : LocalizedStringResource(
          "The lessons are back in your plan.", table: "Practice",
          comment: "After undoing a test-out's skip.")
    }

    if !result.passed, result.lessonsSkipped == 0 {
      return LocalizedStringResource(
        "These lessons stay in your plan, and your answers help them start in the right place.",
        table: "Practice")
    }

    return result.lessonsSkipped == 0
      ? LocalizedStringResource(
        "Your plan already skips it.", table: "Practice",
        comment:
          "A passed test-out that skipped nothing new. \"It\" is what the test covered: a chapter or a level."
      )
      : LocalizedStringResource(
        "Your plan skips \(result.lessonsSkipped) lessons you already know.", table: "Practice",
        locale: .appLanguage, comment: "How many lessons a test-out skipped.")
  }
}

/// A visit's sitting and its saves. Each answer is saved in order as it's given, on purpose, so a
/// learner who leaves keeps what they answered; the finish goes once every answer is saved.
@MainActor
@Observable
final class TestOutVisit {
  enum Load: Equatable {
    case loading
    case failed(APIError)
    case nothingToSkip
    /// No questions yet: Start writes them, or they're being written.
    case preparing
    case ready(TestOutSitting)
  }

  enum Undo: Equatable { case done, failed, idle, pending }

  private(set) var load = Load.loading
  private(set) var isStarting = false
  private(set) var isWriting = false
  private(set) var startFailure: (any Error)?
  /// Answers given, saved or on their way: the next question is `questions[given]`.
  private(set) var given = 0
  private(set) var saveFailures = 0
  private(set) var finishFailures = 0
  private(set) var isSaving = false
  private(set) var isFinishing = false
  /// What finishing earned, on the visit that finished it.
  private(set) var celebration: Components.Schemas.TestOut.CelebrationPayload?
  private(set) var onboardingMissions: OnboardingMissions?
  private(set) var undo = Undo.idle

  private var queue: [PracticeChoiceAnswer] = []
  private var finishesWhenSaved = false

  var sitting: TestOutSitting? {
    if case .ready(let sitting) = load { sitting } else { shown }
  }

  var failures: Int { max(saveFailures, finishFailures) }

  var isPending: Bool {
    if failures > 0 { return isSaving || isFinishing }
    return finishesWhenSaved || isFinishing
  }

  /// A sitting still waiting for its questions, kept for its title and its Start.
  private var shown: TestOutSitting?

  func clearStartFailure() {
    startFailure = nil
  }

  func open(
    _ opening: TestOutOpening, goalId: String, practice: PracticeStore, session: SessionStore
  ) async {
    switch opening {
    case .start(let scope):
      await start(scope, goalId: goalId, practice: practice, session: session)
    case .sitting(let id):
      await read(id, goalId: goalId, practice: practice, session: session)
    }
  }

  /// Start again from the preparing screen: by its scope, or the sitting's own.
  func startAgain(
    _ opening: TestOutOpening, goalId: String, practice: PracticeStore, session: SessionStore
  ) async {
    guard let scope = scope(opening) else { return }
    await start(scope, goalId: goalId, practice: practice, session: session)
  }

  func answer(_ answer: PracticeChoiceAnswer, goalId: String, practice: PracticeStore) {
    guard case .ready(let sitting) = load, given < sitting.questions.count else { return }

    given += 1
    queue.append(answer)

    if given >= sitting.questions.count {
      finishesWhenSaved = true
    }

    Task { await saveQueued(sitting.id, goalId: goalId, practice: practice) }
  }

  /// Try again: the answer that didn't save, or the finish.
  func retry(goalId: String, practice: PracticeStore) {
    guard case .ready(let sitting) = load else { return }

    Task {
      if saveFailures > 0 {
        await saveQueued(sitting.id, goalId: goalId, practice: practice)
      } else {
        await finish(sitting.id, goalId: goalId, practice: practice)
      }
    }
  }

  /// "Stop and use my answers": it ends once the answers given are saved.
  func stop(goalId: String, practice: PracticeStore) {
    guard case .ready(let sitting) = load else { return }

    finishesWhenSaved = true

    if !isSaving, queue.isEmpty {
      Task { await finish(sitting.id, goalId: goalId, practice: practice) }
    }
  }

  func undoSkip(_ changeId: String, goalId: String, practice: PracticeStore) async {
    undo = .pending

    switch await practice.write(
      .planChanged,
      { identity in
        try await practice.api.undoPlanChange(
          token: identity.bearerToken, goalId: goalId, changeId: changeId)
      })
    {
    case .done: undo = .done
    case .refused, .failed: undo = .failed
    case .obsolete: break
    }
  }

  private func scope(_ opening: TestOutOpening) -> TestOutScope? {
    if case .start(let scope) = opening {
      return scope
    }

    guard let sitting = shown?.sitting else { return nil }

    if let chapterId = sitting.chapterId {
      return .chapter(chapterId)
    }

    return sitting.level.map { .level($0.rawValue) }
  }

  private func read(
    _ id: String, goalId: String, practice: PracticeStore, session: SessionStore
  ) async {
    guard let identity = session.authenticatedSession else { return }

    do {
      let sitting = try await practice.api.testOut(
        token: identity.bearerToken, goalId: goalId, testOutId: id)
      guard session.authenticatedSession == identity else { return }
      show(sitting)
    } catch let error as APIError {
      if error == .unauthorized { await session.expire(identity) }
      load = .failed(error)
    } catch {
      load = .failed(.unavailable)
    }
  }

  /// The learner's tap opens the sitting; when its questions are missing the screen follows the
  /// run that writes them, then reads the sitting.
  private func start(
    _ scope: TestOutScope, goalId: String, practice: PracticeStore, session: SessionStore
  ) async {
    isStarting = true
    startFailure = nil
    defer {
      isStarting = false
      isWriting = false
    }

    switch await practice.write(
      .answered,
      { [weak self] identity -> TestOutStart in
        let start = try await practice.api.startTestOut(
          token: identity.bearerToken, goalId: goalId, scope: scope)

        if case .started(let sitting, let generationId?) = start {
          self?.shown = sitting
          self?.load = .preparing
          self?.isWriting = true
          try await practice.api.waitForQuestions(
            token: identity.bearerToken, generationId: generationId)
        }

        return start
      })
    {
    case .done(.nothingToSkip): load = .nothingToSkip
    case .done(.started(let sitting, let generationId)):
      if generationId == nil {
        show(sitting)
      } else {
        await read(sitting.id, goalId: goalId, practice: practice, session: session)
      }
    case .refused(let refusal):
      startFailure = refusal
      if load == .loading { load = .preparing }
    case .failed(let error):
      startFailure = error
      if load == .loading { load = .preparing }
    case .obsolete: break
    }
  }

  private func show(_ sitting: TestOutSitting) {
    shown = sitting
    given = sitting.sitting.answered

    // Every answer saved without a result: the finish didn't arrive, so it opens on its Try again.
    if sitting.sitting.result == nil, !sitting.questions.isEmpty, given >= sitting.questions.count {
      finishFailures = max(finishFailures, 1)
    }

    load = sitting.questions.isEmpty && sitting.sitting.result == nil ? .preparing : .ready(sitting)
  }

  private func saveQueued(_ testOutId: String, goalId: String, practice: PracticeStore) async {
    guard !isSaving else { return }

    isSaving = true

    while let next = queue.first {
      let write = await practice.write(
        .answered, onPurpose: true,
        { identity in
          try await practice.api.answerTestOut(
            token: identity.bearerToken, goalId: goalId, testOutId: testOutId, answer: next)
        })

      switch write {
      case .done:
        queue.removeFirst()
      case .refused, .failed:
        saveFailures += 1
        isSaving = false
        return
      case .obsolete:
        isSaving = false
        return
      }
    }

    saveFailures = 0
    isSaving = false

    if finishesWhenSaved {
      await finish(testOutId, goalId: goalId, practice: practice)
    }
  }

  private func finish(_ testOutId: String, goalId: String, practice: PracticeStore) async {
    guard !isFinishing else { return }

    isFinishing = true
    defer { isFinishing = false }

    switch await practice.write(
      .finished, onPurpose: true,
      { identity in
        try await practice.api.finishTestOut(
          token: identity.bearerToken, goalId: goalId, testOutId: testOutId)
      })
    {
    case .done(let finished):
      finishFailures = 0
      celebration = finished.sitting.celebration
      onboardingMissions = finished.sitting.onboardingMissions.flatMap {
        OnboardingMissions($0.value1)
      }
      show(finished)
    case .refused, .failed:
      finishFailures += 1
    case .obsolete:
      break
    }
  }
}
