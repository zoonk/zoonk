import SwiftUI

struct PronunciationScreen: View {
  @Environment(SessionStore.self) private var session
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.dismiss) private var dismiss

  /// Nil for the active goal.
  var goalId: String? = nil
  /// A round already under way on these sentences, as a test shows one.
  var round: PronunciationRound? = nil

  var body: some View {
    NavigationStack {
      content
        .loads(goalId == nil ? [learner.summary] : [], refreshable: false)
        .navigationTitle(Text("Say it again", tableName: "Voice"))
        .navigationBarTitleDisplayMode(.inline)
        .taskClose {
          Button(role: .close) { dismiss() }
            .leavesOnEscape()
        }
    }
  }

  @ViewBuilder private var content: some View {
    if let resolved = goalId ?? learner.summary.value?.activeGoalID {
      PronunciationReviewsView(goalId: resolved, round: round)
        .id(resolved)
        .id(session.authenticatedSession)
    } else {
      switch learner.summary.state {
      case .idle, .loading:
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      case .empty, .loaded:
        PronunciationResultView(isEmpty: true, nextDay: nil, result: nil) { dismiss() }
      case .failed:
        PronunciationLoadFailure { await learner.summary.refresh() }
      }
    }
  }
}

private struct PronunciationReviewsView: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(\.dismiss) private var dismiss
  @State private var reviews: Resource<Components.Schemas.PronunciationReviews>?

  let goalId: String
  let round: PronunciationRound?

  var body: some View {
    if let reviews {
      content(reviews)
        .loads(reviews, refreshable: false)
    } else {
      ProgressView()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onAppear {
          reviews = voice.cache.resource(audience: .signedIn) { [api = voice.api] session in
            guard let session else { return nil }
            return try await api.pronunciationReviews(goalId: goalId, token: session.bearerToken)
          }
        }
    }
  }

  @ViewBuilder
  private func content(_ reviews: Resource<Components.Schemas.PronunciationReviews>) -> some View {
    switch reviews.state {
    case .idle, .loading:
      ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
    case .empty, .failed(.notFound):
      PronunciationResultView(isEmpty: true, nextDay: nil, result: nil) { dismiss() }
    case .failed:
      PronunciationLoadFailure { await reviews.refresh() }
    case .loaded(let value):
      PronunciationRoundView(reviews: value, round: round)
    }
  }
}

private struct PronunciationLoadFailure: View {
  let retry: () async -> Void

  var body: some View {
    PageLoadFailure {
      Label {
        Text(
          "The sentences didn't load", tableName: "Voice",
          comment: "Loading the pronunciation round failed")
      } icon: {
        Image(systemName: "wifi.exclamationmark")
      }
    } retry: {
      await retry()
    }
  }
}

private struct PronunciationRoundView: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(\.dismiss) private var dismiss
  @State private var round: PronunciationRound?
  @State private var recorder = VoiceRecorder()
  @State private var isSlow = false
  @State private var showsSaveReport = false
  @State private var listenPace = ListenPace.normal

  let reviews: Components.Schemas.PronunciationReviews

  init(reviews: Components.Schemas.PronunciationReviews, round: PronunciationRound?) {
    self.reviews = reviews
    _round = State(initialValue: round)
  }

  var body: some View {
    Group {
      if let round {
        roundView(round)
      } else {
        // Something to appear, so the round is made.
        Color.clear
      }
    }
    .onAppear {
      round =
        round
        ?? PronunciationRound(
          sentences: reviews.sentences, actions: .live(voice: voice, goalId: reviews.goalId))
    }
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: "pronunciation", reportType: .saveFailure), isReport: true
    )
    .onDisappear {
      recorder.cancel()
      voice.player.stop(owner: reviews.goalId)
    }
  }

  @ViewBuilder
  private func roundView(_ round: PronunciationRound) -> some View {
    switch round.step {
    case .result(let result):
      PronunciationResultView(
        isEmpty: round.sentences.isEmpty, nextDay: reviews.nextDay, result: result
      ) {
        dismiss()
      }
    case .sentence(_, let state):
      if let sentence = round.current {
        let canRecord = canRecord(state)
        let listen = self.listen(sentence)

        QuestionSpread(
          readableWidth: PracticeLayout.readableWidth, spacing: 24,
          note: note(state)?.note ?? round.dispute?.barNote,
          band: band(state, word: sentence.word, dispute: round.dispute), usesPracticeBar: true
        ) {
          EmptyView()
        } stimulus: {
          RoundMeter(round: round)

          PronunciationSentenceView(
            listen: listen, grade: marked(state.grade, dispute: round.dispute),
            canListen: !isTakeOn,
            cue: canRecord && !needsAccount(state)
              ? RecordCue(recorder: recorder, isChecking: round.isPending, prompt: prompt(state))
              : nil
          )
          .id(sentence.id)
        } response: {
          sentenceStatus(state)
        } actions: {
          VStack(spacing: 12) {
            if round.finishFailures > 0, !round.isPending {
              finishError(round)
            }

            sentenceActions(round, state: state)
          }
        }
        .taskOptions(
          isShown: canRecord,
          label: Text("Screen options", tableName: "Voice")
        ) {
          skipButton(round)
        }
        .answerSounds(verdict: state.grade.map { .verdict(isCorrect: $0.isCorrect) })
        .announcesStatus(announcement(state, word: sentence.word))
        .slowCheck(round.isPending, isSlow: $isSlow)
        .onChange(of: round.index) { recorder.clearStartFailure() }
        .onChange(of: round.isClosed) { _, isClosed in
          if isClosed { dismiss() }
        }
      }
    }
  }

  private func prompt(_ state: PronunciationRound.SentenceState) -> Text? {
    guard case .ready(nil) = state else {
      return nil
    }

    return Text(
      "Say the sentence after “Speak now”", tableName: "Voice",
      comment:
        "Before recording a sentence. “Speak now” must match the cue shown when the microphone is on."
    )
  }

  /// A take "I said it right" took back marks nothing on its sentence, as before it was said.
  private func marked(
    _ grade: PronunciationRound.Grade?, dispute: SpokenTakeDispute?
  ) -> PronunciationRound.Grade? {
    guard let grade, !grade.isCorrect, dispute?.isDisputed == true else { return grade }
    return nil
  }

  private func needsAccount(_ state: PronunciationRound.SentenceState) -> Bool {
    if case .ready(.limit(let limit)) = state { return limit.needsAccount }
    return false
  }

  private func canRecord(_ state: PronunciationRound.SentenceState) -> Bool {
    if case .ready = state { return recorder.microphoneProblem == nil }
    return false
  }

  private func skipButton(_ round: PronunciationRound) -> some View {
    Button {
      Task { await round.next() }
    } label: {
      Label {
        Text("Skip", tableName: "Voice")
      } icon: {
        Image(systemName: "forward.end")
      }
    }
    .disabled(round.isPending || isTakeOn)
  }

  private var isTakeOn: Bool {
    recorder.isRecording || recorder.status == .acquiring
  }

  @ViewBuilder
  private func sentenceStatus(_ state: PronunciationRound.SentenceState) -> some View {
    if case .ready(let notice) = state, case .limit(let limit) = notice, !recorder.isRecording {
      LimitNotice(limit: limit)
    }
  }

  private func band(
    _ state: PronunciationRound.SentenceState, word: String, dispute: SpokenTakeDispute?
  ) -> BarBand? {
    guard case .graded(let grade) = state else { return nil }
    let verdict = PracticeVerdict(isCorrect: grade.isCorrect)
    let take = grade.isCorrect ? nil : dispute

    return BarBand(
      tone: take?.tone(otherwise: verdict.tone) ?? verdict.tone, arrives: true, dispute: take
    ) {
      if let take, take.isDisputed {
        SpokenDisputedVerdict(dispute: take)
      } else {
        PronunciationGradeVerdict(grade: grade, word: word, dispute: take)
      }
    }
  }

  /// The bar's line over Record, in the words every screen that records uses.
  private func note(_ state: PronunciationRound.SentenceState) -> RecordNote? {
    guard case .ready(let notice) = state else {
      return nil
    }

    switch recorder.microphoneProblem {
    case .unavailable:
      return .microphoneUnavailableSkip
    case .denied:
      return .microphoneOff(
        String(
          localized:
            "Allow the microphone in Settings.",
          table: "Voice", comment: "How to say a sentence when the microphone is off"))
    case nil:
      break
    }

    if isTakeOn {
      return nil
    }

    if round?.isPending == true {
      return isSlow ? .slow : nil
    }

    switch notice {
    case .noSpeech: return .noWholeSentence
    case .missedStart: return .missedStart
    case .failed: return .failed
    case .limit, nil: return nil
    }
  }

  /// The verdict and a limit; the bar reads its own line.
  private func announcement(_ state: PronunciationRound.SentenceState, word: String) -> String? {
    switch state {
    case .graded(let grade):
      return grade.announcement(word: word)
    case .ready(let notice):
      guard !recorder.isRecording, case .limit(let limit) = notice else {
        return nil
      }

      return limit.words().said
    }
  }

  private func listen(_ sentence: PronunciationRound.Sentence) -> SentenceListen {
    SentenceListen(
      sentence: sentence, language: reviews.language, owner: reviews.goalId, pace: $listenPace)
  }

  @ViewBuilder
  private func sentenceActions(
    _ round: PronunciationRound, state: PronunciationRound.SentenceState
  ) -> some View {
    switch state {
    case .graded(let grade):
      PracticeActionRow {
        if !grade.isCorrect {
          Button {
            round.tryAgain()
          } label: {
            Label {
              Text("Try again", tableName: "Voice", comment: "Says the same word again")
            } icon: {
              Image(systemName: "arrow.counterclockwise")
            }
          }
          .buttonStyle(.outline)
          .controlSize(.large)
          .buttonSizing(.flexible)
          .disabled(round.isPending)
        }

        BusyButton(isBusy: round.isPending) {
          Task { await round.next() }
        } label: {
          if !round.isLast {
            Text("Continue", tableName: "Voice", comment: "Goes on to the next word")
          } else if round.countsNothing {
            Text("Done", tableName: "Voice", comment: "[button] Closes the finished round")
          } else {
            Text("See result", tableName: "Voice")
          }
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .practiceMainAction()
      }
    case .ready where needsAccount(state):
      EmptyView()
    case .ready:
      PracticeActionRow {
        if recorder.microphoneProblem != nil {
          Button {
            Task { await round.next() }
          } label: {
            if round.isLast && round.countsNothing {
              Text("Done", tableName: "Voice", comment: "[button] Closes the finished round")
            } else {
              Text("Skip", tableName: "Voice")
            }
          }
          .buttonStyle(.mainAction)
          .practiceMainAction()
          .disabled(round.isPending)
        } else {
          RecordButton(recorder: recorder, isChecking: round.isPending) {
            Task {
              guard !round.isPending else { return }
              voice.player.stopAny()
              await recorder.start { recording in
                Task { await round.record(recording) }
              }
            }
          }
          .practiceMainAction()
        }
      }
    }
  }

  private func finishError(_ round: PronunciationRound) -> some View {
    HStack {
      SaveFailureNotice(
        failures: round.finishFailures,
        firstMessage: LocalizedStringResource(
          "We couldn't save your answers.", table: "Voice",
          comment: "Finishing the round failed"),
        onReport: { showsSaveReport = true }
      )
      .typeStyle(.body)

      Spacer()

      Button {
        Task { await round.finish() }
      } label: {
        Text("Try again", tableName: "Voice", comment: "Retries saving the round")
      }
      .buttonStyle(.outline)
    }
  }
}

extension PronunciationRound.Actions {
  @MainActor
  static func live(voice: VoiceServices, goalId: String) -> Self {
    Self(
      answer: { reviewId, roundId, recording in
        await voice.grade(invalidating: [.learnerModel]) { [api = voice.api] token in
          try await api.answerPronunciation(
            reviewId: reviewId, goalId: goalId, roundId: roundId, recording: recording,
            token: token)
        }
      },
      finish: { roundId in
        await voice.cache.mutate(invalidating: [.userProgress]) { [api = voice.api] identity in
          try await api.completePronunciationRound(
            roundId: roundId, goalId: goalId, token: identity.bearerToken)
        }
      },
      disputes: voice.spokenTakeRequests)
  }
}

private struct RoundMeter: View {
  let round: PronunciationRound

  var body: some View {
    TaskSegments(
      segments: round.sentences.indices.map { position in
        switch round.outcomes[position] {
        case .right: .right
        case .wrong: .wrong
        case .skipped, .notCounted: .read
        case nil: position == round.index ? .current : .ahead
        }
      },
      label: Text("Sentence \(round.index + 1) of \(round.sentences.count)", tableName: "Voice"))
  }
}

/// A take's verdict, placed in the bar as a lesson's is. On a miss its one line is what we heard,
/// struck, beside the word, or the word alone when we didn't hear it.
struct PronunciationGradeVerdict: View {
  let grade: PronunciationRound.Grade
  let word: String
  var dispute: SpokenTakeDispute?

  var body: some View {
    let verdict = PracticeVerdict(isCorrect: grade.isCorrect)

    VerdictBar(tone: verdict.tone) {
      VerdictBarHeader(
        Text(verdict.label),
        action: {
          if let dispute {
            SpokenDisputeAction(dispute: dispute)
          }
        })

      switch grade.verdict {
      case .right:
        EmptyView()
      case .heard(let heard):
        VerdictBarAnswer(
          text: VerdictDiff.text([
            VerdictDiff.Part(kind: .wrong, text: heard),
            VerdictDiff.Part(kind: .right, text: word),
          ]),
          spoken: word
        )
        .accessibilityLabel(Text(verbatim: PronunciationRound.Grade.heardLine(heard, word: word)))
      case .notHeard:
        VerdictBarAnswer(text: AttributedString(word), spoken: word, missing: true)
      }
    }
  }
}

extension PronunciationRound.Grade {
  /// The bar's answer line read aloud: what we heard and the word, or the word we didn't hear.
  fileprivate func answerLine(word: String) -> String? {
    switch verdict {
    case .right: nil
    case .heard(let heard): Self.heardLine(heard, word: word)
    case .notHeard: VerdictBarAnswer.spoken(word, missing: true)
    }
  }

  fileprivate static func heardLine(_ heard: String, word: String) -> String {
    let line = String(
      localized: "We heard “\(heard)”", table: "Voice")
    return [line, VerdictBarAnswer.spoken(word)]
      .joinedSentences()
  }

  /// The bar's verdict as one line.
  fileprivate func announcement(word: String) -> String {
    let label = String(localized: PracticeVerdict(isCorrect: isCorrect).label)
    return [label, answerLine(word: word)].compactMap { $0 }.joinedSentences()
  }
}

extension PronunciationRound.SentenceState {
  fileprivate var grade: PronunciationRound.Grade? {
    if case .graded(let grade) = self {
      return grade
    }

    return nil
  }
}

private struct PronunciationResultView: View {
  let isEmpty: Bool
  let nextDay: Components.Schemas.PronunciationReviews.NextDayPayload?
  let result: PronunciationRound.Result?
  let done: () -> Void

  private var day: DayResult? {
    result.flatMap { DayResult($0) }
  }

  var body: some View {
    if isEmpty {
      PronunciationEmpty(nextDay: nextDay)
        .bottomBar { continueButton }
        .lonePage()
    } else {
      // The round's own result, then what it earned, one screen each.
      ResultStory(
        earned: StoryBeat.earned(from: day, id: "pronunciation"), openingSound: result != nil
      ) { page in
        PaneSplit {
          ZoonkList {
            summary
          }
        } secondary: {
          Color.clear
            .bottomBar { wayOn(page.next) }
        } single: {
          ZoonkList {
            summary
          }
          .bottomBar { wayOn(page.next) }
        }
        .taskProgressBar(page.dots)
      } wayOn: {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Done", table: "Voice", comment: "[button] Closes the finished round"),
          action: done)
      }
    }
  }

  @ViewBuilder
  private func wayOn(_ next: (() -> Void)?) -> some View {
    if let next {
      ResultContinueButton(action: next)
    } else {
      doneButton
    }
  }

  @ViewBuilder private var summary: some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        Text("Practice done", tableName: "Voice")
          .typeStyle(.section)
      }
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)
    }

    if let result {
      Section {
        LabeledContent {
          Text(
            "\(result.correct) of \(result.total)", tableName: "Voice",
            comment: "Words that sounded right out of those said"
          )
          .monospacedDigit()
        } label: {
          Text("Sounded right", tableName: "Voice", comment: "Readout label for right words")
        }

        IconLabeledContent {
          Text(result.brainPower, format: .number.sign(strategy: .always(includingZero: false)))
            .monospacedDigit()
            .foregroundStyle(.brainText)
        } title: {
          Text("Brain Power", tableName: "Voice")
        } icon: {
          Image(systemName: "brain.head.profile")
            .foregroundStyle(.brain)
            .accessibilityHidden(true)
        }
      }
    }
  }

  private var continueButton: some View {
    Button(action: done) {
      Text(
        "Continue studying", tableName: "Voice")
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }

  private var doneButton: some View {
    Button(action: done) {
      Text("Done", tableName: "Voice", comment: "[button] Closes the finished round")
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }
}

/// Main's `PronunciationReviewEmpty`: with words scheduled, the day they come back is the screen's
/// one thing; with none, the mic, what comes here, and where a hard word would wait, drawn empty.
private struct PronunciationEmpty: View {
  @ScaledMetric(relativeTo: .largeTitle) private var circle = 80.0

  var nextDay: Components.Schemas.PronunciationReviews.NextDayPayload?

  var body: some View {
    ZoonkList {
      Section {
        if let nextDay {
          nextWords(nextDay)
        } else {
          nothingScheduled
        }
      }
    }
  }

  private func nextWords(_ nextDay: Components.Schemas.PronunciationReviews.NextDayPayload)
    -> some View
  {
    VStack(alignment: .leading, spacing: 24) {
      DateLeaf(isoDate: nextDay.day, size: .page)
        .layoutBlock(.graphic)

      let title = Text(
        "\(nextDay.count) hard words come back", tableName: "Voice",
        comment:
          "Under the date the words the learner found hard to say come back to the Say it again practice: how many come back that day."
      )

      VStack(alignment: .leading, spacing: 8) {
        title
          .typeStyle(.pageTitle)
          .foregroundStyle(Color(.foreground))
          .accessibilityAddTraits(.isHeader)

        Text("Nothing to say again today.", tableName: "Voice")
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
      }
      .layoutBlock(.heading, text: title)
    }
    .listRowBackground(Color.clear)
  }

  private var nothingScheduled: some View {
    VStack(alignment: .leading, spacing: 24) {
      Image(systemName: "mic")
        .typeStyle(.readout)
        .foregroundStyle(.success)
        .frame(width: circle, height: circle)
        .background(Color.success.opacity(0.1), in: .circle)
        .accessibilityHidden(true)
        .layoutBlock(.graphic)

      let title = Text("No words to say again today", tableName: "Voice")

      VStack(alignment: .leading, spacing: 8) {
        title
          .typeStyle(.pageTitle)
          .foregroundStyle(Color(.foreground))
          .accessibilityAddTraits(.isHeader)

        Text("Words that were hard to say come back here.", tableName: "Voice")
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
      }
      .layoutBlock(.heading, text: title)

      VStack(spacing: 12) {
        ForEach(0..<3, id: \.self) { _ in
          GhostWord()
        }
      }
      .accessibilityHidden(true)
      .layoutBlock(.graphic)
    }
    .listRowBackground(Color.clear)
  }
}

/// Where a hard word would wait: its sound, its line and its mic.
private struct GhostWord: View {
  @ScaledMetric(relativeTo: .body) private var height = 56.0
  @ScaledMetric(relativeTo: .body) private var lineWidth = 104.0

  var body: some View {
    HStack(spacing: 16) {
      Image(systemName: "waveform")
      Capsule().fill(Color.surface3).frame(width: lineWidth, height: 8)
      Spacer(minLength: 0)
      Image(systemName: "mic")
    }
    .typeStyle(.rowTitle)
    .foregroundStyle(Color.faint.opacity(0.7))
    .padding(.horizontal, 20)
    .frame(height: height)
    .overlay(
      RoundedRectangle(cornerRadius: 16, style: .continuous)
        .strokeBorder(Color.input, style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
  }
}
