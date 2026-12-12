import SwiftUI

/// Opened on its own, without `onFinished`, it shows a short result and closes.
struct QuestionBlockScreen: View {
  let sessionId: String
  let blockId: String
  var onFinished: ((Components.Schemas.StudyBlockCompletion) -> Void)?

  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @Environment(\.spokenAnswerRecording) private var recording
  @Environment(\.dismiss) private var dismiss
  @State private var load: PracticeLoad<QuestionBlockRun> = .loading

  init(
    sessionId: String, blockId: String,
    onFinished: ((Components.Schemas.StudyBlockCompletion) -> Void)? = nil
  ) {
    self.sessionId = sessionId
    self.blockId = blockId
    self.onFinished = onFinished
  }

  var body: some View {
    NavigationStack {
      Group {
        switch load {
        case .loading:
          ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        case .failed(let error):
          PracticeLoadFailureView(error: error) { Task { await read() } }
        case .loaded(let run):
          QuestionBlockView(
            run: run, sessionId: sessionId, onFinished: onFinished,
            onRefresh: { Task { await read() } }
          )
        }
      }
      .taskClose {
        PracticeCloseButton(
          label: LocalizedStringResource("Leave. Your answers are saved.", table: "Practice")
        ) { dismiss() }
      }
      .navigationTitle(title)
      .navigationBarTitleDisplayMode(.inline)
    }
    .task(id: session.authenticatedSession) { await read() }
  }

  private var title: String {
    guard case .loaded(let run) = load else {
      return ""
    }

    return run.detail.block.displayTitle
  }

  /// Reads the block already opened by the learner’s tap.
  private func read() async {
    guard let identity = session.authenticatedSession else { return }

    do {
      let detail = try await practice.api.studyBlock(
        token: identity.bearerToken, sessionId: sessionId, blockId: blockId)
      guard session.authenticatedSession == identity else { return }

      load = .loaded(
        QuestionBlockRun(
          detail: detail,
          client: LiveQuestionBlockClient(
            practice: practice, sessionId: sessionId, blockId: blockId),
          canSayIt: SayItStepView.canSayIt(canRecord: recording.input != nil))
      )
    } catch let error as APIError {
      if error == .unauthorized { await session.expire(identity) }
      load = .failed(error)
    } catch {
      load = .failed(.unavailable)
    }
  }
}

struct QuestionBlockView: View {
  @Environment(\.scenePhase) private var scenePhase
  @Bindable var run: QuestionBlockRun
  let sessionId: String
  var onFinished: ((Components.Schemas.StudyBlockCompletion) -> Void)?
  var onRefresh: () -> Void

  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @Environment(\.practiceHooks) private var hooks
  @Environment(\.dismiss) private var dismiss
  @State private var showsSaveReport = false
  @FocusState private var focus: PracticeFocus?
  @AccessibilityFocusState private var voiceOverFocus: PracticeFocus?
  @State private var pressedWithFocus: PracticeFocus?
  @State private var isExplaining = false

  private var focuses: PracticeFocusState {
    PracticeFocusState(keyboard: $focus, voiceOver: $voiceOverFocus)
  }

  var body: some View {
    let phase = run.state.phase

    Group {
      if case .finished(let completion) = phase {
        // In a session, the session's screen tells the block's story and ends on Up next.
        if onFinished == nil {
          BlockFinishedView(completion: completion) { dismiss() }
        }
      } else if run.state.isSayingIt, let sayIt = run.sayIt {
        SayItStepView(
          sayIt: sayIt, sessionId: sessionId, blockId: run.detail.block.id,
          segments: run.state.segments, index: run.state.index, onCantAnswer: onRefresh,
          onRefresh: onRefresh
        ) { isCorrect in
          Task { await run.saidIt(isCorrect: isCorrect) }
        }
      } else {
        PracticeTaskLayout(
          isSpread: run.drillStage != .idea || run.drill?.lesson == nil,
          segments: run.state.segments, index: run.state.index,
          band: band(phase)
        ) {
          stimulus(phase: phase)
        } response: {
          response(phase: phase)
        } actions: {
          actions(phase: phase)
        }
        .environment(\.practiceFocus, focuses)
        .environment(\.answerArrives, true)
        .answerSounds(
          answer: run.draft,
          verdict: checked(phase).flatMap(\.verdict.sound))
      }
    }
    .onChange(of: scenePhase, initial: true) { _, phase in
      run.setActive(phase == .active)
    }
    .onChange(of: phase) { _, phase in
      if case .finished(let completion) = phase {
        onFinished?(completion)
      }

      if graded(phase) == nil {
        isExplaining = false
      }

      followPress(to: phase)
    }
    .announcesStatus(announcement(phase))
    .questionOptions(reportTarget(phase), skip: skipSource(phase))
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: "question-block", reportType: .saveFailure), isReport: true
    )
    .onChange(of: run.needsRefresh) { _, needsRefresh in
      if needsRefresh { onRefresh() }
    }
    .sheet(isPresented: $isExplaining) {
      if let checked = checked(phase), case .feedback(let answer, let feedback) = phase {
        PracticeExplainSheet(close: { isExplaining = false }) {
          PracticeExplainView(checked: checked) {
            DrillAnswerNotes(drill: run.drill, notSure: answer.isDontKnow, trap: feedback.trap)
          }
        } bar: {
          feedbackActions
        }
      }
    }
  }

  private func skipSource(_ phase: QuestionBlockPhase) -> StudySkipSource? {
    if case .finished = phase { return nil }
    let blockID = run.detail.block.id
    return .task(blockID: blockID)
  }

  /// Main's `BlockMenu`: the question in view.
  private func reportTarget(_ phase: QuestionBlockPhase) -> FeedbackContext? {
    guard let question = run.question, run.drillStage != .idea else { return nil }

    switch phase {
    case .answering, .checking, .answerFailed, .alreadyAnswered, .feedback:
      break
    case .finishFailed, .finished, .finishReady, .finishing:
      return nil
    }

    return FeedbackContext(contentID: question.itemId, contentKind: .item, screen: "question-block")
  }

  @ViewBuilder
  private func stimulus(phase: QuestionBlockPhase) -> some View {
    if phase == .finishReady {
      VStack(alignment: .leading, spacing: 8) {
        Text(
          "Every question is answered", tableName: "Practice",
          comment: "Title of a block opened again with every answer in."
        )
        .typeStyle(.section)
        Text(
          "Finish to see how it went.", tableName: "Practice"
        )
        .foregroundStyle(.mutedForeground)
      }
    } else if phase == .finishing {
      ProgressView().frame(maxWidth: .infinity)
    } else if let question = run.question {
      if run.detail.isNetScored(question) {
        NetScoreLine(tally: run.state.netTally)
      }

      if let drill = run.drill, run.drillStage == .idea, let lesson = drill.lesson {
        DrillIdeaView(drill: drill, lesson: lesson)
      } else {
        if let drill = run.drill, !drill.isIdeaFirst, run.isFirstOfDrill {
          DrillNoteView(drill: drill)
        }

        asked(question, phase: phase).stimulus
      }
    }
  }

  @ViewBuilder
  private func response(phase: QuestionBlockPhase) -> some View {
    if phase != .finishReady, phase != .finishing, let question = run.question,
      run.drillStage != .idea || run.drill?.lesson == nil
    {
      asked(question, phase: phase).response
    }
  }

  private func checked(_ phase: QuestionBlockPhase) -> CheckedQuestion? {
    guard let graded = graded(phase), let question = run.question else { return nil }
    let feedback = graded.feedback

    return CheckedQuestion(
      answer: graded.answer, question: question, labels: run.detail.trueFalseLabels,
      isCorrect: feedback.isCorrect, blank: feedback.blank, correctAnswer: feedback.correctAnswer,
      explanation: feedback.explanation,
      workedSteps: feedback.isCorrect ? [] : feedback.workedSteps)
  }

  private func band(_ phase: QuestionBlockPhase) -> BarBand? {
    guard let checked = checked(phase), let feedback = graded(phase)?.feedback else { return nil }

    let notes = DrillAnswerNotes.has(
      drill: run.drill, notSure: checked.answer.isDontKnow, trap: feedback.trap)

    return BarBand(checked, explain: checked.explains(notes: notes) ? { isExplaining = true } : nil)
    {
      PracticeVerdictEnd(feedback: feedback, showsCount: checked.count != nil)
    }
  }

  private func graded(_ phase: QuestionBlockPhase) -> (
    answer: PracticeAnswer, feedback: PracticeFeedback
  )? {
    if case .feedback(let answer, let feedback) = phase { (answer, feedback) } else { nil }
  }

  private func asked(_ question: PracticeQuestion, phase: QuestionBlockPhase)
    -> PracticeQuestionView
  {
    let result = graded(phase).map {
      PracticeItemResult(
        answer: $0.answer, correctAnswer: $0.feedback.correctAnswer,
        isCorrect: $0.feedback.isCorrect)
    }

    return PracticeQuestionView(
      question: question,
      labels: run.detail.trueFalseLabels,
      allowsBlank: run.detail.isNetScored(question),
      result: result,
      isLocked: !phase.acceptsAnswer,
      continuesSet: run.detail.continuesSet(at: run.state.index),
      askedIn: run.detail.block.id,
      recordingQuestions: run.detail.recordingQuestions(for: question),
      transcript: graded(phase)?.feedback.transcript,
      draft: $run.draft,
      onSubmit: { answer in
        // The board's last pair sent it, so focus goes on to Continue as after Check.
        if question.checksEachPair {
          pressedWithFocus = .answer
        }
        Task { await run.submit(answer) }
      })
  }

  private func announcement(_ phase: QuestionBlockPhase) -> String? {
    switch phase {
    case .alreadyAnswered:
      return Self.alreadyAnswered
    case .feedback:
      guard let question = run.question, let checked = checked(phase) else {
        return nil
      }

      let tally: String? =
        run.detail.isNetScored(question)
        ? (run.state.netTally.line + [run.state.netTally.spokenScore]).joinedFacts() : nil

      return [checked.announcement, tally].compactMap(\.self).joined(separator: "\n")
    default:
      return nil
    }
  }

  @ViewBuilder
  private func actions(phase: QuestionBlockPhase) -> some View {
    switch phase {
    case .alreadyAnswered:
      Text(Self.alreadyAnswered)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      PracticeMainButton(title: continueTitle) { onRefresh() }
        .practiceFocus(.next)
    case .finishReady:
      PracticeMainButton(title: finishTitle) { Task { await run.finish() } }
    case .finishFailed:
      PracticeSaveError(
        failures: run.state.saveFailures, onReport: { showsSaveReport = true },
        retry: { Task { await run.finish() } })
    case .finishing, .finished:
      EmptyView()
    case .feedback:
      feedbackActions
    case .answering, .checking, .answerFailed:
      if case .answerFailed = phase {
        PracticeSaveError(
          failures: run.state.saveFailures, onReport: { showsSaveReport = true },
          retry: { Task { await run.retryAnswer() } })
      }

      if run.drillStage == .idea, let lesson = run.drill?.lesson {
        DrillIdeaActions(lesson: lesson) { run.startDrill() }
      } else {
        answerButtons(phase: phase)
      }
    }
  }

  @ViewBuilder
  private func answerButtons(phase: QuestionBlockPhase) -> some View {
    let question = run.question
    let accepts = phase.acceptsAnswer
    let answer = question?.answerToSubmit(run.draft)

    PracticeActionRow {
      if run.drill?.kind == .noGuessing {
        QuestionDontKnowButton(
          title: LocalizedStringResource(
            "I'm not sure", table: "Practice"),
          isBusy: phase.checking == .notSure,
          isDisabled: !accepts, action: notSure
        )
        .practiceFocus(.notSure)
      } else if let question,
        question.format == .typed || question.checksEachPair
          || (run.detail.isNetScored(question) && question.format != .trueFalse)
      {
        QuestionDontKnowButton(
          title: LocalizedStringResource(
            "I don't know yet", table: "Practice"),
          isBusy: phase.checking == .notSure,
          isDisabled: !accepts, action: notSure
        )
        .practiceFocus(.notSure)
      }

      // A learning match sends itself with its last pair, so its main action waits as Continue.
      if question?.checksEachPair == true {
        PracticeMainButton(
          title: continueTitle, isBusy: phase.checking != nil, isDisabled: true, action: {})
      } else {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Check", table: "Practice"),
          isBusy: phase.checking == .check,
          isDisabled: !accepts || answer == nil
        ) {
          if let answer {
            press(.check)
            Task { await run.submit(answer) }
          }
        }
        .practiceFocus(.check)
      }

      ask
    }
  }

  private var feedbackActions: some View {
    PracticeActionRow {
      PracticeMainButton(title: continueTitle) {
        isExplaining = false
        Task { await run.next() }
      }
      .practiceFocus(.next)
      ask
    }
  }

  @ViewBuilder
  private var ask: some View {
    if let target = run.askTarget, let askButton = hooks.askButton {
      askButton(target)
    }
  }

  private func notSure() {
    press(.notSure)
    Task { await run.submit(.dontKnow, by: .notSure) }
  }

  private func press(_ control: PracticeFocus) {
    pressedWithFocus = focuses.has(control) ? control : nil
  }

  private func followPress(to phase: QuestionBlockPhase) {
    guard let pressed = pressedWithFocus else { return }

    switch phase {
    case .checking:
      break
    case .answerFailed:
      focuses.move(to: pressed)
    case .feedback, .alreadyAnswered:
      focuses.move(to: .next)
      pressedWithFocus = nil
    default:
      pressedWithFocus = nil
    }
  }

  private static var alreadyAnswered: String {
    String(
      localized: "You already answered this question.", table: "Practice")
  }

  private var continueTitle: LocalizedStringResource {
    LocalizedStringResource("Continue", table: "Practice")
  }

  private var finishTitle: LocalizedStringResource {
    LocalizedStringResource(
      "Finish", table: "Practice",
      comment: "[finish-button] Finishes a block opened with every answer in.")
  }
}

extension NetTally {
  fileprivate var spokenScore: String {
    let label = String(localized: "Score after wrong answers cancel right ones", table: "Practice")
    return "\(label): \(net.formatted(.number.locale(.appLanguage)))"
  }

  fileprivate var line: [String] {
    [
      right == 0
        ? String(
          localized: "0 right", table: "Practice",
          comment: "A net-scored block with no right answers yet.")
        : String(
          localized: "\(right) right", table: "Practice",
          locale: .appLanguage, comment: "A net-scored block's right answers so far."),
      wrong == 0
        ? String(
          localized: "0 wrong", table: "Practice",
          comment: "A net-scored block with no wrong answers yet.")
        : String(
          localized: "\(wrong) wrong", table: "Practice",
          locale: .appLanguage, comment: "A net-scored block's wrong answers so far."),

    ]
  }
}

private struct NetScoreLine: View {
  let tally: NetTally

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      LabeledContent {
        Text(tally.net, format: .number)
          .typeStyle(.data)
      } label: {
        Text("Score after wrong answers cancel right ones", tableName: "Practice")
      }

      FactSegments(tally.line)
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)

      Text(
        "A wrong answer cancels a right one. Not sure? Leave it blank.", tableName: "Practice"
      )
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
    }
    .accessibilityElement(children: .combine)
  }
}

private struct PracticeVerdictEnd: View {
  let feedback: PracticeFeedback
  let showsCount: Bool

  private static let shownStreak = 3

  var body: some View {
    if feedback.mistakeFixed {
      VerdictBarSave(save: .fixed)
    } else if feedback.savedToNotebook {
      VerdictBarSave(save: .saved)
    } else if !showsCount, feedback.isCorrect, feedback.hyperdrive.streak >= Self.shownStreak {
      VerdictBarStreak(count: feedback.hyperdrive.streak)
    }
  }
}

/// A block played outside its session: its story, then back to where it opened.
private struct BlockFinishedView: View {
  let completion: Components.Schemas.StudyBlockCompletion
  let close: () -> Void

  var body: some View {
    let moment = try? StudyJSON.recode(completion, as: BlockMoment.self)

    Story(
      beats: moment?.storyBeats() ?? [], goalID: moment?.goalId, live: true, onDone: close)
  }
}

struct QuestionPause<Instant> {
  private var pausedAt: Instant?

  mutating func setActive(_ active: Bool, now: Instant) -> Instant? {
    guard active else {
      pausedAt = pausedAt ?? now
      return nil
    }
    defer { pausedAt = nil }
    return pausedAt
  }
}

private struct TrackQuestionTime<Instant>: ViewModifier {
  @Environment(\.scenePhase) private var scenePhase
  @State private var pause = QuestionPause<Instant>()
  let now: () -> Instant
  let resume: (Instant, Instant) -> Void

  func body(content: Content) -> some View {
    content.onChange(of: scenePhase, initial: true) { _, phase in
      let instant = now()
      if let paused = pause.setActive(phase == .active, now: instant) {
        resume(paused, instant)
      }
    }
  }
}

extension Date {
  mutating func excludeQuestionPause(from paused: Date, to now: Date) {
    addTimeInterval(max(0, now.timeIntervalSince(max(self, paused))))
  }
}

extension View {
  func trackQuestionTime(_ start: Binding<Date>) -> some View {
    modifier(
      TrackQuestionTime(now: { Date.now }) { paused, now in
        start.wrappedValue.excludeQuestionPause(from: paused, to: now)
      })
  }

  func trackQuestionTime(_ start: Binding<ContinuousClock.Instant>) -> some View {
    modifier(
      TrackQuestionTime(now: { ContinuousClock.now }) { paused, now in
        start.wrappedValue += max(start.wrappedValue, paused).duration(to: now)
      })
  }
}
