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
  @Environment(\.activityRenderers) private var activityRenderers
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
  @State private var speechChecking = false
  /// A spoken question's Record takes Check's place in the bar, as in the lesson.
  @State private var recordInBar = RecordInBar()
  @State private var showsSaveReport = false
  @State private var pressedWithFocus: PracticeFocus?
  @State private var grade: MistakePracticeGrade?
  @State private var failures = 0
  @State private var shownAt = Date.now
  @State private var isExplaining = false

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
    guard let shown = ShownVerdict(state) else { return nil }
    let verdict = LessonBarVerdict.announcement(
      shown, language: nil, answersOnCanvas: shown.answersOnCanvas(activityRenderers),
      comesBack: false)
    return [verdict, drillReasonLine].compactMap { $0 }.joinedSentences()
  }

  /// A drill's own reason stands in for the feedback in the bar: saying "I'm not sure" on a
  /// no-guessing drill, or the trap a trap drill's miss fell for.
  private var drillReasonLine: String? {
    if grade?.notSure == true, entry.drill.kind == .noGuessing {
      return String(
        localized: "Good call. Saying you're not sure beats a guess.", table: "Practice",
        comment: "After saying 'I'm not sure' in a no-guessing drill.")
    }

    return grade?.trap.map {
      String(
        localized: "The trap: \($0)", table: "Practice",
        comment: "The misconception a trap drill's wrong answer fell for.")
    }
  }

  private var band: BarBand? {
    guard let shown = ShownVerdict(state) else { return nil }

    return BarBand(tone: shown.verdict.tone, arrives: true) {
      LessonBarVerdict(
        shown: shown, language: nil,
        save: grade?.fixedMistakeIds.isEmpty == false ? .fixed : nil,
        reason: drillReasonLine.map { Text(LessonRichText.typeset($0).text) },
        explain: explains(shown) ? { isExplaining = true } : nil)
    }
  }

  private func explains(_ shown: ShownVerdict) -> Bool {
    let laterDay = grade?.fixedMistakeIds.isEmpty != false && grade?.requiresLaterDay == true

    return laterDay
      || shown.explains(
        language: nil, answersOnCanvas: shown.answersOnCanvas(activityRenderers),
        boardMisses: LessonExplainView.boardMisses(shown, work: work) != nil, hasRecap: false,
        canExplainAnswer: false)
      || (drillReasonLine != nil && shown.reason(language: nil).reason != nil)
  }

  private func goOn() {
    isExplaining = false
    next()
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
      band: showsIdea ? nil : band, fillsHeight: !showsIdea && replay.step.keepsBankAtBottom()
    ) {
      if showsIdea, let lesson = entry.drill.lesson {
        DrillIdeaView(drill: entry.drill, lesson: lesson)
      } else {
        if !entry.drill.isIdeaFirst {
          DrillNoteView(drill: entry.drill, isAnswered: grade != nil)
        }
        content(.screen)
      }
    } response: {
      if !showsIdea {
        content(.turn)

        if case .spokenAnswer(let content, _) = replay.step.content,
          let heard = state.currentResult?.heard
        {
          LessonSpokenWordsView(heard: heard, language: content.language)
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

        actionRow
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
    .sheet(isPresented: $isExplaining) {
      if let shown = ShownVerdict(state) {
        VerdictExplainSheet(close: { isExplaining = false }) {
          LessonExplainView(
            shown: shown, store: nil, recap: nil,
            notes: AnyView(
              Group {
                if drillReasonLine != nil, let reason = shown.reason(language: nil).reason {
                  LessonRichText(reason)
                    .typeStyle(.reading)
                }
                if let grade { FixedMistakesNote(grade: grade) }
              }))
        } bar: {
          actionRow
        }
        .environment(work)
        .environment(recordInBar)
        .environment(prompt)
        .environment(\.lessonAudio, sounds)
      }
    }
  }

  private var actionRow: some View {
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
      if let promptURL = shownPrompt {
        LessonAudioButton(url: promptURL, style: .bar)
      }
      if grade != nil {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Continue", table: "Practice", comment: "Moves on after a grade."),
          action: goOn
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
      if entry.tutorAvailable {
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
    result.notSure = sentDontKnow
    result.lessonResult?.isSampleAnswer = result.notSure
    grade = result
    if let lessonResult = result.lessonResult {
      state.showReplayResult(replay.step.id, result: lessonResult)
    }
    answered(result)
  }

  private func send(retry: Bool = false, dontKnow: Bool = false) async {
    guard !speechChecking, state.phase == .playing, dontKnow || retry || canCheck else { return }
    let isDontKnow = retry ? sentDontKnow : dontKnow
    let answer = isDontKnow ? nil : (retry ? sent : state.currentAnswer)
    if sentDuration != nil && (sent != answer || sentDontKnow != isDontKnow) {
      attemptId = UUID().uuidString.lowercased()
      sentDuration = nil
    }
    sent = answer
    sentDontKnow = isDontKnow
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
