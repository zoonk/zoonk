import SwiftUI

struct CheckpointScreen: View {
  let blockId: String
  var sessionId: String?

  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @Environment(\.practiceHooks) private var hooks
  @Environment(SettingsStore.self) private var settings
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(StudySessionStore.self) private var sessions
  @Environment(AppRouter.self) private var router
  @Environment(\.dismiss) private var dismiss
  @State private var load: PracticeLoad<CheckpointLoad> = .loading
  @State private var call = CallRead.none
  @State private var state: CheckpointDuelState?
  @State private var draft: PracticeAnswer?
  @State private var shownAt = Date.now
  @State private var showsReview = false
  @State private var showsSaveReport = false
  @State private var stopping = VisitRequest<MutationResult<Void>>()

  private enum CallRead {
    case none
    case call
    case plusRequired
  }

  private enum Opening {
    case challenge(planItemId: String)
    case here
    case mock
    case notFound
  }

  init(blockId: String, sessionId: String? = nil) {
    self.blockId = blockId
    self.sessionId = sessionId
  }

  var body: some View {
    Group {
      if call == .call, let checkpointCall = hooks.checkpointCall {
        checkpointCall.screen(blockId)
      } else {
        checkpoint
      }
    }
    .task(id: session.authenticatedSession) { await read() }
    .task { await settings.preferences.load() }
    .onDisappear { stopping.leave() }
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: "checkpoint", reportType: .saveFailure), isReport: true)
  }

  private var checkpoint: some View {
    NavigationStack {
      Group {
        switch load {
        case .loading:
          ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        case .failed(let error):
          PracticeLoadFailureView(error: error) { Task { await read() } }
        case .loaded(let loaded):
          if let state {
            switch opening(loaded.checkpoint) {
            case .challenge(let planItemId):
              PracticeRedirect {
                dismiss()
                hooks.navigate(
                  .challenge(planItemId: planItemId, sessionId: sessionId, blockId: blockId))
              }
            case .mock:
              PracticeRedirect {
                dismiss()
                hooks.navigate(.mock(blockId: blockId, sessionId: sessionId))
              }
            case .notFound:
              PracticeLoadFailureView(error: .notFound) { Task { await read() } }
            case .here:
              if state.isResult {
                CheckpointResultView(
                  load: loaded, state: state, showsReview: $showsReview
                ) {
                  dismiss()
                }
                .celebratesOnce(id: "checkpoint:\(blockId)")
              } else {
                duel(loaded, state: state)
                  .answerSounds(answer: draft, verdict: verdictSound(state))
                  .questionOptions(
                    nil,
                    skip: state.verdicts.isEmpty && !state.isPending
                      ? .task(.block(blockId), sessionID: sessionId) : nil,
                    stop: state.isDuel ? stopAction : nil
                  )
                  .disabled(stopping.isRunning)
              }
            }
          }
        }
      }
      .navigationTitle(Text(title))
      .navigationBarTitleDisplayMode(.inline)
      .toolbar(removing: state?.isDuel == true ? .title : nil)
      .taskClose {
        PracticeCloseButton { dismiss() }
      }
    }
  }

  private var title: LocalizedStringResource {
    guard case .loaded(let loaded) = load else {
      return LocalizedStringResource(
        "Challenge", table: "Practice", comment: "Names a challenge's screen until it loads")
    }

    return CheckpointCopy.title(loaded.checkpoint)
  }

  /// As main: a challenge not started yet or moved to another day (its block skipped), or a call
  /// that needs Plus, opens the challenge's intro.
  private func opening(_ checkpoint: Components.Schemas.Checkpoint) -> Opening {
    let notOpen =
      call == .plusRequired || checkpoint.status == .pending
      || (checkpoint.status == .skipped && checkpoint.endedWithoutQuestions != true)

    if notOpen {
      return checkpoint.planItemId.map { .challenge(planItemId: $0) } ?? .notFound
    }

    return checkpoint.mock ? .mock : .here
  }

  private var stopAction: (() -> Void)? {
    guard let sessionId else { return nil }

    return {
      guard state?.isPending == false, !stopping.isRunning else { return }

      stopping.run {
        await sessions.stop(sessionID: sessionId, in: router.playback)
      } then: { result in
        guard case .done = result else { return }
        if !router.tasks.contains(.session) { router.dismissTask() }
        router.open(.session)
      }
    }
  }

  private var stopFailure: BarNote? {
    guard case .failed = stopping.outcome else { return nil }
    return BarNote(
      LocalizedStringResource(
        "We couldn't stop for today. Try again.", table: "Session",
        comment: "Stopping for today failed"))
  }

  @ViewBuilder
  private func duel(_ loaded: CheckpointLoad, state: CheckpointDuelState) -> some View {
    if state.isDuel {
      duelLayout(loaded, state: state)
        .taskProgressBar(TricksterShieldBar(state: state))
    } else {
      duelLayout(loaded, state: state)
    }
  }

  /// A duel's check lands on the Trickster's shield.
  private func verdictSound(_ state: CheckpointDuelState) -> SoundCue? {
    state.feedback.map { feedback in
      if state.isDuel {
        feedback.isCorrect ? .crack : .knock
      } else {
        .verdict(isCorrect: feedback.isCorrect)
      }
    }
  }

  private func duelLayout(_ loaded: CheckpointLoad, state: CheckpointDuelState) -> some View {
    let question = state.currentQuestion
    let feedback = state.feedback
    let asked = question.map { question in
      PracticeQuestionView(
        question: question, labels: loaded.trueFalseLabels,
        result: feedback.map {
          PracticeItemResult(answer: $0.answer, correctAnswer: nil, isCorrect: $0.isCorrect)
        },
        isLocked: state.isPending || feedback != nil,
        askedIn: blockId,
        transcript: question.set.flatMap { state.transcripts[$0.id] },
        draft: $draft)
    }

    return PracticeTaskLayout(
      segments: state.isDuel ? nil : state.segments, index: state.verdicts.count,
      note: stopFailure,
      band: feedback.map { band($0, state: state) }
    ) {
      if let asked {
        asked.stimulus
      } else {
        DuelOver(state: state)
      }
    } response: {
      if let asked {
        asked.response
      }
    } actions: {
      if state.failure != nil {
        PracticeSaveError(
          failures: state.saveFailures, onReport: { showsSaveReport = true },
          retry: { Task { await retry() } })
      }

      // Once an answer is checked the main action is Continue: the fight's beat never holds the
      // learner.
      if question == nil || feedback != nil {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Continue", table: "Practice"),
          isBusy: state.isPending
        ) { Task { await next() } }
      } else {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Check", table: "Practice"),
          isBusy: state.isPending, isDisabled: question?.answerToSubmit(draft) == nil
        ) { Task { await confirm() } }
      }
    }
    .announcesStatus(verdict(state))
  }

  private func band(_ feedback: CheckpointDuelState.Feedback, state: CheckpointDuelState)
    -> BarBand
  {
    let tone: VerdictTone = feedback.isCorrect ? .right : .wrong

    return BarBand(tone: tone, arrives: true) {
      if state.isDuel {
        DuelBand(state: state, isCorrect: feedback.isCorrect)
      } else {
        VerdictBar(tone: tone) {
          VerdictBarHeader(Text(PracticeVerdict(isCorrect: feedback.isCorrect).label))
        }
      }
    }
  }

  private func verdict(_ state: CheckpointDuelState) -> String? {
    guard let feedback = state.feedback else {
      return nil
    }

    guard state.isDuel else {
      return String(localized: PracticeVerdict(isCorrect: feedback.isCorrect).label)
    }

    let detail =
      state.decision.map { String(localized: DuelCopy.decisionLine($0)) }
      ?? DuelCopy.count(isCorrect: feedback.isCorrect, state: state)

    return [String(localized: DuelCopy.word(isCorrect: feedback.isCorrect)), detail]
      .joinedSentences()
  }

  private func read() async {
    guard let identity = session.authenticatedSession else { return }

    do {
      async let checkpoint = practice.api.checkpoint(
        token: identity.bearerToken, blockId: blockId)
      let callRead = try await readCall(token: identity.bearerToken)
      guard session.authenticatedSession == identity else { return }
      call = callRead

      if callRead == .call {
        return
      }

      let loaded = try await checkpoint
      guard session.authenticatedSession == identity else { return }
      state = CheckpointDuelState(load: loaded)
      // Read again after an answer the server already had: the question in view may be another.
      draft = nil
      shownAt = .now
      load = .loaded(loaded)
    } catch let error as APIError {
      if error == .unauthorized { await session.expire(identity) }
      load = .failed(error)
    } catch {
      load = .failed(.unavailable)
    }
  }

  private func readCall(token: String) async throws -> CallRead {
    guard let checkpointCall = hooks.checkpointCall else {
      return .none
    }

    do {
      switch try await checkpointCall.read(blockId, token) {
      case .LanguageCheckpointCallNotLanguage, .LanguageCheckpointCallUnknown:
        return .none
      case .LanguageCheckpointCallPlusRequired:
        return .plusRequired
      case .LanguageCheckpointCallEarlierFirst, .LanguageCheckpointCallIntro,
        .LanguageCheckpointCallPreparing, .LanguageCheckpointCallReady:
        return .call
      }
    } catch APIError.notFound {
      // As on main, the checkpoint's own read answers for a block that isn't there.
      return .none
    }
  }

  private func confirm() async {
    guard case .loaded(let loaded) = load, let question = state?.currentQuestion,
      let answer = question.answerToSubmit(draft), state?.isPending == false, state?.feedback == nil
    else { return }

    state?.confirm()
    let durationMs = Int(Date.now.timeIntervalSince(shownAt) * 1000)

    switch await practice.write(
      .answered,
      { identity in
        try await practice.api.answerStudy(
          token: identity.bearerToken, sessionId: loaded.checkpoint.sessionId, blockId: blockId,
          itemId: question.itemId, answer: answer, durationMs: durationMs)
      })
    {
    case .done(.answered(let feedback)):
      state?.answered(
        answer, isCorrect: feedback.isCorrect, itemId: question.itemId,
        reinforcementLessons: feedback.reinforcementLessons, transcript: feedback.transcript,
        setId: question.set?.id)
    case .done(.alreadyAnswered), .done(.blockNotActive):
      await read()
    case .refused, .failed:
      state?.failed(.answer)
    case .obsolete:
      break
    }
  }

  private func next() async {
    if state?.currentQuestion == nil {
      await finish()
      return
    }

    state?.next()
    draft = nil
    shownAt = .now

    if state?.isDone == true {
      await finish()
    }
  }

  private func finish() async {
    guard case .loaded(let loaded) = load else { return }

    state?.finishing()

    switch await practice.write(
      .finished,
      { identity in
        try await practice.api.finishStudyBlock(
          token: identity.bearerToken, sessionId: loaded.checkpoint.sessionId, blockId: blockId)
      })
    {
    case .done(let completion):
      state?.finished(completion)
    case .refused, .failed:
      state?.failed(.finish)
    case .obsolete:
      break
    }
  }

  private func retry() async {
    if state?.failure == .finish {
      await finish()
    } else {
      await confirm()
    }
  }
}

/// What shows once every question is in and the fight is decided, until its result opens.
private struct DuelOver: View {
  let state: CheckpointDuelState

  var body: some View {
    if state.isDuel, let decision = state.decision {
      VStack(spacing: 16) {
        TricksterCharacter(
          cracks: TricksterCharacter.cracks(right: state.broken, passMark: state.plates)
        )
        .frame(width: 160, height: 160)
        .accessibilityHidden(true)

        Text(DuelCopy.decisionLine(decision))
          .typeStyle(.section)
      }
      .frame(maxWidth: .infinity)
      .padding(.vertical, 32)
    } else {
      Text(
        "Every question is answered.", tableName: "Practice",
        comment: "A checkpoint with every answer in."
      )
      .typeStyle(.reading)
    }
  }
}

/// A fight's story opens on the Trickster's own screen, a set of questions with no fight on its
/// Done; what the questions earned follows, one screen each.
struct CheckpointResultView: View {
  @Environment(StudySessionStore.self) private var sessions

  let load: CheckpointLoad
  let state: CheckpointDuelState
  @Binding var showsReview: Bool
  let close: () -> Void

  private var checkpoint: Components.Schemas.Checkpoint { load.checkpoint }
  private var fresh: Components.Schemas.StudyBlockCompletion.CheckpointPayload? {
    state.completion?.checkpoint
  }

  var body: some View {
    let moment = state.completion.flatMap { try? StudyJSON.recode($0, as: BlockMoment.self) }

    Group {
      if checkpoint.endedWithoutQuestions == true {
        PracticeTaskLayout(isResult: true) {
          PracticeResultTitle(
            title: LocalizedStringResource(
              "The questions were removed", table: "Practice",
              comment: "A checkpoint ended without questions."),
            detail: LocalizedStringResource(
              "You hadn't answered any yet, so this challenge isn't scored. Nothing is lost.",
              table: "Practice",
              comment: "Why a checkpoint without questions isn't scored."))
        } actions: {
          continueButton(close)
        }
      } else if !state.isDuel {
        plainResult(moment: moment)
      } else {
        // A result read back later is still and silent, and opens on its last screen.
        Story(
          beats: state.resultBeats(for: checkpoint, moment: moment),
          goalID: moment?.goalId, rematch: state.passed(checkpoint) ? nil : rematch,
          live: state.completion != nil,
          end: upNext(for: moment),
          secondAction: { beat in review(beat) },
          onDone: close)
      }
    }
    .sheet(isPresented: $showsReview) {
      if let answers = fresh?.answers {
        CheckpointReviewSheet(load: load, answers: answers, given: state.given) {
          showsReview = false
        }
      }
    }
  }

  /// Main's `PlainResult`: a set of questions with no duel ends on its score, its answers beside it
  /// where the screen has two panes and in a sheet on a phone, then what it earned.
  private func plainResult(moment: BlockMoment?) -> some View {
    let result = fresh
    let earned = state.resultBeats(for: checkpoint, moment: moment).filter {
      if case .done = $0 { false } else { true }
    }
    let answers = result?.answers ?? []

    return ResultStory(
      earned: earned, goalID: moment?.goalId, live: state.completion != nil,
      openingSound: state.completion != nil
    ) { page in
      PracticeTaskLayout(isResult: true) {
        PracticeResultTitle(
          title: LocalizedStringResource(
            "Challenge done", table: "Practice",
            comment: "Title of a finished challenge's result, over its score."))
        PracticeResultNumbers(
          correct: result?.correct ?? checkpoint.result?.correct ?? state.correct,
          total: result?.total ?? checkpoint.result?.total ?? state.questionCount,
          brainPower: moment?.ownBrainPower ?? state.completion?.brainPower
            ?? checkpoint.reward.brainPower)
      } response: {
        DockedCheckpointReview(load: load, answers: answers, given: state.given)
      } actions: {
        PlainResultReviewButton(hasAnswers: !answers.isEmpty) { showsReview = true }

        if let next = page.next {
          ResultContinueButton(action: next)
        } else {
          continueButton(close)
        }
      }
      .taskProgressBar(page.dots)
    } wayOn: {
      continueButton(close)
    }
  }

  private func upNext(for moment: BlockMoment?) -> ((StoryEnd) -> AnyView)? {
    guard state.isDuel, let moment, SessionStoryContinuation.hasUpNextAfterDuel(moment) else {
      return nil
    }

    return { end in
      let day = sessions.session(id: moment.sessionId)
      return AnyView(
        SessionStoryUpNext(session: day, moment: moment, end: end, onLeave: close)
          .loads(day, refreshable: false))
    }
  }

  /// "See answers" beside the fight's own screen, once there are answers to read.
  private func review(_ beat: StoryBeat) -> AnyView? {
    guard let answers = fresh?.answers, !answers.isEmpty else { return nil }

    switch beat {
    case .duelOutcome, .done:
      return AnyView(
        PracticeSecondaryButton(title: CheckpointCopy.seeAnswers, icon: nil) { showsReview = true })
    default:
      return nil
    }
  }

  private func continueButton(_ action: @escaping () -> Void) -> some View {
    PracticeMainButton(
      title: LocalizedStringResource(
        "Continue", table: "Practice"), action: action)
  }

  /// When a lost fight can be had again. One just lost has no saved answer yet: the week's comes
  /// back the same week, a phase's the next day. The short lessons on what was missed come first.
  private var rematch: DuelRematch? {
    let lessons = state.reinforcementLessons
    let weekly = checkpoint.kind == .weekly
    let retry = state.completion == nil ? checkpoint.retry : weekly ? .open : .tomorrow

    switch retry {
    case .passed:
      return DuelRematch(
        passed: true,
        title: String(
          localized: "You won the rematch", table: "Practice",
          comment: "A lost Trickster duel was won on a later try."))
    case .tomorrow:
      return DuelRematch(
        passed: false,
        title: lessons == 0
          ? String(
            localized: "Rematch tomorrow", table: "Practice",
            comment: "When a lost Trickster duel comes back.")
          : String(
            localized: "Rematch tomorrow, after \(lessons) short lessons", table: "Practice",
            locale: .appLanguage,
            comment: "A lost Trickster duel comes back tomorrow, after short lessons."))
    case .open:
      return DuelRematch(
        passed: false, title: CheckpointCopy.rematchOpen(weekly: weekly, lessons: lessons))
    case .unrecognized, nil:
      return nil
    }
  }
}

private struct CheckpointReviewSheet: View {
  let load: CheckpointLoad
  let answers: [Components.Schemas.StudyBlockCompletion.CheckpointPayload.AnswersPayloadPayload]
  let given: [String: PracticeAnswer]
  let close: () -> Void

  var body: some View {
    NavigationStack {
      CheckpointReview(load: load, answers: answers, given: given)
        .navigationTitle(Text(CheckpointCopy.answers))
        .toolbarTitleDisplayMode(.inline)
        .sheetClose(close)
    }
    .presentationDetents([.large])
    .zoonkSheet()
  }
}

private struct CheckpointReview: View {
  let load: CheckpointLoad
  let answers: [Components.Schemas.StudyBlockCompletion.CheckpointPayload.AnswersPayloadPayload]
  let given: [String: PracticeAnswer]

  var body: some View {
    ZoonkList {
      CheckpointReviewRows(load: load, answers: answers, given: given)
    }
  }
}

private struct CheckpointReviewRows: View {
  let load: CheckpointLoad
  let answers: [Components.Schemas.StudyBlockCompletion.CheckpointPayload.AnswersPayloadPayload]
  /// The learner's picks from this visit; an answer given before it was right or isn't known.
  let given: [String: PracticeAnswer]

  var body: some View {
    ForEach(load.questions) { question in
      if let answer = answers.first(where: { $0.itemId == question.itemId }) {
        CheckpointReviewRow(
          question: question, answer: answer, given: given[question.itemId],
          labels: load.trueFalseLabels)
      }
    }
  }
}

/// A plain result's answers in the pane beside its score, as main's under the outcome where the
/// aside shows; one column opens them in a sheet instead (`PlainResultReviewButton`).
private struct DockedCheckpointReview: View {
  @Environment(\.isPaneSplit) private var isSplit

  let load: CheckpointLoad
  let answers: [Components.Schemas.StudyBlockCompletion.CheckpointPayload.AnswersPayloadPayload]
  let given: [String: PracticeAnswer]

  var body: some View {
    if isSplit, !answers.isEmpty {
      VStack(alignment: .leading, spacing: 8) {
        Text(CheckpointCopy.answers)
          .typeStyle(.section)
          .accessibilityAddTraits(.isHeader)

        DividedRows {
          CheckpointReviewRows(load: load, answers: answers, given: given)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

/// "See answers" in one column, where the answers aren't beside the score.
private struct PlainResultReviewButton: View {
  @Environment(\.isPaneSplit) private var isSplit

  let hasAnswers: Bool
  let action: () -> Void

  var body: some View {
    if hasAnswers, !isSplit {
      PracticeSecondaryButton(title: CheckpointCopy.seeAnswers, icon: nil, action: action)
    }
  }
}

private struct CheckpointReviewRow: View {
  let question: PracticeQuestion
  let answer: Components.Schemas.StudyBlockCompletion.CheckpointPayload.AnswersPayloadPayload
  let given: PracticeAnswer?
  let labels: PracticeTrueFalseLabels

  @Environment(\.legibilityWeight) private var legibility
  @State private var reportsQuestion = false

  var body: some View {
    let verdict = PracticeVerdict(isCorrect: answer.isCorrect)
    let correct: PracticeAnswer? = try? PracticeJSON.recode(answer.correctAnswer)

    RowLayout(alignment: .top) {
      RowSymbol(verdict.tone.symbol)
        .foregroundStyle(verdict.tone.words)
    } words: {
      VStack(alignment: .leading, spacing: 12) {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          LessonRichText(question.question)
            .typeStyle(.rowTitle)
            .accessibilityValue(Text(verdict.label))
            .frame(maxWidth: .infinity, alignment: .leading)

          Menu {
            Button {
              reportsQuestion = true
            } label: {
              Label {
                Text("Report a problem", tableName: "Feedback")
              } icon: {
                Image(systemName: "flag")
              }
            }
          } label: {
            Image(systemName: "ellipsis")
              .typeStyle(.rowTitle)
              .foregroundStyle(.mutedForeground)
          }
          .buttonStyle(.borderless)
          .accessibilityLabel(Text("Question options", tableName: "Practice"))
        }

        if let correct {
          if question.format == .multipleChoice || question.format == .trueFalse {
            PracticeItemView(
              question: question, labels: labels,
              result: PracticeItemResult(
                answer: given ?? (answer.isCorrect ? correct : .dontKnow),
                correctAnswer: correct, isCorrect: answer.isCorrect),
              isLocked: true, showsStatement: false, isReview: true, draft: .constant(nil))
          } else if let words = PracticeAnswerText.text(
            for: correct, question: question, labels: labels)
          {
            Text(PracticeAnswerText.rightAnswerLine(words), legibility: legibility)
              .typeStyle(.body)
          }
        }

        if let explanation = answer.explanation {
          LessonTextBlocks(explanation)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
        }

        if !answer.isCorrect, !answer.workedSteps.isEmpty {
          WorkedStepsView(steps: answer.workedSteps)
        }
      }
    } value: {
      EmptyView()
    }
    .feedbackSheet(
      isPresented: $reportsQuestion,
      context: FeedbackContext(
        contentID: question.itemId, contentKind: .item, screen: "checkpoint-review"),
      isReport: true)
  }
}

enum CheckpointCopy {
  static let answers = LocalizedStringResource(
    "The answers", table: "Practice",
    comment: "Title of the sheet with a finished challenge's questions, the right answers and why.")

  static let seeAnswers = LocalizedStringResource(
    "See answers", table: "Practice",
    comment:
      "Button on a finished challenge: opens its questions with the right answers and why. Not a review session to start, and not a count of answers."
  )

  static func title(_ checkpoint: Components.Schemas.Checkpoint) -> LocalizedStringResource {
    if checkpoint.mock {
      return LocalizedStringResource(
        "Mock exam", table: "Practice", comment: "Title of a weekly mock exam block.")
    }

    return checkpoint.isDuel
      ? LocalizedStringResource(
        "The Trickster", table: "Practice", comment: "Title of a Trickster duel.")
      : LocalizedStringResource(
        "Challenge", table: "Practice", comment: "Names a challenge's screen until it loads")
  }

  /// A lost fight that can be had again now: the week's this week, a phase's the next session.
  static func rematchOpen(weekly: Bool, lessons: Int) -> String {
    switch (weekly, lessons == 0) {
    case (true, true):
      String(
        localized: "Rematch this week", table: "Practice",
        comment: "A lost weekly Trickster fight can be fought again this week.")
    case (true, false):
      String(
        localized: "Rematch this week, after \(lessons) short lessons", table: "Practice",
        locale: .appLanguage,
        comment: "A lost weekly Trickster fight comes back this week, after short lessons.")
    case (false, true):
      String(
        localized: "Rematch next time you study", table: "Practice")
    case (false, false):
      String(
        localized: "Rematch next time you study, after \(lessons) short lessons",
        table: "Practice", locale: .appLanguage,
        comment: "A lost Trickster duel is back for the next session, after short lessons.")
    }
  }

  static func rematchTomorrow(lessons: Int) -> LocalizedStringResource {
    lessons == 0
      ? LocalizedStringResource(
        "Rematch tomorrow.", table: "Practice", comment: "A lost Trickster duel comes back.")
      : LocalizedStringResource(
        "Rematch tomorrow, after \(lessons) short lessons.", table: "Practice",
        locale: .appLanguage, comment: "A lost Trickster duel comes back after short lessons.")
  }
}
