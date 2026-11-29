import SwiftUI

struct MistakeLessonQuestionView: View {
  let replay: MistakeLessonReplay
  let entry: MistakePracticeEntry
  let segments: [TaskSegment]
  let index: Int
  let goalId: String?
  let scope: MistakePracticeScope
  let answerIds: [String]
  let checking: () -> Void
  let failed: () -> Void
  let answered: (MistakePracticeGrade) -> Void
  let next: () -> Void

  @Environment(PracticeStore.self) private var practice
  @Environment(\.practiceFocus) private var focuses
  @Environment(\.lessonAudio) private var audio
  @Environment(\.spokenAnswerRecording) private var recording
  @State private var state: LessonPlayerState
  @State private var work = ActivityWork()
  @State private var prompt = LessonPromptAudio()
  @State private var soundOwner = UUID().uuidString
  @State private var cantTalk = LessonTodayChoices.standard.isChosenToday(.cantTalk)
  @State private var cantListen = LessonTodayChoices.standard.isChosenToday(.cantListen)
  @State private var attemptId = UUID().uuidString.lowercased()
  @State private var sent: LessonAnswer?
  @State private var sentDuration: Int?
  @State private var showsIdea: Bool
  @State private var sentDontKnow = false
  @State private var sentTimedOut = false
  @State private var speechChecking = false
  /// A spoken question's Record takes Check's place in the bar, as in the lesson.
  @State private var recordInBar = RecordInBar()
  @State private var showsSaveReport = false
  @State private var pressedWithFocus: PracticeFocus?
  @State private var grade: MistakePracticeGrade?
  @State private var failures = 0
  @State private var shownAt = Date.now

  init(
    replay: MistakeLessonReplay, entry: MistakePracticeEntry, segments: [TaskSegment], index: Int,
    goalId: String?, scope: MistakePracticeScope, answerIds: [String],
    checking: @escaping () -> Void,
    failed: @escaping () -> Void, answered: @escaping (MistakePracticeGrade) -> Void,
    next: @escaping () -> Void
  ) {
    self.replay = replay
    self.entry = entry
    self.segments = segments
    self.index = index
    self.goalId = goalId
    self.scope = scope
    self.answerIds = answerIds
    self.checking = checking
    self.failed = failed
    self.answered = answered
    self.next = next
    _showsIdea = State(initialValue: entry.drill.isIdeaFirst)
    _state = State(initialValue: LessonPlayerState(lessonId: replay.lessonId, steps: [replay.step]))
  }

  private var context: LessonStepContext {
    LessonStepContext(
      lessonId: replay.lessonId, answer: state.currentAnswer, result: state.currentResult,
      isLocked: state.phase != .playing, waitsForPicture: false,
      select: { state.select($0, for: replay.step.id) }, resolveSpoken: resolveSpoken,
      check: canCheck ? check : nil,
      complete: { answer in
        state.select(answer, for: replay.step.id)
        check()
      })
  }

  private var announcement: String? {
    guard let result = state.currentResult else { return nil }
    return [String(localized: LessonVerdict.of(result, step: replay.step).title), result.feedback]
      .compactMap { $0 }.joinedSentences()
  }

  private var sounds: LessonAudio {
    audio.owned(by: soundOwner)
  }

  private var shownPrompt: URL? {
    guard !showsIdea else { return nil }
    let mode = replay.step.spokenAnswerMode(
      canSpeak: recording.input != nil, cantTalk: cantTalk, cantListen: cantListen,
      lockedAnswer: state.phase == .playing ? nil : state.currentAnswer,
      heard: state.currentResult?.heard)
    return replay.step.shownPromptAudio(spokenMode: mode, cantListen: cantListen)
  }

  private func press(_ control: PracticeFocus) {
    pressedWithFocus = focuses?.has(control) == true ? control : nil
  }

  /// As main's `getPracticeTutorItem`: a timed screen's clock never waits on the buddy, so it's
  /// offered there only once the answer is checked.
  private var offersAsk: Bool {
    let answered = grade.map { $0.lessonResult?.checked != false } ?? false
    return entry.tutorAvailable && (answered || entry.drill.timeLimitSeconds == nil)
  }

  private var tutorAnswer: LessonAnswer? {
    guard grade?.lessonResult?.checked == true else { return nil }
    return state.currentAnswer ?? state.currentResult?.answerText.map { .spokenAnswer(text: $0) }
  }

  private func resolveSpoken(_ verdict: SpokenAnswerVerdict) {
    guard var result = state.currentResult else { return }
    result.answerText = verdict.transcript
    result.heard = verdict.heard
    state.showReplayResult(replay.step.id, result: result)
  }

  private func check() { Task { await send() } }

  private var canCheck: Bool {
    !speechChecking && state.phase == .playing
      && replay.step.canCheck(state.currentAnswer, openedAt: shownAt)
  }

  var body: some View {
    let promptURL = shownPrompt

    PracticeTaskLayout(
      segments: segments, index: index, note: recordInBar.note,
      fillsHeight: !showsIdea && replay.step.checkAddedPlace(isOneColumn: true) == .aboveBank
    ) {
      if showsIdea, let lesson = entry.drill.lesson {
        DrillIdeaView(drill: entry.drill, lesson: lesson)
      } else {
        if !entry.drill.isIdeaFirst {
          DrillNoteView(drill: entry.drill, isAnswered: grade != nil)
        }
        if let seconds = entry.drill.timeLimitSeconds, grade == nil, state.phase == .playing {
          DrillCountdownView(seconds: seconds, start: shownAt) {
            Task { await send(dontKnow: true, timedOut: true) }
          }
        }
        content(.screen)
      }
    } response: {
      if !showsIdea {
        ReplayTurn(step: replay.step) {
          content(.turn)
        } added: {
          checkAdded
        }
      }
    } actions: {
      if showsIdea {
        DrillIdeaActions(ask: entry.drill.lesson.map(PracticeAskTarget.lesson)) {
          showsIdea = false
          shownAt = .now
        }
      } else {
        if grade == nil, failures > 0 {
          PracticeSaveError(
            failures: failures, onReport: { showsSaveReport = true },
            retry: { Task { await send(retry: true) } })
        }

        PracticeActionRow {
          if grade == nil {
            QuestionDontKnowButton(
              title: entry.drill.kind == .noGuessing
                ? LocalizedStringResource(
                  "I'm not sure", table: "Practice",
                  comment: "Honest way out of a guess in a no-guessing drill.")
                : LocalizedStringResource(
                  "I don't know yet", table: "Practice",
                  comment: "Answers a question as not known yet."),
              isDisabled: speechChecking || state.phase != .playing
            ) {
              press(.notSure)
              Task { await send(dontKnow: true) }
            }
            .practiceFocus(.notSure)
          }
          if let promptURL {
            LessonAudioButton(url: promptURL, style: .bar)
          }
          if grade != nil {
            PracticeMainButton(
              title: LocalizedStringResource(
                "Continue", table: "Practice", comment: "Moves on after a grade."),
              action: next
            )
            .practiceFocus(.next)
          } else if case .challenge(let challenge) = replay.step.content,
            !isChallengeEnded(challenge)
          {
            PracticeMainButton(
              title: LocalizedStringResource(
                "Continue", table: "Practice", comment: "Moves on after a grade."),
              isDisabled: !challengeCanContinue(challenge)
            ) { state.continueLesson() }
          } else if let record = recordInBar.button, !speechChecking {
            record
              .practiceMainAction()
          } else {
            // A board checked pair by pair sends itself with its last pair, so its action waits as
            // Continue.
            PracticeMainButton(
              title: replay.step.checksEachPair
                ? LocalizedStringResource(
                  "Continue", table: "Practice", comment: "Moves on after a grade.")
                : LocalizedStringResource(
                  "Check", table: "Practice", comment: "Sends the answer to be graded."),
              isBusy: state.phase == .checking || speechChecking,
              isDisabled: !canCheck
            ) {
              press(.check)
              Task { await send() }
            }
            .practiceFocus(.check)
          }
          if offersAsk {
            TutorAskButton(
              scope: .step(
                lessonId: replay.lessonId, stepId: replay.step.id,
                stepNumber: replay.step.position + 1,
                answer: tutorAnswer,
                suggestions: [], mistakeId: entry.mistakeId),
              quote: entry.missedQuestion
            )
            .tutorAskIcon()
          }
        }
      }
    }
    .environment(work)
    .environment(recordInBar)
    .environment(prompt)
    .environment(\.lessonAudio, sounds)
    .announcesStatus(announcement)
    .onChange(of: grade) { _, grade in
      if grade != nil, pressedWithFocus != nil {
        focuses?.move(to: .next)
        pressedWithFocus = nil
      }
    }
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: "mistake-practice", reportType: .saveFailure), isReport: true
    )
    .onChange(of: cantTalk) { _, value in
      LessonTodayChoices.standard.setChosenToday(.cantTalk, value)
    }
    .onChange(of: cantListen) { _, value in
      LessonTodayChoices.standard.setChosenToday(.cantListen, value)
    }
    .onChange(of: promptURL, initial: true) { _, url in
      prompt.enter(prompt: url, audio: sounds)
    }
    .onDisappear { sounds.stop() }
  }

  @ViewBuilder private var checkAdded: some View {
    if let result = state.currentResult {
      LessonVerdictView(
        step: replay.step, answer: state.currentAnswer, result: result, willReturn: false,
        notes: AnyView(
          Group {
            DrillAnswerNotes(
              drill: entry.drill, notSure: grade?.notSure == true,
              timedOut: sentTimedOut, trap: grade?.trap)
            if let grade { FixedMistakesNote(grade: grade) }
          }))
    }
  }

  private func content(_ part: LessonStepPart) -> some View {
    LessonQuestionStepView(
      step: replay.step, state: state, context: context, part: part,
      cantTalk: $cantTalk, cantListen: $cantListen,
      mistake: SpokenMistakeTarget(
        mistakeId: entry.mistakeId, attemptId: attemptId,
        goalId: scope.goal(goalId), blockId: scope.blockId, mockId: scope.mockId,
        answerIds: answerIds, questionStartedAt: shownAt),
      onPracticeGraded: { feedback in
        if let result = try? MistakePracticeGrade(feedback) { show(result) }
      },
      onCheckingChanged: { busy in
        speechChecking = busy
        if busy { checking() } else if grade == nil { failed() }
      })
  }

  private func isChallengeEnded(_ content: ChallengeContent) -> Bool {
    if case .ended = ChallengeProgress(
      content: content,
      picks: state.challengePicks(replay.step.id), shown: state.revealed[replay.step.id] ?? 0)
    {
      true
    } else {
      false
    }
  }

  private func challengeCanContinue(_ content: ChallengeContent) -> Bool {
    switch ChallengeProgress(
      content: content,
      picks: state.challengePicks(replay.step.id), shown: state.revealed[replay.step.id] ?? 0)
    {
    case .intro: true
    case .deciding(_, _, _, let pending): pending != nil
    case .ended: false
    }
  }

  private func show(_ feedback: MistakePracticeGrade) {
    var result = feedback
    result.notSure = sentDontKnow && !sentTimedOut
    result.lessonResult?.isSampleAnswer = result.notSure
    grade = result
    if let lessonResult = result.lessonResult {
      state.showReplayResult(replay.step.id, result: lessonResult)
    }
    answered(result)
  }

  private func send(retry: Bool = false, dontKnow: Bool = false, timedOut: Bool = false) async {
    guard !speechChecking, state.phase == .playing, dontKnow || retry || canCheck else { return }
    let isDontKnow = retry ? sentDontKnow : dontKnow
    let answer = isDontKnow ? nil : (retry ? sent : state.currentAnswer)
    if sentDuration != nil && (sent != answer || sentDontKnow != isDontKnow) {
      attemptId = UUID().uuidString.lowercased()
      sentDuration = nil
    }
    sent = answer
    sentDontKnow = isDontKnow
    if !retry { sentTimedOut = timedOut }
    if isDontKnow { state.select(nil, for: replay.step.id) }
    if sentDuration == nil { sentDuration = Int(Date.now.timeIntervalSince(shownAt) * 1000) }
    state.startReplayChecking()
    checking()
    switch await practice.write(
      .answered,
      { identity in
        try await practice.api.answerLessonMistake(
          token: identity.bearerToken, mistakeId: entry.mistakeId, stepId: replay.step.id,
          answer: answer, durationMs: sentDuration ?? 0,
          attemptId: attemptId, runAnswerIds: answerIds, goalId: goalId, scope: scope)
      })
    {
    case .done(let result):
      show(result)
    case .failed, .refused:
      failures += 1
      state.failChecking()
      if let pressedWithFocus { focuses?.move(to: pressedWithFocus) }
      failed()
    case .obsolete: break
    }
  }
}

/// What a check adds goes where the lesson puts it: above a word bank that waits at the bottom of
/// one column, under the bank on a spread, and under the turn on a step without a bank.
private struct ReplayTurn<Turn: View, Added: View>: View {
  @Environment(\.isPaneSplit) private var isPaneSplit

  let step: LessonStep
  @ViewBuilder let turn: Turn
  @ViewBuilder let added: Added

  var body: some View {
    let place = step.checkAddedPlace(isOneColumn: !isPaneSplit)

    turn
      .wordBankAdded(added, at: place)

    if place == .underScreen {
      added
    }
  }
}
