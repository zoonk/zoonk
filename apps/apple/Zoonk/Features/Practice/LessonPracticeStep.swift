import SwiftUI

/// Main's `LessonPracticeStep`: a lesson's question played outside its lesson, by the mistakes
/// notebook or a day's block, with the lesson's own screen, controls and verdict. What's around it
/// sends the answer, keeps the result and moves on.
///
/// Its parts are `AnyView` because Swift's optimizer all but hangs on a generic view that holds a
/// `LessonPlayerState`, which only a release build shows.
struct LessonPracticeStep: View {
  /// How the answer went out, and what came back beside the lesson's own result.
  struct Sending {
    var failures = 0
    var isDone = false
    /// Its "I don't know yet" is what's on its way.
    var isNotSure = false
    var dispute: SpokenTakeDispute?
    var save: VerdictSave?
    /// The take a verdict's missed words play from.
    var take: Data?
    var retry: () -> Void
  }

  let lesson: LessonReplay
  @Binding var state: LessonPlayerState
  let work: ActivityWork
  let segments: [TaskSegment]
  let index: Int
  let sending: Sending
  /// Where a failure to save is reported from.
  let screen: String
  /// The question as VoiceOver says it when the screen opens.
  var prompt: String? = nil
  var notes: AnyView? = nil
  var lead: AnyView? = nil
  var hints: AnyView? = nil
  /// The quieter answer beside the main action.
  var second: AnyView? = nil
  var ask: AnyView? = nil
  @Binding var speechChecking: Bool
  var waitForRun: @MainActor () async -> Bool = { true }
  var studySessionId: @MainActor () -> String? = { nil }
  var mistake: SpokenMistakeTarget? = nil
  var onPracticeGraded: (@MainActor (Components.Schemas.MistakePracticeFeedback) -> Void)? = nil
  /// Called where the learner can neither say nor hear what the screen asks today.
  var onUnplayable: (() -> Void)? = nil
  let resolveSpoken: @MainActor (SpokenAnswerVerdict) -> Void
  let check: @MainActor () -> Void
  let next: () -> Void

  @Environment(\.lessonAudio) private var audio
  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(\.spokenAnswerRecording) private var recording
  @State private var promptAudio = LessonPromptAudio()
  @State private var soundOwner = UUID().uuidString
  @State private var cantTalk = LessonTodayChoices.standard.isChosenToday(.cantTalk)
  @State private var cantListen = LessonTodayChoices.standard.isChosenToday(.cantListen)
  /// A spoken question's Record takes Check's place in the bar, as in the lesson.
  @State private var recordInBar = RecordInBar()
  /// The same for a tool's own action, such as Run.
  @State private var toolInBar = ToolInBar()
  @State private var showsSaveReport = false
  @State private var openedAt = Date.now
  @State private var isExplaining = false

  private struct Sound: Equatable {
    let prompt: URL?
    let line: URL?
  }

  private var step: LessonStep { lesson.step }

  private var context: LessonStepContext {
    LessonStepContext(
      lessonId: lesson.lessonId, answer: state.currentAnswer, result: state.currentResult,
      isLocked: state.phase != .playing, waitsForPicture: false,
      isHelped: state.helped.contains(step.id),
      select: { state.select($0, for: step.id) },
      showLine: { state.usedHint(on: step.id) },
      resolveSpoken: resolveSpoken,
      check: canCheck ? check : nil,
      complete: { answer in
        state.select(answer, for: step.id)
        check()
      })
  }

  private var canCheck: Bool {
    !speechChecking && state.phase == .playing
      && step.canCheck(state.currentAnswer, openedAt: openedAt)
  }

  private var mode: SpokenAnswerMode? {
    step.spokenAnswerMode(
      canSpeak: recording.input != nil, cantTalk: cantTalk, cantListen: cantListen,
      answer: state.currentAnswer, heard: state.currentResult?.heard)
  }

  private var isUnplayable: Bool {
    state.phase == .playing && (mode == .cantAnswer || (cantListen && step.isDictation))
  }

  private var shownPrompt: URL? {
    step.shownPromptAudio(spokenMode: mode, cantListen: cantListen)
  }

  private var line: URL? {
    step.lineAudio(
      spokenMode: mode, isShown: state.currentResult != nil || state.helped.contains(step.id))
  }

  private var sounds: LessonAudio { audio.owned(by: soundOwner) }

  private var announcement: String? {
    guard let shown = ShownVerdict(state) else { return nil }
    return LessonBarVerdict.announcement(
      shown, language: nil, answersOnCanvas: shown.answersOnCanvas(activityRenderers),
      comesBack: false)
  }

  private var band: BarBand? {
    if state.phase == .playing, let said = toolInBar.said {
      return BarBand(tone: said.tone, arrives: true) {
        ToolResult(said: said, replay: toolInBar.canReplay ? toolInBar.replayed : nil)
      }
    }

    guard let shown = ShownVerdict(state) else { return nil }

    let dispute = sending.dispute
    let tone = dispute?.tone(otherwise: shown.verdict.tone) ?? shown.verdict.tone

    return BarBand(tone: tone, arrives: true, dispute: dispute) {
      LessonBarVerdict(
        shown: shown, language: nil, save: sending.save, dispute: dispute,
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

  private var destination: PracticeFocus? {
    if sending.isDone { return .next }
    if state.phase == .checking { return sending.isNotSure ? .notSure : .check }
    return sending.failures > 0 ? .retry : .answer
  }

  private func goOn() {
    isExplaining = false
    sending.dispute?.release()
    next()
  }

  var body: some View {
    let sound = Sound(prompt: shownPrompt, line: line)

    PracticeTaskLayout(
      reading: step.reading, segments: segments, index: index,
      note: recordInBar.note ?? sending.dispute?.barNote, band: band,
      fillsHeight: step.hasWordBank(answer: state.currentAnswer, spokenMode: mode)
    ) {
      lead
      content(.screen)
    } response: {
      content(.turn)
      hints

      if case .spokenAnswer(let content, _) = step.content, let result = state.currentResult,
        let heard = result.heard, !result.isCorrect, sending.dispute?.isDisputed != true
      {
        LessonSpokenWordsView(
          heard: heard, language: content.language, line: content.targetText,
          needsSound: content.romanization != nil,
          transcript: result.answerText,
          take: sending.dispute?.localTake ?? sending.take)
      }
    } actions: {
      if !sending.isDone, state.phase == .playing, sending.failures > 0 {
        PracticeSaveError(
          failures: sending.failures, onReport: { showsSaveReport = true }, retry: sending.retry)
      }

      actionRow
    }
    .environment(work)
    .environment(\.replyLine, ReplyLine(step: step, language: lesson.targetLanguage))
    .environment(recordInBar)
    .environment(toolInBar)
    .environment(promptAudio)
    .environment(\.lessonAudio, sounds)
    .announcesStatus(announcement ?? toolInBar.said?.spoken)
    .answerSounds(
      answer: state.currentAnswer,
      verdict: state.countedVerdict(step.id).map(SoundCue.verdict)
    )
    .practiceFlow(destination, lessonPrompt: prompt)
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: screen, reportType: .saveFailure), isReport: true
    )
    .onChange(of: cantTalk) { _, value in
      LessonTodayChoices.standard.setChosenToday(.cantTalk, value)
    }
    .onChange(of: cantListen) { _, value in
      LessonTodayChoices.standard.setChosenToday(.cantListen, value)
    }
    .onChange(of: isUnplayable, initial: true) { _, isUnplayable in
      if isUnplayable { onUnplayable?() }
    }
    .onChange(of: sound, initial: true) { _, sound in
      promptAudio.enter(
        prompt: sound.prompt, line: sound.line,
        isSaid: sound.line != nil && state.currentResult != nil, audio: sounds)
    }
    // A question asked again, as a practice is, closes what explained its last answer.
    .onChange(of: sending.isDone) { _, isDone in
      if !isDone { isExplaining = false }
    }
    .onDisappear { sounds.stop() }
    .presentsSheet(isPresented: $isExplaining) {
      if let shown = ShownVerdict(state) {
        PracticeExplainSheet(close: { isExplaining = false }) {
          LessonExplainView(shown: shown, store: nil, recap: nil, notes: notes)
        } bar: {
          actionRow
        }
        .environment(work)
        .environment(recordInBar)
        .environment(promptAudio)
        .environment(\.lessonAudio, sounds)
      }
    }
  }

  private var actionRow: some View {
    PracticeActionRow {
      second

      if let sound = shownPrompt ?? line {
        LessonAudioButton(url: sound, style: .bar)
          .disabled(recordInBar.isRecording)
      }

      if sending.isDone {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Continue", table: "Practice", comment: "Moves on after a grade."),
          action: goOn
        )
        .practiceFocus(.next)
      } else if state.phase == .playing, let action = toolInBar.action {
        PracticeMainButton(
          title: action.title, isBusy: action.isBusy, isDisabled: action.isDisabled,
          action: toolInBar.pressed
        )
        .practiceFocus(.check)
      } else if let record = recordInBar.button, !speechChecking {
        recordInBar.resendButton
        record
          .practiceMainAction()
      } else {
        // A board checked pair by pair sends itself with its last pair, so its action waits as
        // Continue.
        PracticeMainButton(
          title: step.kind == .reply
            ? LessonActionBar.sendTitle
            : step.checksEachPair
              ? LocalizedStringResource(
                "Continue", table: "Practice")
              : LocalizedStringResource(
                "Check", table: "Practice", comment: "Sends the answer to be graded."),
          isBusy: (state.phase == .checking && !sending.isNotSure) || speechChecking,
          isDisabled: !canCheck, action: check
        )
        .practiceFocus(.check)
      }

      ask
    }
  }

  private func content(_ part: LessonStepPart) -> some View {
    LessonQuestionStepView(
      step: step, context: context, part: part,
      cantTalk: $cantTalk, cantListen: $cantListen,
      waitForRun: waitForRun, studySessionId: studySessionId, mistake: mistake,
      onPracticeGraded: onPracticeGraded,
      onCheckingChanged: { busy in speechChecking = busy }
    )
    .id(state.rounds[step.id])
    .environment(\.lessonLanguage, lesson.targetLanguage)
    .environment(\.contentLocale, formattingLocale(lesson.language))
  }
}
