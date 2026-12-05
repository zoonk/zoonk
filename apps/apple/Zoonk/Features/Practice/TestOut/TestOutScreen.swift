import SwiftUI

/// Its questions are written on the learner's tap, never when the screen opens. Opened with the
/// `resultId` of a test already sent, it shows that result as it was recorded, celebrating nothing.
struct TestOutScreen: View {
  let chapterId: String
  var resultId: String?

  /// Main keeps a result in its address (`?result=`), so a reload opens it again. The window keeps
  /// the same address and opens it when the system relaunches the app.
  static let openResultKey = "testOut.openResult"

  static func address(chapterId: String, resultId: String) -> URL? {
    var components = URLComponents(string: "https://www.zoonk.com")
    components?.path = "/test-out/\(chapterId)"
    components?.queryItems = [URLQueryItem(name: "result", value: resultId)]
    return components?.url
  }

  @SceneStorage(TestOutScreen.openResultKey) private var openResult: URL?

  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @Environment(\.practiceHooks) private var hooks
  @Environment(LearnerSummaryStore.self) private var summary
  @Environment(\.dismiss) private var dismiss
  @State private var load: PracticeLoad<TestOutLoad> = .loading
  @State private var isStarting = false
  @State private var isWriting = false
  @State private var writeFailure: (any Error)?
  @State private var isSubmitting = false
  @State private var submitFailures = 0
  @State private var showsSaveReport = false
  @State private var result: Components.Schemas.ChapterTestOutResult?
  /// The result was read back from an earlier visit, so it opens without Done's sound.
  @State private var resultWasRecorded = false
  @State private var undo: UndoState = .idle

  private var goalId: String? { summary.summary.value?.activeGoalID }

  private enum UndoState: Equatable { case done, failed, idle, pending }

  /// Only a loaded test knows its chapter, so the other states have no title.
  private var title: String {
    guard case .loaded(.test(let test)) = load else { return "" }
    return String(localized: "Test: \(test.chapterTitle)", table: "Practice")
  }

  private var draftKey: String { "test-out:\(goalId ?? ""):\(chapterId)" }

  var body: some View {
    NavigationStack {
      Group {
        if let result {
          resultView(result)
        } else {
          switch load {
          case .loading where summary.summary.value != nil && goalId == nil:
            PracticeRedirect { hooks.navigate(.today) }
          case .loading:
            ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
          case .failed(let error):
            PracticeLoadFailureView(error: error) { Task { await read() } }
          case .loaded(.nothingToSkip):
            StateMessage {
              Label {
                Text(
                  "Nothing to skip", tableName: "Practice",
                  comment: "A chapter test-out with no lessons left to skip.")
              } icon: {
                Image(systemName: "checkmark.circle")
              }
            } description: {
              Text(
                "Your plan already skips this chapter.", tableName: "Practice",
                comment: "Why a test-out has nothing to skip.")
            }
            .lonePage()
          case .loaded(.test(let test)) where test.questions.isEmpty:
            preparing(failure: writeFailure)
          case .loaded(.test(let test)):
            GradedAtEndRun(
              questions: test.questions, labels: test.trueFalseLabels, draftKey: draftKey,
              hint: { question in
                question.id == test.questions.first?.id ? rule(test.passMark) : ""
              }, isPending: isSubmitting, failures: submitFailures,
              onReport: { showsSaveReport = true },
              onFinish: { answers in Task { await submit(answers) } })
          }
        }
      }
      .navigationTitle(title)
      .navigationBarTitleDisplayMode(.inline)
      .taskClose {
        PracticeCloseButton { dismiss() }
      }
    }
    .onDisappear { openResult = nil }
    .task(id: "\(session.authenticatedSession?.bearerToken ?? ""):\(goalId ?? "")") { await read() }
    .clearsRefusal { writeFailure = nil }
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: "test-out", reportType: .saveFailure), isReport: true)
  }

  private func preparing(failure: (any Error)?) -> some View {
    PracticeQuestionsPreparingView(
      title: LocalizedStringResource(
        "Already know this?", table: "Practice", comment: "Title of a chapter test-out's start."),
      detail: LocalizedStringResource(
        "A few questions on this chapter. Do well, and your plan skips what you already know.",
        table: "Practice",
        comment: "What a chapter test-out does."),
      writingDetail: LocalizedStringResource(
        "We're writing a few questions on this chapter. The test opens here when they're ready.",
        table: "Practice",
        comment: "While a test-out's questions are written."),
      isStarting: isStarting, isWriting: isWriting, failure: failure
    ) { Task { await write() } }
  }

  private func rule(_ passMark: Double) -> String {
    String(
      localized: "\(Int((passMark * 100).rounded()))% right skips the chapter", table: "Practice",
      locale: .appLanguage, comment: "A chapter test's rule, a label over its first question")
  }

  /// The test's score, then what it earned; undoing the skip takes the finished chapter back.
  private func resultView(_ result: Components.Schemas.ChapterTestOutResult) -> some View {
    let chapter = undo == .done ? nil : result.finishedChapter?.value1

    return ResultStory(
      earned: StoryBeat.earned(
        from: DayResult(result), chapter: chapter.map { ($0.chapterId, $0.title) },
        id: "testOut:\(chapterId)"),
      goalID: chapter?.goalId ?? goalId,
      openingSound: !resultWasRecorded
    ) { page in
      resultPage(result, next: page.next)
        .taskProgressBar(page.dots)
    } wayOn: {
      continueButton
    }
  }

  private var continueButton: some View {
    PracticeMainButton(
      title: LocalizedStringResource(
        "Continue", table: "Practice", comment: "Moves on after a grade.")
    ) {
      dismiss()
    }
  }

  private func resultPage(_ result: Components.Schemas.ChapterTestOutResult, next: (() -> Void)?)
    -> some View
  {
    PracticeTaskLayout(isResult: true) {
      PracticeResultTitle(
        title: result.passed
          ? LocalizedStringResource(
            "You passed the test", table: "Practice", comment: "A passed chapter test's result.")
          : LocalizedStringResource(
            "Not yet, and that's fine", table: "Practice", comment: "A failed test-out's result."),
        detail: resultDetail(result))
      PracticeResultNumbers(
        facts: [
          String(
            localized: "\(result.correct) of \(result.total) right", table: "Practice",
            locale: .appLanguage, comment: "A test-out's right answers out of its questions.")
        ])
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
      if let changeId = result.changeId, undo != .done {
        BusyButton(isBusy: undo == .pending, icon: .undo) {
          Task { await undoSkip(changeId) }
        } label: {
          Text(
            "Undo", tableName: "Practice",
            comment: "Puts a passed test-out's skipped lessons back in the plan.")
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
    .announcesStatus(String(localized: resultDetail(result)))
  }

  private func resultDetail(_ result: Components.Schemas.ChapterTestOutResult)
    -> LocalizedStringResource
  {
    if !result.passed {
      return LocalizedStringResource(
        "The chapter stays in your plan, and your answers help it start at the right level.",
        table: "Practice",
        comment: "A failed test-out keeps the chapter.")
    }

    if undo == .done {
      return LocalizedStringResource(
        "The lessons are back in your plan.", table: "Practice",
        comment: "After undoing a test-out's skip.")
    }

    return result.lessonsSkipped == 0
      ? LocalizedStringResource(
        "Your plan already skips it.", table: "Practice",
        comment: "A passed test-out that skipped nothing new.")
      : LocalizedStringResource(
        "Your plan skips \(result.lessonsSkipped) lessons you already know.", table: "Practice",
        locale: .appLanguage, comment: "How many lessons a passed test-out skipped.")
  }

  private func read() async {
    guard let identity = session.authenticatedSession, let goalId else { return }

    do {
      if result == nil, let resultId,
        let recorded = try await practice.api.recordedTestOut(
          token: identity.bearerToken, goalId: goalId, chapterId: chapterId, requestId: resultId)
      {
        guard session.authenticatedSession == identity else { return }
        result = .init(
          ceremony: nil, certificates: [], reached: .init(energy: nil, level: nil),
          changeId: recorded.canUndo ? recorded.changeId : nil, correct: recorded.correct,
          finishedChapter: nil, lessonsSkipped: recorded.lessonsSkipped, passed: recorded.passed,
          total: recorded.total)
        undo = recorded.undone ? .done : .idle
        resultWasRecorded = true
        openResult = Self.address(chapterId: chapterId, resultId: resultId)
        return
      }

      let loaded = try await practice.api.testOut(
        token: identity.bearerToken, goalId: goalId, chapterId: chapterId)
      guard session.authenticatedSession == identity else { return }
      load = .loaded(loaded)
    } catch let error as APIError {
      if error == .unauthorized { await session.expire(identity) }
      load = .failed(error)
    } catch {
      load = .failed(.unavailable)
    }
  }

  /// The learner's tap writes the questions; the screen follows the run, then opens the test.
  private func write() async {
    guard let goalId else { return }

    isStarting = true
    writeFailure = nil
    defer {
      isStarting = false
      isWriting = false
    }

    let chapterId = chapterId
    switch await practice.write(
      .answered,
      { identity -> PracticeGenerationStart in
        let start = try await practice.api.writeTestOut(
          token: identity.bearerToken, goalId: goalId, chapterId: chapterId)

        if case .generating(let generationId) = start {
          isWriting = true
          try await practice.api.waitForQuestions(
            token: identity.bearerToken, generationId: generationId,
            readyStep: "testOutQuestionsReady")
        }

        return start
      })
    {
    case .done(.nothingToSkip): load = .loaded(.nothingToSkip)
    case .done: await read()
    case .refused(let refusal): writeFailure = refusal
    case .failed(let error): writeFailure = error
    case .obsolete: break
    }
  }

  /// Graded answers are done with the device's draft and the test's id; ones that didn't go
  /// through keep both, so a retry sends the same test.
  private func submit(_ answers: [PracticeChoiceAnswer]) async {
    guard let goalId else { return }

    isSubmitting = true
    defer { isSubmitting = false }

    let chapterId = chapterId
    let requestId = PracticeAnswerDraft.requestId(key: draftKey)
    openResult = Self.address(chapterId: chapterId, resultId: requestId)

    switch await practice.write(
      .planChanged,
      { identity in
        try await practice.api.submitTestOut(
          token: identity.bearerToken, goalId: goalId, chapterId: chapterId, answers: answers,
          requestId: requestId)
      })
    {
    case .done(let graded):
      submitFailures = 0
      PracticeAnswerDraft.clear(key: draftKey)
      if let graded { result = graded } else { load = .loaded(.nothingToSkip) }
    case .refused, .failed:
      submitFailures += 1
    case .obsolete:
      break
    }
  }

  private func undoSkip(_ changeId: String) async {
    guard let goalId else { return }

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
}
