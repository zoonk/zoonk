import SwiftUI

struct CheckpointScreen: View {
  let blockId: String
  var sessionId: String?

  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @Environment(\.practiceHooks) private var hooks
  @Environment(\.dismiss) private var dismiss
  @Environment(\.horizontalSizeClass) private var sizeClass
  @State private var load: PracticeLoad<CheckpointLoad> = .loading
  @State private var call = CallRead.none
  @State private var state: CheckpointDuelState?
  @State private var draft: PracticeAnswer?
  @State private var shownAt = Date.now
  @State private var showsReview = false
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
                CheckpointResultView(load: loaded, state: state, showsReview: $showsReview) {
                  dismiss()
                }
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

  private func duel(_ loaded: CheckpointLoad, state: CheckpointDuelState) -> some View {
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

    return PracticeTaskLayout(segments: state.segments, index: state.verdicts.count) {
      if state.kind != .weekly {
        HStack(spacing: 16) {
          if sizeClass == .regular {
            // He reacts to each answer; the one that decides the duel plays its ending.
            TricksterCharacter(
              cracks: TricksterCharacter.cracks(right: state.correct, passMark: state.passMark),
              cue: feedback.map {
                ActCue(
                  id: state.verdicts.count,
                  act: state.decision.map { $0 == .won ? .defeat : .triumph }
                    ?? ($0.isCorrect ? .sly : .smug))
              }
            )
            .frame(width: 104, height: 104)
            .overlay(alignment: .topLeading) {
              if state.decision == .won {
                ShieldSparks(size: 104, delay: 0.1)
              }
            }
          }

          ShieldGauge(correct: state.correct, passMark: state.passMark, decision: state.decision)
        }
      }

      if let asked {
        asked.stimulus
      } else {
        Text(
          "Every question is answered.", tableName: "Practice",
          comment: "A checkpoint with every answer in."
        )
        .typeStyle(.section)
      }
    } response: {
      if let asked {
        asked.response

        if let feedback {
          PracticeFeedbackPanel(verdict: PracticeVerdict(isCorrect: feedback.isCorrect)) {
            Group {
              if let decision = state.decision {
                Text(
                  CheckpointCopy.decisionLine(decision))
              } else if !feedback.isCorrect {
                Text(seeWhyAtEnd)
              }
            }
            .foregroundStyle(.mutedForeground)

            // On a phone the ending plays here, a beat after the verdict, on the card's text edge.
            if let decision = state.decision, sizeClass != .regular {
              TricksterCharacter(
                beaten: decision == .won, won: decision == .lost, reacts: true,
                cracks: TricksterCharacter.cracks(right: state.correct, passMark: state.passMark),
                delay: 0.25
              )
              .frame(width: 144, height: 144)
              .overlay(alignment: .topLeading) {
                if decision == .won {
                  ShieldSparks(size: 144, delay: 0.35)
                }
              }
              .accessibilityHidden(true)
            }
          }
        }
      }
    } actions: {
      if state.failure != nil {
        PracticeSaveError(
          failures: state.saveFailures, onReport: { showsSaveReport = true },
          retry: { Task { await retry() } })
      }

      if feedback != nil {
        PracticeMainButton(
          title: state.isDone
            ? LocalizedStringResource(
              "See result", table: "Practice",
              comment: "Finishes a checkpoint to see its result.")
            : LocalizedStringResource(
              "Next", table: "Practice", comment: "Moves to a checkpoint's next question."),
          isBusy: state.isPending
        ) { Task { await next() } }
      } else if question == nil {
        PracticeMainButton(
          title: LocalizedStringResource(
            "See result", table: "Practice",
            comment: "Finishes a checkpoint to see its result."),
          isBusy: state.isPending
        ) { Task { await finish() } }
      } else {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Confirm", table: "Practice", comment: "Sends a checkpoint answer."),
          isBusy: state.isPending, isDisabled: question?.answerToSubmit(draft) == nil
        ) { Task { await confirm() } }
      }
    }
    .announcesStatus(verdict(state))
  }

  private var seeWhyAtEnd: String {
    String(
      localized: "You'll see why at the end.", table: "Practice",
      comment: "A checkpoint keeps its answers until it ends.")
  }

  private func verdict(_ state: CheckpointDuelState) -> String? {
    guard let feedback = state.feedback else {
      return nil
    }

    let detail =
      state.decision.map {
        CheckpointCopy.decisionLine($0)
      } ?? (feedback.isCorrect ? nil : seeWhyAtEnd)

    return [String(localized: PracticeVerdict(isCorrect: feedback.isCorrect).label), detail]
      .compactMap(\.self).joinedSentences()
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

private struct ShieldGauge: View {
  let correct: Int
  let passMark: Int
  let decision: DuelDecision?

  var body: some View {
    Gauge(value: Double(min(correct, passMark)), in: 0...Double(max(passMark, 1))) {
      Label {
        Text(
          "The Trickster's shield", tableName: "Practice",
          comment: "Label of the phase challenge's shield gauge.")
      } icon: {
        Image(systemName: "shield.lefthalf.filled")
      }
    } currentValueLabel: {
      // The three share one cell, so the track never changes width.
      ZStack(alignment: .trailing) {
        ForEach(ShieldLabel.allCases, id: \.self) { label in
          text(label)
            .opacity(label == shown ? 1 : 0)
            .accessibilityHidden(label != shown)
        }
      }
      .monospacedDigit()
    }
    .tint(.success)
    .typeStyle(.body)
  }

  private enum ShieldLabel: CaseIterable {
    case toGo, heWon, youWon
  }

  private var shown: ShieldLabel {
    switch decision {
    case .won: .youWon
    case .lost: .heWon
    case nil: .toGo
    }
  }

  private func text(_ label: ShieldLabel) -> Text {
    switch label {
    case .toGo:
      Text(
        "\(max(passMark - correct, 0)) more to win", tableName: "Practice",
        comment: "Right answers still needed to break the Trickster's shield")
    case .heWon:
      Text("He won", tableName: "Practice", comment: "The Trickster won the duel")
    case .youWon:
      Text("You won", tableName: "Practice", comment: "The learner won the duel")
    }
  }
}

private struct CheckpointResultView: View {
  let load: CheckpointLoad
  let state: CheckpointDuelState
  @Binding var showsReview: Bool
  let close: () -> Void
  var body: some View {
    let checkpoint = load.checkpoint
    let result = state.completion?.checkpoint
    let passed = result?.passed ?? checkpoint.result?.passed ?? false
    // A weekly challenge has no pass mark: finishing it wins its rewards, as on main.
    let won = checkpoint.kind == .weekly || passed
    let correct = result?.correct ?? checkpoint.result?.correct ?? state.correct
    let total = result?.total ?? checkpoint.result?.total ?? state.questionCount

    PracticeTaskLayout(isResult: true) {
      if checkpoint.endedWithoutQuestions == true {
        PracticeResultTitle(
          title: LocalizedStringResource(
            "The questions were removed", table: "Practice",
            comment: "A checkpoint ended without questions."),
          detail: LocalizedStringResource(
            "You hadn't answered any yet, so this challenge isn't scored. Nothing is lost.",
            table: "Practice",
            comment: "Why a checkpoint without questions isn't scored."))
      } else {
        // A result opened again draws him still.
        if checkpoint.kind != .weekly {
          // Still: the ending already played on the answer that decided it.
          TricksterCharacter(
            beaten: passed, won: !passed,
            cracks: TricksterCharacter.cracks(
              right: correct, passMark: result?.passMark ?? state.passMark)
          )
          .frame(width: 112, height: 112)
        }

        PracticeResultTitle(
          title: CheckpointCopy.resultTitle(kind: checkpoint.kind, passed: passed))

        // A duel stops once it's decided, so the Trickster's score is a count with no total.
        PracticeResultNumbers(
          correct: correct, total: checkpoint.kind == .weekly ? total : nil,
          brainPower: state.completion?.ownBrainPower ?? (won ? checkpoint.reward.brainPower : 0),
          facts: [],
          // A lost duel shows no extra moment.
          day: won
            ? state.completion.flatMap { try? StudyJSON.recode($0, as: BlockMoment.self) }?.day
            : nil)

        // A sentence, not a readout: beside the score a number read as "3 more to win".
        if !won, let passMark = result?.passMark {
          Text(
            "You needed \(passMark) right to win.", tableName: "Practice",
            comment: "Under a lost Trickster duel's score: the right answers it needed"
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
      }
    } response: {
      if checkpoint.endedWithoutQuestions != true {
        if won, checkpoint.reward.badge {
          CheckpointRewards()
        }

        if !won, let retry = CheckpointRetry(checkpoint: checkpoint, state: state) {
          CheckpointRetryView(retry: retry)
        }

        if let answers = result?.answers, !answers.isEmpty {
          DisclosureGroup(isExpanded: $showsReview) {
            CheckpointReview(load: load, answers: answers, given: state.given)
          } label: {
            Text(
              "Review the answers", tableName: "Practice",
              comment: "Opens a finished checkpoint's answers with why."
            )
            .typeStyle(.body.weight(.semibold))
          }
        }
      }
    } actions: {
      PracticeMainButton(
        title: LocalizedStringResource(
          "Continue", table: "Practice", comment: "Moves on after a grade."), action: close)
    }
  }
}

private struct CheckpointResultSection<Content: View>: View {
  let title: Text
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      title.typeStyle(.body.weight(.semibold))
      content
    }
  }
}

/// A won duel's rewards beyond its Brain Power: the badge, when it brings one.
private struct CheckpointRewards: View {
  var body: some View {
    CheckpointResultSection(
      title: Text(
        "Rewards", tableName: "Practice", comment: "Heading over what a won challenge earned.")
    ) {
      Label {
        Text(
          "Trap hunter badge", tableName: "Practice", comment: "Reward of a won Trickster duel.")
      } icon: {
        Image(systemName: "rosette")
      }
    }
  }
}

/// When a lost duel comes back, as things stand now; a duel just lost comes back tomorrow.
private enum CheckpointRetry {
  case tomorrow(lessons: Int)
  case nextSession(lessons: Int)
  case won

  init?(checkpoint: Components.Schemas.Checkpoint, state: CheckpointDuelState) {
    let lessons = state.reinforcementLessons

    switch state.completion == nil ? checkpoint.retry : .tomorrow {
    case .unrecognized: return nil
    case .tomorrow: self = .tomorrow(lessons: lessons)
    case .open: self = .nextSession(lessons: lessons)
    case .passed: self = .won
    case nil: return nil
    }
  }
}

private struct CheckpointRetryView: View {
  let retry: CheckpointRetry

  var body: some View {
    CheckpointResultSection(
      title: Text(
        "What's next", tableName: "Practice",
        comment: "Heading over when a lost Trickster duel comes back.")
    ) {
      Label {
        VStack(alignment: .leading, spacing: 2) {
          Text(title).typeStyle(.rowTitle)

          if let detail {
            Text(detail)
              .typeStyle(.meta)
              .foregroundStyle(.secondary)
          }
        }
      } icon: {
        Image(systemName: retry.isWon ? "checkmark" : "arrow.counterclockwise")
      }
    }
  }

  private var title: LocalizedStringResource {
    switch retry {
    case .tomorrow:
      LocalizedStringResource(
        "Rematch tomorrow", table: "Practice", comment: "When a lost Trickster duel comes back.")
    case .nextSession:
      LocalizedStringResource(
        "Rematch next time you study", table: "Practice",
        comment: "A lost Trickster duel is back in the plan for the next session.")
    case .won:
      LocalizedStringResource(
        "You won the rematch", table: "Practice",
        comment: "A lost Trickster duel was won on a later try.")
    }
  }

  private var detail: LocalizedStringResource? {
    switch retry {
    case .tomorrow(let lessons), .nextSession(let lessons):
      lessons == 0
        ? nil
        : LocalizedStringResource(
          "After \(lessons) short lessons on what tripped you up.", table: "Practice",
          locale: .appLanguage, comment: "Short lessons a learner takes before a Trickster rematch."
        )
    case .won: nil
    }
  }
}

extension CheckpointRetry {
  fileprivate var isWon: Bool {
    if case .won = self { return true }
    return false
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
    switch checkpoint.kind {
    case .unrecognized: LocalizedStringResource("Challenge", table: "Practice")
    case .weekly:
      checkpoint.mock
        ? LocalizedStringResource(
          "Mock exam", table: "Practice", comment: "Title of a weekly mock exam block.")
        : LocalizedStringResource(
          "Weekly challenge", table: "Practice", comment: "Title of the weekly challenge block.")
    case .finalBoss, .boss:
      LocalizedStringResource(
        "The Trickster", table: "Practice", comment: "Title of a Trickster duel.")
    }
  }

  static func resultTitle(kind: Components.Schemas.Checkpoint.KindPayload, passed: Bool)
    -> LocalizedStringResource
  {
    if kind == .weekly {
      return LocalizedStringResource(
        "Weekly challenge done", table: "Practice", comment: "End of the weekly challenge.")
    }

    return passed
      ? LocalizedStringResource(
        "You beat the Trickster!", table: "Practice", comment: "A won phase challenge.")
      : LocalizedStringResource(
        "Not this time", table: "Practice", comment: "A lost phase challenge.")
  }

  /// Under the verdict that decides a duel.
  static func decisionLine(_ decision: DuelDecision) -> String {
    switch decision {
    case .won:
      String(
        localized: "His shield is broken. You won!", table: "Practice",
        comment: "Under the verdict that wins a Trickster duel.")
    case .lost:
      String(
        localized: "The Trickster won this time.", table: "Practice",
        comment: "Under the verdict that loses a Trickster duel.")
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

/// A win's gold sparks from the shield's center (73% down, 18% in from the art's leading edge).
private struct ShieldSparks: View {
  let size: CGFloat
  let delay: TimeInterval

  var body: some View {
    Burst(color: .warning, delay: delay)
      .position(x: size * 0.18, y: size * 0.73)
      .frame(width: size, height: size)
  }
}
