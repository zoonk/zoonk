import SwiftUI

struct PronunciationScreen: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.dismiss) private var dismiss
  @State private var reviews: Resource<Components.Schemas.PronunciationReviews>?

  /// Nil for the active goal.
  var goalId: String? = nil

  var body: some View {
    NavigationStack {
      Group {
        if let reviews {
          content(reviews)
            .loads(reviews, refreshable: false)
        }
      }
      .navigationTitle(
        Text("Say it again", tableName: "Voice", comment: "Pronunciation round title")
      )
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button(role: .close) {
            dismiss()
          }
        }
      }
    }
    .onAppear {
      guard reviews == nil, let goalId = goalId ?? learner.summary.value?.activeGoalID else {
        return
      }

      // A round reads its words once, when it opens: what grading changes later isn't this round's.
      reviews = voice.cache.resource(audience: .signedIn) { [api = voice.api] session in
        guard let session else {
          return nil
        }

        return try await api.pronunciationReviews(goalId: goalId, token: session.bearerToken)
      }
    }
  }

  @ViewBuilder
  private func content(_ reviews: Resource<Components.Schemas.PronunciationReviews>) -> some View {
    switch reviews.state {
    case .idle, .loading:
      ProgressView()
    case .empty, .failed(.notFound):
      PronunciationEmpty()
        .lonePage()
    case .failed:
      PageLoadFailure {
        Label {
          Text(
            "The words didn't load", tableName: "Voice",
            comment: "Loading the pronunciation round failed")
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } retry: {
        await reviews.refresh()
      }
    case .loaded(let value):
      PronunciationRoundView(reviews: value)
        .id(value.goalId)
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
      round = round ?? PronunciationRound(words: reviews.words, actions: actions)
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

  private var actions: PronunciationRound.Actions {
    let voice = voice
    let goalId = reviews.goalId

    return PronunciationRound.Actions(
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
      })
  }

  @ViewBuilder
  private func roundView(_ round: PronunciationRound) -> some View {
    switch round.step {
    case .result(let result):
      PronunciationResultView(
        isEmpty: round.words.isEmpty, nextDay: reviews.nextDay, result: result
      ) {
        dismiss()
      }
    case .word(_, let state):
      if let word = round.current {
        let canRecord = canRecord(state)

        QuestionSpread(
          readableWidth: PracticeLayout.readableWidth, spacing: 24, note: note(state)?.note,
          band: band(state, word: word), usesPracticeBar: true
        ) {
          EmptyView()
        } stimulus: {
          RoundMeter(round: round)

          PronunciationWordView(
            listen: listen(word),
            canListen: !isTakeOn,
            cue: canRecord ? RecordCue(recorder: recorder, isChecking: round.isPending) : nil
          )
          .id(word.id)
        } response: {
          wordStatus(state)
        } actions: {
          VStack(spacing: 12) {
            if round.finishFailures > 0, !round.isPending {
              finishError(round)
            }

            wordActions(round, state: state, listen: listen(word))
          }
        }
        .taskOptions(
          isShown: canRecord,
          label: Text("Screen options", tableName: "Voice", comment: "The round's options menu")
        ) {
          skipButton(round)
        }
        .sensoryFeedback(trigger: state) { _, new in
          guard case .graded(let grade) = new else {
            return nil
          }

          return grade.isCorrect ? .success : .error
        }
        .announcesStatus(announcement(state))
        .slowCheck(round.isPending, isSlow: $isSlow)
        .onChange(of: round.index) { recorder.clearStartFailure() }
      }
    }
  }

  private func canRecord(_ state: PronunciationRound.WordState) -> Bool {
    if case .ready = state { return recorder.microphoneProblem == nil }
    return false
  }

  private func skipButton(_ round: PronunciationRound) -> some View {
    Button {
      Task { await round.next() }
    } label: {
      Label {
        Text("Skip", tableName: "Voice", comment: "Skips a word in the round")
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
  private func wordStatus(_ state: PronunciationRound.WordState) -> some View {
    if case .ready(let notice) = state, case .limit(let limit) = notice, !recorder.isRecording {
      LimitNotice(limit: limit)
    }
  }

  private func band(_ state: PronunciationRound.WordState, word: PronunciationRound.Word)
    -> BarBand?
  {
    guard case .graded(let grade) = state else { return nil }
    let verdict = PracticeVerdict(isCorrect: grade.isCorrect)

    return BarBand(tone: verdict.tone, arrives: true) {
      GradeVerdict(grade: grade, word: word.word)
    }
  }

  /// The bar's line over Record, in the words every screen that records uses.
  private func note(_ state: PronunciationRound.WordState) -> RecordNote? {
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
            "Turn on the microphone for Zoonk in Settings to say the word. You can skip it for now.",
          table: "Voice", comment: "How to say a word when the microphone is off"))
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
    case .noSpeech: return .noSpeech
    case .missedStart: return .missedStart
    case .failed: return .failed
    case .limit, nil: return nil
    }
  }

  /// The verdict and a limit; the bar reads its own line.
  private func announcement(_ state: PronunciationRound.WordState) -> String? {
    switch state {
    case .graded(let grade):
      return grade.verdict(word: round?.current?.word)
    case .ready(let notice):
      guard !recorder.isRecording, case .limit(let limit) = notice else {
        return nil
      }

      return limit.words().said
    }
  }

  private func listen(_ word: PronunciationRound.Word) -> WordListen {
    WordListen(word: word, language: reviews.language, owner: reviews.goalId, pace: $listenPace)
  }

  @ViewBuilder
  private func wordActions(
    _ round: PronunciationRound, state: PronunciationRound.WordState, listen: WordListen
  ) -> some View {
    switch state {
    case .graded(let grade):
      ButtonRow(spacing: 12) {
        WordReplayButton(listen: listen)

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
        }

        BusyButton(isBusy: round.isPending) {
          Task { await round.next() }
        } label: {
          if round.isLast {
            Text("See result", tableName: "Voice", comment: "Ends the round")
          } else {
            Text("Continue", tableName: "Voice", comment: "Goes on to the next word")
          }
        }
        .buttonStyle(.mainAction)
        .controlSize(.large)
        .buttonSizing(.flexible)
        .keyboardShortcut(.defaultAction)
      }
    case .ready:
      PracticeActionRow {
        WordReplayButton(listen: listen)
          .disabled(isTakeOn)

        if recorder.microphoneProblem != nil {
          Button {
            Task { await round.next() }
          } label: {
            Text("Skip", tableName: "Voice", comment: "Skips a word in the round")
          }
          .buttonStyle(.mainAction)
          .practiceMainAction()
        } else {
          RecordButton(recorder: recorder, isChecking: round.isPending) {
            Task {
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

private struct RoundMeter: View {
  let round: PronunciationRound

  var body: some View {
    ZStack {
      MeterParts(
        parts: round.words.indices.map { position in
          switch round.outcomes[position] {
          case .right:
            .init(fill: .color(.success))
          case .wrong:
            .init(fill: .color(.destructive))
          case .skipped:
            .init(fill: .color(Color.faint))
          case nil:
            .init(fill: position == round.index ? .current : .track)
          }
        }
      )
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "Word \(round.index + 1) of \(round.words.count)", tableName: "Voice",
        comment: "Where the learner is in the round"))
  }
}

private struct GradeVerdict: View {
  let grade: PronunciationRound.Grade
  let word: String

  var body: some View {
    let verdict = PracticeVerdict(isCorrect: grade.isCorrect)

    VerdictBar(tone: verdict.tone) {
      VerdictBarHeader(Text(verdict.label))

      if !grade.isCorrect, !grade.transcript.isEmpty {
        VerdictBarAnswer(
          text: VerdictDiff.text([
            VerdictDiff.Part(kind: .wrong, text: grade.transcript),
            VerdictDiff.Part(kind: .right, text: word),
          ]),
          spoken: word)
      }
    }
  }
}

extension PronunciationRound.Grade {
  fileprivate func verdict(word: String?) -> String {
    let label = String(localized: PracticeVerdict(isCorrect: isCorrect).label)

    guard !isCorrect, !transcript.isEmpty else { return label }

    let heard = String(
      localized: "We heard “\(transcript)”", table: "Voice",
      comment: "What the grader heard when a word didn't sound right")
    let right = word.map { String(localized: "Right answer: \($0)", table: "DesignSystem") }

    return [label, heard, right].compactMap { $0 }.joinedSentences()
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
      ResultStory(earned: StoryBeat.earned(from: day, id: "pronunciation")) { next in
        PaneSplit {
          ZoonkList {
            summary
          }
        } secondary: {
          Color.clear
            .bottomBar { wayOn(next) }
        } single: {
          ZoonkList {
            summary
          }
          .bottomBar { wayOn(next) }
        }
      } wayOn: {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Done", table: "Voice", comment: "Closes the finished round"),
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
        Group {
          if result == nil {
            Text(
              "Nothing said this time", tableName: "Voice", comment: "A round with no answers")
          } else {
            Text("Practice done", tableName: "Voice", comment: "A finished round")
          }
        }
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
          Text("Brain Power", tableName: "Voice", comment: "Points earned label")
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
        "Continue studying", tableName: "Voice",
        comment: "Leaves Say it again when there were no words to say")
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }

  private var doneButton: some View {
    Button(action: done) {
      Text("Done", tableName: "Voice", comment: "Closes the finished round")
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
