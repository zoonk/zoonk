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

  @Environment(SessionStore.self) private var session
  @Environment(LearnerSummaryStore.self) private var summary
  @Environment(\.practiceHooks) private var hooks
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      Group {
        if let goalId = summary.summary.value?.activeGoalID {
          TestOutContent(opening: opening, goalId: goalId)
            .id(goalId)
            .id(session.authenticatedSession)
        } else if summary.summary.value != nil {
          PracticeRedirect { hooks.navigate(.today) }
        } else {
          ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        }
      }
      .testTask(
        name: Text(
          "Test", tableName: "Practice", comment: "[step-kind] Names a test-out's screen")
      ) {
        dismiss()
      }
    }
  }
}

private struct TestOutContent: View {
  let opening: TestOutOpening
  let goalId: String

  @SceneStorage(TestOutScreen.openSittingKey) private var openSitting: URL?
  @Environment(PracticeStore.self) private var practice
  @Environment(SessionStore.self) private var session
  @Environment(\.dismiss) private var dismiss
  @Environment(\.locale) private var locale
  @State private var visit = TestOutVisit()
  @State private var restart = VisitRequest<Void>()
  @State private var showsSaveReport = false
  @AccessibilityFocusState private var nothingToSkipFocused: Bool

  var body: some View {
    content
      .onChange(of: visit.sitting?.id) { _, id in
        if let id { openSitting = TestOutScreen.address(testOutId: id) }
      }
      .loads(visit.read.map { [$0] } ?? [], refreshable: false)
      .task {
        await visit.open(opening, goalId: goalId, practice: practice, session: session)
      }
      .onDisappear { restart.leave() }
      .clearsRefusal { visit.clearStartFailure() }
      .feedbackSheet(
        isPresented: $showsSaveReport,
        context: FeedbackContext(screen: "test-out", reportType: .saveFailure), isReport: true)
  }

  @ViewBuilder
  private var content: some View {
    switch visit.load {
    case .loading:
      ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
    case .failed(let error):
      PracticeLoadFailureView(error: error, reports: nil) {
        Task { await visit.read?.refresh() }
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
        restart.run {
          await visit.startAgain(opening, goalId: goalId, practice: practice, session: session)
          return nil
        }
      }
    case .ready(let sitting):
      if let result = sitting.sitting.result {
        TestOutResultView(
          result: result.value1, celebration: visit.celebration, sittingId: sitting.id,
          goalId: goalId,
          undo: visit.undo,
          onUndo: { changeId in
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
            visit.answer(answer, goalId: goalId, practice: practice)
          },
          onRetry: {
            visit.retry(goalId: goalId, practice: practice)
          },
          onStop: {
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
        chapter: chapter.map { ($0.chapterId, $0.title) }, id: "testOut:\(sittingId)"),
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
      PracticeResultTitle(title: title, detail: detail)
      PracticeResultNumbers(facts: facts)
    } response: {
      if undo == .failed {
        FailureLine(
          message: LocalizedStringResource(
            "We couldn't put the lessons back. Try again.", table: "Practice",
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
      : LocalizedStringResource("Not yet, and that's fine", table: "Practice")
  }

  /// A test stopped early counts against all its questions, so a right answer never reads as all.
  private var facts: [String] {
    guard stoppedEarly else {
      return [
        String(
          localized: "\(result.correct) of \(result.total) right", table: "Practice",
          locale: .appLanguage, comment: "A test-out's right answers out of its questions.")
      ]
    }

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
    case preparing(TestOutSitting?)
    case ready(TestOutSitting)

    static func opened(_ sitting: TestOutSitting) -> Self {
      sitting.questions.isEmpty && sitting.sitting.result == nil
        ? .preparing(sitting) : .ready(sitting)
    }
  }

  enum Undo: Equatable { case done, failed, idle, pending }

  private(set) var read: Resource<TestOutSitting>?
  private var started = Load.loading

  var load: Load {
    guard let read else { return started }
    switch read.state {
    case .loading, .idle: return .loading
    case .failed(let error): return .failed(error)
    case .empty: return .failed(.notFound)
    case .loaded(let sitting): return .opened(sitting)
    }
  }

  private(set) var isStarting = false
  private(set) var isWriting = false
  private(set) var startFailure: (any Error)?
  /// Answers given, saved or on their way: the next question is `questions[given]`.
  private var advancedTo: Int?
  var given: Int { advancedTo ?? sitting?.sitting.answered ?? 0 }
  private(set) var saveFailures = 0
  private(set) var finishFailures = 0
  private(set) var isSaving = false
  private(set) var isFinishing = false
  /// What finishing earned, on the visit that finished it.
  private(set) var celebration: Components.Schemas.TestOut.CelebrationPayload?
  private(set) var undo = Undo.idle

  private var queue: [PracticeChoiceAnswer] = []
  private var finishesWhenSaved = false

  var sitting: TestOutSitting? {
    switch load {
    case .ready(let sitting): sitting
    case .preparing(let sitting): sitting
    default: nil
    }
  }

  var failures: Int {
    // Reopened with every answer saved and no result: the finish needs a retry.
    if case .ready(let sitting) = load, sitting.sitting.result == nil,
      sitting.sitting.answered >= sitting.questions.count
    {
      return max(1, finishFailures)
    }

    return max(saveFailures, finishFailures)
  }

  var isPending: Bool {
    if failures > 0 { return isSaving || isFinishing }
    return finishesWhenSaved || isFinishing
  }

  func clearStartFailure() {
    startFailure = nil
  }

  func open(
    _ opening: TestOutOpening, goalId: String, practice: PracticeStore, session: SessionStore
  ) async {
    guard load == .loading, read == nil, !isStarting else { return }
    switch opening {
    case .start(let scope):
      await start(scope, goalId: goalId, practice: practice, session: session)
    case .sitting(let id):
      await loadSitting(id, goalId: goalId, practice: practice)
    }
  }

  /// Start again from the preparing screen: by its scope, or the sitting's own.
  func startAgain(
    _ opening: TestOutOpening, goalId: String, practice: PracticeStore, session: SessionStore
  ) async {
    guard case .preparing = load, !isStarting, let scope = scope(opening) else { return }
    await start(scope, goalId: goalId, practice: practice, session: session)
  }

  func answer(_ answer: PracticeChoiceAnswer, goalId: String, practice: PracticeStore) {
    guard case .ready(let sitting) = load, given < sitting.questions.count else { return }

    advancedTo = given + 1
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
      .planChanged, onPurpose: true,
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

    guard let sitting = sitting?.sitting else { return nil }

    if let chapterId = sitting.chapterId {
      return .chapter(chapterId)
    }

    return sitting.level.map { .level($0.rawValue) }
  }

  private func loadSitting(_ id: String, goalId: String, practice: PracticeStore) async {
    read = practice.opening { api, token in
      try await api.testOut(token: token, goalId: goalId, testOutId: id)
    }
    await read?.show()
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
      .answered, onPurpose: false,
      { [weak self] identity -> TestOutStart in
        let start = try await practice.api.startTestOut(
          token: identity.bearerToken, goalId: goalId, scope: scope)

        if case .started(let sitting, let generationId?) = start {
          guard !Task.isCancelled, session.authenticatedSession == identity else {
            throw CancellationError()
          }
          self?.read = nil
          self?.started = .preparing(sitting)
          self?.isWriting = true
          try await practice.api.waitForQuestions(
            token: identity.bearerToken, generationId: generationId)
        }

        return start
      })
    {
    case .done(.nothingToSkip):
      read = nil
      started = .nothingToSkip
    case .done(.started(let sitting, let generationId)):
      if generationId == nil {
        read = nil
        started = .opened(sitting)
      } else {
        await loadSitting(sitting.id, goalId: goalId, practice: practice)
      }
    case .refused(let refusal):
      startFailure = refusal
      if load == .loading { started = .preparing(nil) }
    case .failed(let error):
      startFailure = error
      if load == .loading { started = .preparing(nil) }
    case .obsolete: break
    }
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
      read = nil
      started = .opened(finished)
    case .refused, .failed:
      finishFailures += 1
    case .obsolete:
      break
    }
  }
}
