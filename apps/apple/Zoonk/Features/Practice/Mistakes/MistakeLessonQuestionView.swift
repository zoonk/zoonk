import SwiftUI

struct MistakeLessonQuestionView: View {
  let replay: MistakeLessonReplay
  let entry: MistakePracticeEntry
  let segments: [TaskSegment]
  let index: Int
  let run: MistakeRun
  let onStale: @MainActor @Sendable () -> Void
  let waitForAnswer: @MainActor () async -> Bool
  let checking: () -> Void
  let failed: () -> Void
  let answered: (MistakePracticeGrade) -> Void
  /// A wrong spoken take "I said it right" can take back, for the run to count out when it does.
  let disputable: (SpokenTakeDispute) -> Void
  let next: () -> Void

  @Environment(PracticeStore.self) private var practice
  @Environment(\.lessonAudio) private var audio
  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(\.spokenAnswerRecording) private var recording
  @State private var state: LessonPlayerState
  @State private var work: ActivityWork
  @State private var prompt = LessonPromptAudio()
  @State private var soundOwner = UUID().uuidString
  @State private var cantTalk = LessonTodayChoices.standard.isChosenToday(.cantTalk)
  @State private var cantListen = LessonTodayChoices.standard.isChosenToday(.cantListen)
  @State private var attemptId = UUID().uuidString.lowercased()
  @State private var sent: LessonAnswer?
  @State private var sentDuration: Int?
  @State private var sentDontKnow = false
  @State private var speechChecking = false
  /// A spoken question's Record takes Check's place in the bar, as in the lesson.
  @State private var recordInBar = RecordInBar()
  @State private var canvasAction = CanvasAction()
  @State private var showsSaveReport = false
  @State private var grade: MistakePracticeGrade?
  @State private var failures = 0
  @State private var openedAt = Date.now
  @State private var shownAt = Date.now
  @State private var isExplaining = false
  @State private var dispute: SpokenTakeDispute?

  init(
    replay: MistakeLessonReplay, entry: MistakePracticeEntry, segments: [TaskSegment], index: Int,
    run: MistakeRun, onStale: @escaping @MainActor @Sendable () -> Void,
    waitForAnswer: @escaping @MainActor () async -> Bool,
    checking: @escaping () -> Void,
    failed: @escaping () -> Void, answered: @escaping (MistakePracticeGrade) -> Void,
    disputable: @escaping (SpokenTakeDispute) -> Void, next: @escaping () -> Void
  ) {
    var replay = replay
    replay.step = replay.step.forNotebook
    self.replay = replay
    self.entry = entry
    self.segments = segments
    self.index = index
    self.run = run
    self.onStale = onStale
    self.waitForAnswer = waitForAnswer
    self.checking = checking
    self.failed = failed
    self.answered = answered
    self.disputable = disputable
    self.next = next
    var opening = LessonPlayerState(lessonId: replay.lessonId, steps: [replay.step])
    opening.startPractice(draft: entry.draft)
    if let submitted = entry.submitted, let result = submitted.grade.lessonResult {
      opening.select(.activity(submitted.answer), for: replay.step.id)
      opening.showReplayResult(replay.step.id, result: result)
      _grade = State(initialValue: submitted.grade)
    }
    _state = State(initialValue: opening)
    let template: String? =
      if case .activity(let content) = replay.step.content, content.practice != nil {
        content.template
      } else { nil }
    _work = State(initialValue: ActivityWork(template: template, fields: entry.draft?.work ?? [:]))
  }

  private var context: LessonStepContext {
    LessonStepContext(
      lessonId: replay.lessonId, answer: state.currentAnswer,
      result: state.currentResult,
      isLocked: state.phase != .playing, waitsForPicture: false,
      select: { state.select($0, for: replay.step.id) }, resolveSpoken: resolveSpoken,
      check: canCheck ? check : nil,
      complete: { answer in
        state.select(answer, for: replay.step.id)
        check()
      })
  }

  private var announcement: String? {
    guard guided == nil, let shown = ShownVerdict(state) else { return nil }
    return LessonBarVerdict.announcement(
      shown, language: nil, answersOnCanvas: shown.answersOnCanvas(activityRenderers),
      comesBack: false)
  }

  private var notes: MistakeAnswerNotes? {
    grade.flatMap {
      MistakeAnswerNotes(
        drill: entry.drill, grade: $0, notSure: $0.lessonResult?.isSampleAnswer == true)
    }
  }

  private var band: BarBand? {
    guard let shown = ShownVerdict(state) else { return nil }

    let tone = dispute?.tone(otherwise: shown.verdict.tone) ?? shown.verdict.tone

    return BarBand(tone: tone, arrives: true, dispute: dispute) {
      LessonBarVerdict(
        shown: shown, language: nil,
        save: grade?.notebookMark, dispute: dispute,
        explain: explains(shown) ? { isExplaining = true } : nil)
    }
  }

  private func explains(_ shown: ShownVerdict) -> Bool {
    notes != nil
      || shown.explains(
        language: nil, answersOnCanvas: shown.answersOnCanvas(activityRenderers),
        boardMisses: LessonExplainView.boardSays(shown, renderers: activityRenderers, work: work),
        hasRecap: false,
        canExplainAnswer: false)
  }

  private func goOn() {
    isExplaining = false
    dispute?.release()
    if replay.step.practice != nil { practice.savePlace(nil, mistakeId: entry.mistakeId, run: run) }
    next()
  }

  private var sounds: LessonAudio {
    audio.owned(by: soundOwner)
  }

  private var mode: SpokenAnswerMode? {
    replay.step.spokenAnswerMode(
      canSpeak: recording.input != nil, cantTalk: cantTalk, cantListen: cantListen,
      answer: state.currentAnswer,
      heard: state.currentResult?.heard)
  }

  private var shownPrompt: URL? {
    return replay.step.shownPromptAudio(spokenMode: mode, cantListen: cantListen)
  }

  private var destination: PracticeFocus? {
    if grade != nil { return .next }
    if state.phase == .checking { return sentDontKnow ? .notSure : .check }
    return failures > 0 ? .retry : .answer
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

    if let take = verdict.dispute, !result.isCorrect {
      dispute = take
      disputable(take)
    }
  }

  private func check() { Task { await send() } }

  private var canCheck: Bool {
    !speechChecking && state.phase == .playing
      && replay.step.canCheck(state.currentAnswer, openedAt: openedAt)
  }

  /// A missed practice comes back with only the turns that were missed.
  private var guided: GuidePlay? {
    guard state.playsTurns, let guide = replay.step.guide, let turns = state.guideWork,
      let turn = state.turn
    else { return nil }
    return GuidePlay(
      guide: guide, work: turns, index: turn, isReviewing: state.phase == .feedback,
      save: { turns, _ in work.set(turns, for: GuideWork.draftKey) },
      rereadNext: { state.rereadNextTurn() }, finish: finishTurns)
  }

  /// Every press was already judged, so leaving the last turn sends them and goes on.
  private func finishTurns(_ turns: GuideWork) {
    if grade != nil {
      goOn()
      return
    }
    guard state.phase == .playing, let guide = replay.step.guide,
      let answer = try? ActivityAnswer.turns(turns.played(guide))
    else { return }
    state.select(.activity(answer), for: replay.step.id)
    check()
  }

  @ViewBuilder
  private var saveError: some View {
    if grade == nil, state.phase == .playing, failures > 0 {
      PracticeSaveError(
        failures: failures, onReport: { showsSaveReport = true },
        retry: { Task { await send(retry: true) } })
    }
  }

  private var question: some View {
    PracticeTaskLayout(
      reading: replay.step.reading, segments: segments, index: index,
      note: recordInBar.note ?? dispute?.barNote,
      band: band,
      fillsHeight: replay.step.hasWordBank(answer: state.currentAnswer, spokenMode: mode)
    ) {
      if !entry.drill.isIdeaFirst {
        DrillNoteView(drill: entry.drill)
      }
      content(.screen)
    } response: {
      content(.turn)
      if grade == nil {
        PracticeSolution(state: state) {
          state.usedHint(on: replay.step.id)
          state.select(.activity(.solution), for: replay.step.id)
          check()
        }
      }

      if case .spokenAnswer(let content, _) = replay.step.content,
        let heard = state.currentResult?.heard, dispute?.isDisputed != true
      {
        LessonSpokenWordsView(
          heard: heard, language: content.language, transcript: state.currentResult?.answerText,
          take: dispute?.localTake)
      }
    } actions: {
      saveError
      actionRow
    }
  }

  var body: some View {
    let promptURL = shownPrompt

    Group {
      if let guided, case .activity(let content) = replay.step.content {
        GuideScreen(
          play: guided, step: replay.step, content: content, isBusy: state.phase == .checking,
          note: failures > 0 && state.phase == .playing ? BarNote { saveError } : nil,
          canGoBack: state.canGoBack, back: { state.goBack() }
        ) {
          askButton
        }
        .taskProgressBar(PracticeSegments(segments: segments, index: index))
      } else {
        question
      }
    }
    .environment(work)
    .onChange(of: work.fields) { state.editPractice(work: work.fields) }
    .onChange(of: state.drafts[replay.step.id]) { _, draft in
      if let draft, state.phase == .playing {
        practice.savePlace(draft, mistakeId: entry.mistakeId, run: run)
      }
    }
    .environment(\.replyLine, ReplyLine(step: replay.step, language: replay.targetLanguage))
    .environment(recordInBar)
    .environment(canvasAction)
    .trackQuestionTime($shownAt)
    .environment(prompt)
    .environment(\.lessonAudio, sounds)
    .announcesStatus(announcement)
    .answerSounds(
      answer: state.currentAnswer,
      verdict: guided == nil
        ? state.countedVerdict(replay.step.id).map(SoundCue.verdict) : nil
    )
    .practiceFlow(destination, lessonPrompt: entry.missedQuestion)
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
        PracticeExplainSheet(close: { isExplaining = false }) {
          LessonExplainView(
            shown: shown, store: nil, recap: nil,
            notes: notes.map { AnyView($0) })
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
      if grade?.answerId != nil, case .activity(let content) = replay.step.content,
        content.practice != nil
      {
        PracticeRetryButton {
          isExplaining = false
          state.repeatPractice(round: (state.rounds[replay.step.id] ?? 0) + 1)
          work = ActivityWork(template: content.template, fields: [:])
          grade = nil
          attemptId = UUID().uuidString.lowercased()
          sentDuration = nil
          failures = 0
        }
      } else if grade == nil, replay.step.practice == nil {
        PracticeNotSureButton(
          drill: entry.drill,
          freeResponse: [.typedAnswer, .spokenAnswer, .fillBlank].contains(replay.step.kind)
            || replay.step.checksEachPair,
          isBusy: state.phase == .checking && sentDontKnow,
          isDisabled: speechChecking || state.phase != .playing
        ) {
          Task { await send(dontKnow: true) }
        }
      }
      if let promptURL = shownPrompt {
        LessonAudioButton(url: promptURL, style: .bar)
      }
      if grade != nil {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Continue", table: "Practice"),
          action: goOn
        )
        .practiceFocus(.next)
      } else if state.phase == .playing, let press = canvasAction.press {
        PracticeMainButton(
          title: press.title, isDisabled: press.isDisabled, action: press.run
        )
        .practiceFocus(.check)
      } else if let next = state.practiceAdvance {
        PracticeMainButton(title: next.title) {
          state.select(.activity(next.answer), for: replay.step.id)
        }.practiceFocus(.check)
      } else if let record = recordInBar.button, !speechChecking {
        recordInBar.resendButton
        record
          .practiceMainAction()
      } else {
        // A board checked pair by pair sends itself with its last pair, so its action waits as
        // Continue.
        PracticeMainButton(
          title: replay.step.kind == .reply
            ? LessonActionBar.sendTitle
            : replay.step.checksEachPair
              ? LocalizedStringResource(
                "Continue", table: "Practice")
              : LocalizedStringResource(
                "Check", table: "Practice"),
          isBusy: (state.phase == .checking && !sentDontKnow) || speechChecking,
          isDisabled: !canCheck
        ) {
          Task { await send() }
        }
        .practiceFocus(.check)
      }
      askButton
    }
  }

  @ViewBuilder
  private var askButton: some View {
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

  private func content(_ part: LessonStepPart) -> some View {
    LessonQuestionStepView(
      step: replay.step, context: context, part: part,
      cantTalk: $cantTalk, cantListen: $cantListen,
      waitForRun: waitForAnswer,
      mistake: SpokenMistakeTarget(
        mistakeId: entry.mistakeId, attemptId: attemptId,
        run: run, onStale: onStale, questionStartedAt: shownAt),
      onPracticeGraded: { feedback in
        if let result = try? MistakePracticeGrade(feedback) { show(result) }
      },
      onCheckingChanged: { busy in
        speechChecking = busy
        if busy { checking() } else if grade == nil { failed() }
      }
    )
    .id(state.rounds[replay.step.id])
    .environment(\.lessonLanguage, replay.targetLanguage)
  }

  private func show(_ feedback: MistakePracticeGrade) {
    var result = feedback
    switch sent {
    case .typedAnswer, .reading, .reply, .listening: result.lessonResult?.answerText = sent?.text
    default: break
    }
    let checked = result.lessonResult?.checked
    result.lessonResult?.isSampleAnswer = sentDontKnow && checked == false
    if sentDontKnow, let sample = replay.step.spokenSampleAnswer(mode: mode) {
      result.lessonResult?.correctAnswer = sample
    }
    grade = result
    if let lessonResult = result.lessonResult {
      state.showReplayResult(replay.step.id, result: lessonResult)
    }
    answered(result)
    if sent?.playedTurns != nil { goOn() }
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
    guard await waitForAnswer() else { return }
    switch await practice.write(
      .answered,
      { identity in
        try await practice.api.answerLessonMistake(
          token: identity.bearerToken, mistakeId: entry.mistakeId, stepId: replay.step.id,
          answer: answer, durationMs: sentDuration ?? 0,
          attemptId: attemptId, run: run,
          usedHelp: state.helped.contains(replay.step.id) ? true : nil,
          practiceRetry: state.practicingAgain ? true : nil)
      })
    {
    case .done(let result):
      show(result)
    case .failed(.notFound): onStale()
    case .failed, .refused:
      failures += 1
      state.failChecking()
      failed()
    case .obsolete: break
    }
  }
}
