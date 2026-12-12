import SwiftUI

/// A mistake answered right on a later day is fixed, and the run counts toward today as it goes,
/// stopped early included. A day block's run completes its block once its mistakes are served.
struct MistakePracticeScreen: View {
  let scope: MistakePracticeScope

  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @Environment(\.practiceHooks) private var hooks
  @Environment(LearnerSummaryStore.self) private var summary
  @Environment(\.dismiss) private var dismiss
  @Environment(\.activityRenderers) private var activityRenderers
  @State private var load: PracticeLoad<MistakePracticeSet> = .loading
  @State private var loadedFor: Visit?
  @State private var revision = 0
  @State private var state = MistakePracticeState(entries: [])
  @State private var draft: PracticeAnswer?
  @State private var labels = PracticeTrueFalseLabels.trueFalse
  @State private var shownAt = Date.now
  @State private var attempt: (id: String, index: Int, answer: PracticeAnswer)?
  @State private var refreshing: (roundId: String, index: Int)?
  @State private var alreadyAnswered: String?
  @State private var showsSaveReport = false
  @State private var isExplaining = false
  @State private var finishFailures = 0
  @State private var isFinishing = false
  /// "Practice again" reading the next batch; its outcome is the read's failure.
  @State private var again = VisitRequest<APIError>()
  @State private var disputes: [SpokenTakeDispute] = []
  @FocusState private var focus: PracticeFocus?
  @AccessibilityFocusState private var voiceOverFocus: PracticeFocus?
  @State private var pressedWithFocus: PracticeFocus?

  private struct Visit: Equatable {
    let identity: AuthenticatedSession
    let goalId: String?
    let revision: Int
  }

  private var visit: Visit? {
    guard let identity = session.authenticatedSession, let learner = summary.summary.value else {
      return nil
    }
    return Visit(identity: identity, goalId: scope.goal(learner.activeGoalID), revision: revision)
  }

  private var currentRun: MistakeRun? {
    guard let visit, loadedFor == visit, case .loaded(let set) = load else { return nil }
    return MistakeRun(
      roundId: set.roundId, answerIds: state.answerIds, scope: scope, goalId: visit.goalId)
  }

  private var focuses: PracticeFocusState {
    PracticeFocusState(keyboard: $focus, voiceOver: $voiceOverFocus)
  }

  init(scope: MistakePracticeScope = .notebook) {
    self.scope = scope
  }

  var body: some View {
    NavigationStack {
      Group {
        switch load {
        case .loading:
          ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        case .failed(let error):
          PracticeLoadFailureView(error: error, retry: refresh)
        case .loaded(let set) where set.entries.isEmpty && set.progress.isEmpty:
          if !set.unplayableMistakeIds.isEmpty {
            unplayable(set.unplayableMistakeIds.count)
          } else if state.phase == .ending {
            run
          } else {
            nothingToPractice
          }
        case .loaded:
          run
        }
      }
      .safeAreaInset(edge: .top) {
        if let alreadyAnswered {
          Text(alreadyAnswered).typeStyle(.meta).foregroundStyle(.mutedForeground)
        }
      }
      .announcesStatus(alreadyAnswered)
      .onChange(of: state.phase) { _, phase in
        if case .checking = phase { alreadyAnswered = nil }
      }
      .navigationTitle(
        Text(
          "Practice mistakes", tableName: "Practice"
        )
      )
      .navigationBarTitleDisplayMode(.inline)
      .taskClose { closeButton }
      .questionOptions(reportTarget, skip: skipSource)
    }
    .task(id: visit) {
      if case .loaded = load, visit == loadedFor { return }
      load = .loading
      state = MistakePracticeState(entries: [])
      await read()
    }
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: "mistake-practice", reportType: .saveFailure), isReport: true
    )
    .onDisappear { again.leave() }
  }

  private var skipSource: StudySkipSource? {
    switch state.phase {
    case .ending, .ended: nil
    default: isFinishing ? nil : scope.blockId.map { .task(blockID: $0) }
    }
  }

  /// Main's `QuestionMenu`: the question or lesson screen in view.
  private var reportTarget: FeedbackContext? {
    guard case .loaded = load, let step = state.step else { return nil }

    switch state.phase {
    case .answering, .checking, .answerFailed, .feedback, .lessonChecking, .lessonFeedback:
      break
    case .idea, .ending, .ended:
      return nil
    }

    if let lesson = step.entry.lesson {
      return FeedbackContext(
        contentID: lesson.step.id, contentKind: .step, screen: "mistake-practice")
    }

    return step.question.map {
      FeedbackContext(contentID: $0.itemId, contentKind: .item, screen: "mistake-practice")
    }
  }

  @ViewBuilder
  private var run: some View {
    switch state.phase {
    case .ending where finishFailures > 0 && !isFinishing:
      PracticeTaskLayout(isResult: true) {
        unsavedEnd
      } actions: {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Try again", table: "Practice", comment: "Sends an answer that didn't save again.")
        ) {
          Task { await finish() }
        }
      }
    case .ending:
      ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
    case .ended(let summary):
      PracticeDoneView(
        summary: summary, answered: state.countedAnswers, right: state.rightAnswers,
        fixed: state.fixed,
        inDay: scope.blockId != nil,
        canPracticeAgain: scope.offersPracticeAgain(hasMorePractice: summary?.hasMorePractice),
        isLoadingAgain: again.isRunning, againFailed: again.outcome != nil,
        again: practiceAgain
      ) {
        dismiss()
      }
    default:
      if let step = state.step {
        if let lesson = step.entry.lesson, state.phase != .idea, let currentRun {
          MistakeLessonQuestionView(
            replay: lesson, entry: step.entry, segments: state.segments, index: state.index,
            run: currentRun, onStale: refresh,
            waitForAnswer: waitForAnswer,
            checking: { state.checkingLesson() }, failed: { state.lessonFailed() },
            answered: { state.answeredLesson($0) },
            disputable: { dispute in
              dispute.onDisputed = { [takeId = dispute.takeId] in state.notCounted(takeId) }
              disputes.append(dispute)
            },
            next: next
          )
          .id(state.index)
          .environment(\.practiceFocus, focuses)
        } else {
          PracticeTaskLayout(
            isSpread: state.phase != .idea || step.entry.drill.lesson == nil,
            segments: state.segments, index: state.index, band: band(step)
          ) {
            stepStimulus(step)
          } response: {
            stepResponse(step)
          } actions: {
            stepActions(step)
          }
          .announcesStatus(checked(step)?.announcement)
          .answerSounds(answer: draft, verdict: checked(step)?.verdict.sound)
          .environment(\.practiceFocus, focuses)
          .environment(\.answerArrives, true)
          .onChange(of: state.phase) { _, phase in followPress(to: phase) }
          .sheet(isPresented: $isExplaining) {
            if let checked = checked(step) {
              PracticeExplainSheet(close: { isExplaining = false }) {
                PracticeExplainView(checked: checked) {
                  notes(step)
                }
              } bar: {
                feedbackActions
              }
            }
          }
        }
      }
    }
  }

  @ViewBuilder
  private func stepStimulus(_ step: MistakePracticeStep) -> some View {
    let drill = step.entry.drill

    if state.phase == .idea, let lesson = drill.lesson {
      DrillIdeaView(drill: drill, lesson: lesson)
    } else {
      if step.isFirstOfEntry && !drill.isIdeaFirst {
        DrillNoteView(drill: drill, isAnswered: graded != nil)
      }

      if let question = step.question { asked(question, step: step).stimulus }
    }
  }

  @ViewBuilder
  private func stepResponse(_ step: MistakePracticeStep) -> some View {
    let drill = step.entry.drill

    if state.phase != .idea || drill.lesson == nil {
      if let question = step.question { asked(question, step: step).response }
    }
  }

  private func checked(_ step: MistakePracticeStep) -> CheckedQuestion? {
    guard let graded, let question = step.question else { return nil }

    return CheckedQuestion(
      answer: graded.answer, question: question, labels: labels,
      isCorrect: graded.grade.isCorrect, correctAnswer: graded.grade.correctAnswer,
      explanation: graded.grade.explanation,
      workedSteps: graded.grade.isCorrect ? [] : graded.grade.workedSteps)
  }

  private func notes(_ step: MistakePracticeStep) -> MistakeAnswerNotes? {
    graded.flatMap {
      MistakeAnswerNotes(drill: step.entry.drill, grade: $0.grade, notSure: $0.answer.isDontKnow)
    }
  }

  private func band(_ step: MistakePracticeStep) -> BarBand? {
    guard let checked = checked(step), let graded else { return nil }

    return BarBand(
      checked, explain: checked.explains(notes: notes(step) != nil) ? { isExplaining = true } : nil
    ) {
      if !graded.grade.fixedMistakeIds.isEmpty {
        VerdictBarSave(save: .fixed)
      }
    }
  }

  private var graded: (answer: PracticeAnswer, grade: MistakePracticeGrade, sender: AnswerSender)? {
    if case .feedback(let answer, let grade, let sender) = state.phase {
      (answer, grade, sender)
    } else {
      nil
    }
  }

  private var checking: AnswerSender? {
    if case .checking(let sent) = state.phase { sent.sender } else { nil }
  }

  private func asked(_ question: PracticeQuestion, step: MistakePracticeStep)
    -> PracticeQuestionView
  {
    PracticeQuestionView(
      question: question,
      labels: labels,
      result: graded.map {
        PracticeItemResult(
          answer: $0.answer, correctAnswer: $0.grade.correctAnswer, isCorrect: $0.grade.isCorrect)
      },
      isLocked: !state.acceptsAnswer,
      askedIn: "mistake:\(step.entry.mistakeId)",
      draft: $draft,
      onSubmit: { answer in
        // The board's last pair sent it, so focus goes on to Continue as after Check.
        if question.checksEachPair {
          pressedWithFocus = .answer
        }
        Task { await check(answer, by: .check) }
      })
  }

  @ViewBuilder
  private func stepActions(_ step: MistakePracticeStep) -> some View {
    switch state.phase {
    case .idea:
      if let lesson = step.entry.drill.lesson {
        DrillIdeaActions(lesson: lesson) {
          startQuestions(step.entry)
        }
      }
    case .feedback:
      feedbackActions
    case .answering, .checking, .answerFailed:
      let answer = step.question?.answerToSubmit(draft)
      if case .answerFailed(let sent) = state.phase {
        PracticeSaveError(
          failures: state.saveFailures, onReport: { showsSaveReport = true },
          retry: { Task { await send(sent) } })
      }

      PracticeActionRow {
        QuestionDontKnowButton(
          title: step.entry.drill.kind == .noGuessing
            ? LocalizedStringResource(
              "I'm not sure", table: "Practice")
            : LocalizedStringResource(
              "I don't know yet", table: "Practice"
            ),
          isBusy: checking == .notSure,
          isDisabled: !state.acceptsAnswer
        ) {
          press(.notSure)
          Task { await check(.dontKnow, by: .notSure) }
        }
        .practiceFocus(.notSure)

        // A learning match sends itself with its last pair, so its main action waits as Continue.
        if step.question?.checksEachPair == true {
          PracticeMainButton(
            title: LocalizedStringResource(
              "Continue", table: "Practice"),
            isBusy: checking != nil, isDisabled: true, action: {})
        } else {
          PracticeMainButton(
            title: LocalizedStringResource(
              "Check", table: "Practice"),
            isBusy: checking == .check,
            isDisabled: !state.acceptsAnswer || answer == nil
          ) {
            if let answer {
              press(.check)
              Task { await check(answer, by: .check) }
            }
          }
          .practiceFocus(.check)
        }

        ask
      }
    case .ending, .ended, .lessonChecking, .lessonFeedback:
      EmptyView()
    }
  }

  private var feedbackActions: some View {
    PracticeActionRow {
      PracticeMainButton(
        title: LocalizedStringResource(
          "Continue", table: "Practice")
      ) {
        next()
      }
      .practiceFocus(.next)
      ask
    }
  }

  @ViewBuilder
  private var ask: some View {
    if let target = state.askTarget, let askButton = hooks.askButton {
      askButton(target)
    }
  }

  private var closeButton: some View {
    PracticeCloseButton(
      label: state.verdicts.isEmpty
        ? LocalizedStringResource("Leave", table: "Practice")
        : LocalizedStringResource("Leave. What you answered counts.", table: "Practice")
    ) { leave() }
    .disabled(checking != nil || state.phase == .lessonChecking)
  }

  /// A day's step is left for Today, not on into the day, which its own Continue does.
  private func leave() {
    if scope.blockId == nil {
      dismiss()
    } else {
      hooks.navigate(.today)
    }
  }

  /// Main's `NothingToPractice`. A day's block whose mistakes were fixed elsewhere, once its
  /// completion got through, goes on into the day like any finished step.
  private var nothingToPractice: some View {
    PracticeTaskLayout(isResult: true) {
      PracticeResultTitle(
        title: scope.blockId == nil
          ? LocalizedStringResource("Nothing to practice", table: "Practice")
          : MistakePracticeScope.alreadyFixed,
        detail: nil)
    } actions: {
      PracticeMainButton(
        title: scope.blockId == nil
          ? LocalizedStringResource(
            "Back", table: "Practice")
          : LocalizedStringResource(
            "Done", table: "Practice", comment: "[button] Leaves a finished screen.")
      ) {
        dismiss()
      }
    }
  }

  /// Every mistake read is on a screen this app can't show. They stay open; a day's block was marked
  /// done as it opened, so the day goes on.
  private func unplayable(_ count: Int) -> some View {
    PracticeTaskLayout(isResult: true) {
      UnsupportedStepMessage(
        title: count == 1
          ? Text(
            "This mistake needs the latest Zoonk", tableName: "Practice",
            comment:
              "Shown instead of a practice when its one mistake is on a kind of screen the installed app can't show yet."
          )
          : Text(
            "These mistakes need the latest Zoonk", tableName: "Practice",
            comment:
              "Shown instead of a practice when every mistake in it is on a kind of screen the installed app can't show yet."
          ),
        line: count == 1
          ? Text(
            "Update the app to practice it.", tableName: "Practice",
            comment: "Under \"This mistake needs the latest Zoonk\", above Update and Done.")
          : Text(
            "Update the app to practice them.", tableName: "Practice",
            comment: "Under \"These mistakes need the latest Zoonk\", above Update and Done.")
      )

      if finishFailures > 0, !isFinishing {
        SaveFailureNotice(
          failures: finishFailures,
          firstMessage: LocalizedStringResource(
            "We couldn't mark it done. Check your connection.", table: "Practice",
            comment:
              "Under \"Already fixed\" when marking the day's practice done didn't reach the server."
          )
        ) { showsSaveReport = true }
      }
    } actions: {
      if finishFailures > 0, !isFinishing {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Try again", table: "Practice", comment: "Sends an answer that didn't save again.")
        ) {
          Task { await finish() }
        }
      } else {
        PracticeActionRow {
          UpdateAppButton { title, isBusy, open in
            PracticeSecondaryButton(title: title, icon: nil, isBusy: isBusy, action: open)
          }

          PracticeMainButton(
            title: LocalizedStringResource(
              "Done", table: "Practice", comment: "[button] Leaves a finished screen."),
            isBusy: isFinishing
          ) {
            dismiss()
          }
        }
      }
    }
  }

  /// A run's end that didn't reach the server. With nothing answered (a day block emptied
  /// elsewhere), there's nothing kept to mention.
  @ViewBuilder
  private var unsavedEnd: some View {
    if state.verdicts.isEmpty {
      PracticeResultTitle(title: MistakePracticeScope.alreadyFixed, detail: nil)
      SaveFailureNotice(
        failures: finishFailures,
        firstMessage: LocalizedStringResource(
          "We couldn't mark it done. Check your connection.", table: "Practice",
          comment:
            "Under \"Already fixed\" when marking the day's practice done didn't reach the server.")
      ) { showsSaveReport = true }
    } else {
      PracticeResultTitle(
        title: LocalizedStringResource(
          "Your practice isn't saved yet", table: "Practice",
          comment:
            "Title of a practice of mistakes whose end didn't reach the server, so it doesn't count yet."
        ),
        detail: nil)
      SaveFailureNotice(failures: finishFailures) { showsSaveReport = true }
    }
  }

  private func fetchSet(_ visit: Visit) async throws -> MistakePracticeSet {
    try await practice.api.mistakePractice(
      token: visit.identity.bearerToken, goalId: visit.goalId, scope: scope)
  }

  private func start(_ set: MistakePracticeSet, for owner: Visit) {
    guard visit == owner, !Task.isCancelled else { return }
    let set = set.leavingOut(activityRenderers.isUnplayable)
    if let refreshing, refreshing.roundId == set.roundId, set.progress.count > refreshing.index {
      alreadyAnswered = String(localized: "You already answered this question.", table: "Practice")
    } else {
      alreadyAnswered = nil
    }
    refreshing = nil
    draft = nil
    attempt = nil
    disputes = []
    pressedWithFocus = nil
    finishFailures = 0
    labels = set.trueFalseLabels
    state = MistakePracticeState(entries: set.entries, progress: set.progress)
    shownAt = .now
    loadedFor = owner
    load = .loaded(set)
    if set.entries.isEmpty, scope.blockId != nil || !set.progress.isEmpty {
      state.end()
      Task { await finish(canRefresh: owner.revision == 0) }
    }
  }

  private func refresh() {
    if case .loaded(let set) = load {
      refreshing = (set.roundId, state.index)
      practice.changed(.notebookChanged)
    }
    revision += 1
  }

  private func read() async {
    guard let owner = visit else { return }
    do {
      let set = try await fetchSet(owner)
      start(set, for: owner)
    } catch {
      guard visit == owner, !Task.isCancelled else { return }
      let error = error as? APIError ?? .unavailable
      if error == .unauthorized { await session.expire(owner.identity) }
      load = .failed(error)
    }
  }

  private func startQuestions(_ entry: MistakePracticeEntry) {
    guard let currentRun, let owner = visit else { return }
    shownAt = .now
    state.start()
    Task {
      guard visit == owner else { return }
      _ = await practice.write(.notebookChanged, onPurpose: true) { identity in
        try await practice.api.acknowledgeMistakeIdeas(
          token: identity.bearerToken, mistakeId: entry.mistakeId, run: currentRun)
      }
    }
  }

  private func check(_ answer: PracticeAnswer, by sender: AnswerSender) async {
    await send(
      SentAnswer(
        answer: answer, sender: sender,
        measuredMs: Int(Date.now.timeIntervalSince(shownAt) * 1000),
        failed: state.phase.failed))
  }

  /// Each answer comes with the run's earlier answers, so saving it counts the run so far. Its
  /// attempt id is kept for the question, so sending it again after a failure is recorded once.
  private func send(_ sent: SentAnswer) async {
    guard let step = state.step, let question = step.question, state.acceptsAnswer else { return }

    state.check(sent)

    if attempt?.index != state.index || attempt?.answer != sent.answer {
      attempt = (UUID().uuidString.lowercased(), state.index, sent.answer)
    }

    let attemptId = attempt?.id ?? UUID().uuidString.lowercased()
    guard await waitForAnswer(), let currentRun else { return }

    switch await practice.write(
      .answered,
      { identity in
        try await practice.api.answerMistake(
          token: identity.bearerToken, mistakeId: step.entry.mistakeId,
          itemId: question.itemId, showing: step.entry.showing,
          answer: sent.answer, durationMs: sent.durationMs,
          attemptId: attemptId, run: currentRun)
      })
    {
    case .done(let grade):
      state.answered(grade)
    case .failed(.notFound):
      refresh()
    case .refused, .failed:
      state.answerFailed()
    case .obsolete:
      break
    }
  }

  private func press(_ control: PracticeFocus) {
    pressedWithFocus = focuses.has(control) ? control : nil
  }

  private func followPress(to phase: MistakePracticePhase) {
    guard let pressed = pressedWithFocus else { return }

    switch phase {
    case .checking:
      break
    case .answerFailed:
      focuses.move(to: pressed)
    case .feedback:
      focuses.move(to: .next)
      pressedWithFocus = nil
    default:
      pressedWithFocus = nil
    }
  }

  private func next() {
    isExplaining = false
    draft = nil
    shownAt = .now
    state.next()

    if state.phase == .ending {
      Task { await finish() }
    }
  }

  /// A fresh batch from the server in the same scope: a run holds at most 50, so more can be open
  /// than this one asked. The done screen stays while it loads, and says so if it doesn't.
  private func practiceAgain() {
    guard !again.isRunning, let owner = visit else { return }

    again.run {
      do {
        let set = try await fetchSet(owner)
        start(set, for: owner)
        return nil
      } catch let error as APIError {
        if error == .unauthorized { await session.expire(owner.identity) }
        return error
      } catch {
        return .unavailable
      }
    }
  }

  private func waitForAnswer() async -> Bool {
    await practice.waitForMistakeAnswer(after: disputes)
  }

  private func finish(canRefresh: Bool = true) async {
    guard !isFinishing, case .loaded(let set) = load else { return }
    isFinishing = true
    defer { isFinishing = false }

    await disputes.settlePendingDisputes()
    guard let currentRun, currentRun.roundId == set.roundId else { return }
    switch await practice.write(
      .finished,
      { identity in
        try await practice.api.finishMistakePractice(
          token: identity.bearerToken, run: currentRun,
          unplayableMistakeIds: set.unplayableMistakeIds)
      })
    {
    case .done(let summary):
      finishFailures = 0
      state.ended(summary)
    case .refused(.invalid) where canRefresh:
      refresh()
    case .refused, .failed:
      finishFailures += 1
    case .obsolete: break
    }
  }
}

/// A run ends on what it earned, and offers to go again on what it didn't fix.
private struct PracticeDoneView: View {
  let summary: Components.Schemas.MistakePracticeCompletion?
  /// The run's own answers, known here, so every batch ends on its score.
  let answered: Int
  let right: Int
  let fixed: Int
  /// A day's step goes on into the day; any other run goes back where it came from.
  let inDay: Bool
  let canPracticeAgain: Bool
  let isLoadingAgain: Bool
  let againFailed: Bool
  let again: () -> Void
  let close: () -> Void

  var body: some View {
    Story(
      beats: beats, live: true,
      lastActions: { AnyView(actions) },
      lastNote: againFailed ? BarNote(SaveFailureNotice<FailureLine>.answersKept) : nil)
  }

  private var beats: [StoryBeat] {
    if let story = summary.flatMap({ CompletionStory($0.story) }) {
      return story.shownBeats
    }

    return [
      .done(
        StoryBeat.Done(
          id: "done:mistakes", brainPower: summary?.brainPower ?? 0, correct: right,
          total: answered, netScore: nil, taskKind: .practice, mistakesFixed: fixed))
    ]
  }

  @ViewBuilder
  private var actions: some View {
    if canPracticeAgain {
      PracticeSecondaryButton(
        title: LocalizedStringResource(
          "Practice again", table: "Practice",
          comment:
            "Beside Done at the end of a practice of mistakes: starts another round right away."
        ),
        icon: nil, isBusy: isLoadingAgain, action: again)
    }

    PracticeMainButton(
      title: inDay
        ? LocalizedStringResource(
          "Continue", table: "Practice")
        : LocalizedStringResource(
          "Done", table: "Practice", comment: "[button] Leaves a finished screen."),
      action: close)
  }
}
