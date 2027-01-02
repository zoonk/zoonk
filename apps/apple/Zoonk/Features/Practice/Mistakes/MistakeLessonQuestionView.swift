import SwiftUI

struct MistakeLessonQuestionView: View {
  let replay: LessonReplay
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
  @Environment(\.spokenAnswerRecording) private var recording
  @State private var state: LessonPlayerState
  @State private var work: ActivityWork
  @State private var attemptId = UUID().uuidString.lowercased()
  @State private var sent: LessonAnswer?
  @State private var sentDuration: Int?
  @State private var sentDontKnow = false
  @State private var speechChecking = false
  @State private var grade: MistakePracticeGrade?
  @State private var failures = 0
  @State private var shownAt = Date.now
  @State private var dispute: SpokenTakeDispute?

  init(
    replay: LessonReplay, entry: MistakePracticeEntry, segments: [TaskSegment], index: Int,
    run: MistakeRun, onStale: @escaping @MainActor @Sendable () -> Void,
    waitForAnswer: @escaping @MainActor () async -> Bool,
    checking: @escaping () -> Void,
    failed: @escaping () -> Void, answered: @escaping (MistakePracticeGrade) -> Void,
    disputable: @escaping (SpokenTakeDispute) -> Void, next: @escaping () -> Void
  ) {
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

  private var notes: MistakeAnswerNotes? {
    grade.flatMap {
      MistakeAnswerNotes(
        drill: entry.drill, grade: $0, notSure: $0.lessonResult?.isSampleAnswer == true)
    }
  }

  private func goOn() {
    if replay.step.practice != nil { practice.savePlace(nil, mistakeId: entry.mistakeId, run: run) }
    next()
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

  var body: some View {
    LessonPracticeStep(
      lesson: replay, state: $state, work: work, segments: segments, index: index,
      sending: .init(
        failures: failures, isDone: grade != nil, isNotSure: sentDontKnow, dispute: dispute,
        save: grade?.notebookMark, retry: { Task { await send(retry: true) } }),
      screen: "mistake-practice", prompt: entry.missedQuestion, notes: notes.map { AnyView($0) },
      lead: lead, hints: hints, second: secondAnswer, ask: ask,
      speechChecking: Binding {
        speechChecking
      } set: { busy in
        speechChecking = busy
        if busy { checking() } else if grade == nil { failed() }
      },
      waitForRun: waitForAnswer,
      mistake: SpokenMistake(
        target: SpokenMistakeTarget(
          mistakeId: entry.mistakeId, attemptId: attemptId,
          run: run, onStale: onStale, questionStartedAt: shownAt)
      ) { show(MistakePracticeGrade($0)) },
      resolveSpoken: resolveSpoken, check: check, next: goOn
    )
    .onChange(of: work.fields) { state.editPractice(work: work.fields) }
    .onChange(of: state.drafts[replay.step.id]) { _, draft in
      if let draft, state.phase == .playing {
        practice.savePlace(draft, mistakeId: entry.mistakeId, run: run)
      }
    }
    .trackQuestionTime($shownAt)
  }

  private var lead: AnyView? {
    entry.drill.isIdeaFirst ? nil : AnyView(DrillNoteView(drill: entry.drill))
  }

  private var hints: AnyView? {
    guard grade == nil else { return nil }

    return AnyView(
      PracticeHints(state: state, next: { state.nextHint() }) {
        state.usedHint(on: replay.step.id)
        state.select(.activity(.solution), for: replay.step.id)
        check()
      })
  }

  private var ask: AnyView? {
    guard entry.tutorAvailable else { return nil }

    return AnyView(
      TutorAskButton(
        scope: .step(
          lessonId: replay.lessonId, stepId: replay.step.id,
          stepNumber: replay.step.position + 1,
          answer: tutorAnswer,
          suggestions: [], mistakeId: entry.mistakeId),
        quote: entry.missedQuestion
      )
      .tutorAskIcon())
  }

  private var secondAnswer: AnyView? {
    if grade?.answerId != nil, case .activity(let content) = replay.step.content,
      content.practice != nil
    {
      return AnyView(
        PracticeRetryButton {
          state.repeatPractice(round: (state.rounds[replay.step.id] ?? 0) + 1)
          work = ActivityWork(template: content.template, fields: [:])
          grade = nil
          attemptId = UUID().uuidString.lowercased()
          sentDuration = nil
          failures = 0
        })
    }

    guard grade == nil, replay.step.practice == nil else { return nil }

    return AnyView(
      PracticeNotSureButton(
        drill: entry.drill,
        freeResponse: [.typedAnswer, .spokenAnswer, .fillBlank].contains(replay.step.kind)
          || replay.step.checksEachPair,
        isBusy: state.phase == .checking && sentDontKnow,
        isDisabled: speechChecking || state.phase != .playing
      ) {
        Task { await send(dontKnow: true) }
      })
  }

  private var mode: SpokenAnswerMode? {
    let today = LessonTodayChoices.standard
    return replay.step.spokenAnswerMode(
      canSpeak: recording.input != nil, cantTalk: today.isChosenToday(.cantTalk),
      cantListen: today.isChosenToday(.cantListen), answer: state.currentAnswer,
      heard: state.currentResult?.heard)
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
  }

  private func send(retry: Bool = false, dontKnow: Bool = false) async {
    guard !speechChecking, state.phase == .playing else { return }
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
