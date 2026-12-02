import SwiftUI

struct CheckpointScreen: View {
  let blockId: String
  var sessionId: String?

  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @Environment(\.practiceHooks) private var hooks
  @Environment(SettingsStore.self) private var settings
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.dismiss) private var dismiss
  @State private var load: PracticeLoad<CheckpointLoad> = .loading
  @State private var call = CallRead.none
  @State private var state: CheckpointDuelState?
  @State private var draft: PracticeAnswer?
  @State private var shownAt = Date.now
  @State private var showsReview = false
  @State private var showsEarned = false
  @State private var showsSaveReport = false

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
                  load: loaded, state: state,
                  buddy: learner.summary.value?.buddy ?? BuddyLook(),
                  soundsEnabled: soundsEnabled, showsReview: $showsReview,
                  showsEarned: $showsEarned
                ) {
                  dismiss()
                }
                .celebratesOnce(id: "checkpoint:\(blockId)")
                .completionMoments(
                  certificates: state.completion?.certificates ?? [],
                  ceremony: state.completion?.ceremony?.value1)
              } else {
                duel(loaded, state: state)
                  .studySkipOptions(
                    state.verdicts.isEmpty && !state.isPending
                      ? .task(.block(blockId), sessionID: sessionId) : nil)
              }
            }
          }
        }
      }
      .navigationTitle(Text(title))
      .navigationBarTitleDisplayMode(.inline)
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

  private var soundsEnabled: Bool { settings.preferences.value?.soundsEnabled ?? true }

  @ViewBuilder
  private func duel(_ loaded: CheckpointLoad, state: CheckpointDuelState) -> some View {
    if state.isDuel {
      duelLayout(loaded, state: state)
        .taskProgressBar(TricksterShieldBar(state: state))
    } else {
      duelLayout(loaded, state: state)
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
            "Continue", table: "Practice", comment: "Moves on after a grade."),
          isBusy: state.isPending
        ) { Task { await next() } }
      } else {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Check", table: "Practice", comment: "Sends the answer to be graded."),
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
      let plain: SoundCue = feedback.isCorrect ? .right : .miss
      let beat: SoundCue = feedback.isCorrect ? .crack : .knock
      Sounds.shared.play(state?.isDuel == true ? beat : plain, silent: !soundsEnabled)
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

/// A fight ends on the Trickster's own screen; a set of questions with no fight on its score. What
/// the questions earned for the day follows on its own page, until the story after a task takes it.
private struct CheckpointResultView: View {
  let load: CheckpointLoad
  let state: CheckpointDuelState
  let buddy: BuddyLook
  let soundsEnabled: Bool
  @Binding var showsReview: Bool
  @Binding var showsEarned: Bool
  let close: () -> Void

  private var checkpoint: Components.Schemas.Checkpoint { load.checkpoint }
  private var fresh: Components.Schemas.StudyBlockCompletion.CheckpointPayload? {
    state.completion?.checkpoint
  }

  private var correct: Int { fresh?.correct ?? checkpoint.result?.correct ?? state.correct }
  private var total: Int { fresh?.total ?? checkpoint.result?.total ?? state.questionCount }
  /// A set of questions with no fight is finished, never lost.
  private var won: Bool {
    !state.isDuel || (fresh?.passed ?? checkpoint.result?.passed ?? false)
  }

  private var brainPower: Int {
    state.completion?.ownBrainPower ?? (won ? checkpoint.reward.brainPower : 0)
  }

  /// A lost fight shows no extra moment.
  private var day: DayResult? {
    guard won,
      let day = state.completion.flatMap({ try? StudyJSON.recode($0, as: BlockMoment.self) })?.day,
      !day.isEmpty
    else { return nil }
    return day
  }

  var body: some View {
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
      } else if showsEarned, let day {
        PracticeTaskLayout(isResult: true) {
          DayMomentSections(result: day)
        } actions: {
          continueButton(close)
        }
      } else {
        PracticeTaskLayout(isResult: true, centersContent: state.isDuel) {
          if state.isDuel {
            DuelShowdown(
              facts: facts, buddy: buddy, arrives: state.completion != nil,
              soundsEnabled: soundsEnabled)
          } else {
            PracticeResultTitle(
              title: LocalizedStringResource(
                "Challenge done", table: "Practice",
                comment: "End of a set of questions with no Trickster fight."))
            PracticeResultNumbers(correct: correct, total: total, brainPower: brainPower)
          }
        } actions: {
          PracticeActionRow {
            if let answers = fresh?.answers, !answers.isEmpty {
              PracticeSecondaryButton(
                title: LocalizedStringResource(
                  "Review", table: "Practice",
                  comment: "Opens a finished challenge's answers with why."),
                icon: nil
              ) { showsReview = true }
            }

            continueButton {
              if day != nil { showsEarned = true } else { close() }
            }
          }
        }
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

  private func continueButton(_ action: @escaping () -> Void) -> some View {
    PracticeMainButton(
      title: LocalizedStringResource(
        "Continue", table: "Practice", comment: "Moves on after a grade."), action: action)
  }

  private var facts: DuelShowdownFacts {
    DuelShowdownFacts(
      answered: total, badge: won && checkpoint.reward.badge, brainPower: brainPower,
      correct: correct, outcome: won ? .won : .lost, passMark: state.passMark,
      rematch: won ? nil : rematch)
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
      ScrollView {
        CheckpointReview(load: load, answers: answers, given: given)
          .taskColumn(alignment: .leading)
          .padding(.vertical, 8)
      }
      .navigationTitle(
        Text(
          "Review", tableName: "Practice",
          comment: "Title of the sheet with a finished challenge's answers and why.")
      )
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
  /// The learner's picks from this visit; an answer given before it was right or isn't known.
  let given: [String: PracticeAnswer]

  var body: some View {
    VStack(alignment: .leading, spacing: 20) {
      ForEach(load.questions) { question in
        if let answer = answers.first(where: { $0.itemId == question.itemId }) {
          let correctAnswer: PracticeAnswer? = try? PracticeJSON.recode(answer.correctAnswer)

          VStack(alignment: .leading, spacing: 10) {
            QuestionTitle(text: question.question, isMuted: true)

            if let correctAnswer {
              PracticeItemView(
                question: question, labels: load.trueFalseLabels,
                result: PracticeItemResult(
                  answer: given[question.itemId] ?? (answer.isCorrect ? correctAnswer : .dontKnow),
                  correctAnswer: correctAnswer, isCorrect: answer.isCorrect),
                isLocked: true, showsStatement: false, isReview: true, draft: .constant(nil))
            }

            PracticeFeedbackPanel(
              verdict: PracticeVerdict(isCorrect: answer.isCorrect),
              correctAnswerText: correctAnswer.flatMap {
                PracticeAnswerText.correctLine(
                  feedbackIsCorrect: answer.isCorrect, correctAnswer: $0, question: question,
                  labels: load.trueFalseLabels)
              },
              explanation: answer.explanation,
              workedSteps: answer.isCorrect ? [] : answer.workedSteps)
          }
        }
      }
    }
    .padding(.top, 8)
  }
}

enum CheckpointCopy {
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
        localized: "Rematch next time you study", table: "Practice",
        comment: "A lost Trickster duel is back in the plan for the next session.")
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
