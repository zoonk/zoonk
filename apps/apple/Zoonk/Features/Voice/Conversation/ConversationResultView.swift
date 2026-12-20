import SwiftUI

struct ConversationResultView: View {
  @Environment(AppRouter.self) private var router
  @Environment(\.dismiss) private var dismiss
  @State private var showsCriteria = false
  let conversation: LanguageConversation
  let activeGoalID: String?
  /// Nil for a call opened later, which shows only its own result.
  var day: DayResult?
  let replay: (CallSource) -> Void

  /// The call's own result as main's steps for its kind, then what it earned, one screen each.
  var body: some View {
    ResultStory(
      earned: StoryBeat.earned(from: day, id: "call:\(conversation.id)"),
      openingSound: day != nil
    ) { page in
      ResultSteps(page: page, steps: steps, ask: ask) {
        mainAction
      } finalOptions: {
        finalOptions
      }
    } wayOn: {
      callOptions
      mainAction
    }
    .sheet(isPresented: $showsCriteria) {
      criteriaDetails
    }
  }

  /// Main's `ConversationResult`, `SpeakingMockResult` or `ExamSpeakingResult`, by the call's kind.
  private var steps: [ResultStep] {
    guard let result = conversation.result else { return [] }

    if conversation.kind == .speakingMock {
      return SpeakingMockSteps(conversation: conversation, feedback: mockFeedback).steps
    }

    if let task = conversation.speakingTask {
      return ExamSpeakingSteps(task: task, feedback: examFeedback).steps
    }

    return CallSteps(conversation: conversation, result: result, feedback: callFeedback).steps
  }

  /// The buddy, last in the bar on every step, about this call and with the call's own goal. A
  /// locked checkpoint has none: its gate is the only way on.
  private var ask: TutorScope? {
    guard !conversation.locked else { return nil }

    let topic: TutorScope.CallTopic
    let suggestions: [TutorSuggestion]

    if conversation.kind == .speakingMock {
      topic = .speakingMock
      suggestions = TutorSuggestion.speaking(
        graded: SpeakingMockSteps(conversation: conversation, feedback: mockFeedback).isGraded)
    } else if let task = conversation.speakingTask {
      topic = .task
      suggestions = TutorSuggestion.speaking(
        graded: ExamSpeakingSteps(task: task, feedback: examFeedback)
          .isGraded)
    } else {
      topic = .call
      suggestions = TutorSuggestion.call(
        hasFeedback: callFeedback != nil,
        betterWay: callFeedback?.corrections.isEmpty == false,
        word: callFeedback?.pronunciation.first?.word)
    }

    return .call(
      callId: conversation.id, topic: topic, goalId: conversation.goalId,
      suggestions: suggestions)
  }

  private var callFeedback: Components.Schemas.LanguageCallFeedback? {
    if case .LanguageCallFeedback(let feedback) = conversation.result?.feedback {
      return feedback
    }
    return nil
  }

  private var mockFeedback: Components.Schemas.LanguageSpeakingMockFeedback? {
    if case .LanguageSpeakingMockFeedback(let feedback) = conversation.result?.feedback {
      return feedback
    }
    return nil
  }

  private var examFeedback: Components.Schemas.ExamSpeakingFeedback? {
    if case .ExamSpeakingFeedback(let feedback) = conversation.result?.feedback {
      return feedback
    }
    return nil
  }

  @ViewBuilder
  private var finalOptions: some View {
    callOptions

    if hasCriteriaDetails {
      PracticeSecondaryButton(
        title: LocalizedStringResource("See every criterion", table: "Voice"), icon: nil
      ) {
        showsCriteria = true
      }
    }
  }

  private var offersHistory: Bool {
    guard let activeGoalID, conversation.goalId == activeGoalID, !conversation.locked,
      conversation.speakingTask?.sectionId == nil
    else { return false }

    switch router.shown.page {
    case .place(.exam, _), .stack(.exam, _): return false
    default: return true
    }
  }

  @ViewBuilder
  private var callOptions: some View {
    if offersHistory {
      PracticeSecondaryButton(
        title: LocalizedStringResource(
          "Your calls", table: "Voice", comment: "Past calls and feedback"), icon: nil
      ) {
        router.speakingShowsCalls = true
        router.open(.speaking)
      }
    }
    if let source = replaySource {
      PracticeSecondaryButton(title: replayTitle, icon: nil) {
        replay(source)
      }
    }
  }

  private var replayTitle: LocalizedStringResource {
    if conversation.kind == .speakingMock {
      return LocalizedStringResource("Try another mock", table: "Voice")
    }
    if conversation.speakingTask != nil {
      return LocalizedStringResource(
        "Try again", table: "Voice", comment: "Starts the same exam task again with a new card")
    }
    return LocalizedStringResource("Call again", table: "Voice")
  }

  private var hasCriteriaDetails: Bool {
    if conversation.kind == .speakingMock {
      return SpeakingMockSteps(conversation: conversation, feedback: mockFeedback).hasDetails
    }

    if let task = conversation.speakingTask {
      return ExamSpeakingSteps(task: task, feedback: examFeedback)
        .isGraded
    }

    return false
  }

  @ViewBuilder
  private var criteriaDetails: some View {
    if conversation.kind == .speakingMock {
      SpeakingMockSteps(conversation: conversation, feedback: mockFeedback).details
    } else if let task = conversation.speakingTask {
      ExamSpeakingSteps(task: task, feedback: examFeedback).details
    }
  }

  /// The paper's next task when this one stands alone: a mock's tasks go back to the mock.
  private var nextTask: (key: String, number: Int)? {
    guard let task = conversation.speakingTask, task.sectionId == nil, let next = task.nextTask
    else {
      return nil
    }

    return (next, task.number + 1)
  }

  private var replaySource: CallSource? {
    guard !conversation.locked else { return nil }
    if let goalId = conversation.goalId {
      if conversation.kind == .speakingMock { return .speakingMock(goalId: goalId) }
      if let task = conversation.speakingTask, task.sectionId == nil {
        return .examSpeaking(goalId: goalId, task: task.task.key)
      }
      if let scenario = conversation.scenarioId {
        return .personal(goalId: goalId, scenarioId: scenario)
      }
    }
    guard let unit = conversation.unit, conversation.callsCharacter else { return nil }
    return .practice(chapterId: unit.chapterId, goalId: conversation.goalId)
  }

  private var mainAction: some View {
    PracticeMainButton(
      title: nextTask != nil
        ? LocalizedStringResource(
          "Next task", table: "Voice")
        : LocalizedStringResource("Continue", table: "Voice", comment: "Leaves a call’s result")
    ) {
      if let nextTask, let goalId = conversation.goalId {
        replay(.examSpeaking(goalId: goalId, task: nextTask.key))
      } else {
        dismiss()
      }
    }
  }

}

@MainActor
private struct CallSteps {
  let conversation: LanguageConversation
  let result: Components.Schemas.LanguageConversation.ResultPayload
  let feedback: Components.Schemas.LanguageCallFeedback?

  var steps: [ResultStep] {
    var steps = [
      ResultStep(id: "finished", layout: .stage) {
        Stage(
          title: LocalizedStringResource("Call ended", table: "Voice"),
          detail: Text(feedback?.communication ?? conversation.title)
        ) {
          StatusMark(status: .done)
            .stageObjectReadoutStyle()
            .settles()
        } readouts: {
          EmptyView()
        }
      }
    ]

    if let feedback,
      !feedback.corrections.isEmpty || !feedback.pronunciation.isEmpty
        || feedback.strength?.isEmpty == false
    {
      let title = LocalizedStringResource(
        "Review", table: "Session", comment: "[noun] A kind of study step")
      steps.append(
        ResultStep(id: "review", title: title) {
          CallReview(title: title, feedback: feedback, language: conversation.targetLanguage)
        })
    }

    if result.brainPower > 0 {
      steps.append(
        ResultStep(id: "earned", layout: .stage) {
          CallEarnedStep(brainPower: result.brainPower)
        })
    }

    return steps
  }
}

private struct CallReview: View {
  let title: LocalizedStringResource
  let feedback: Components.Schemas.LanguageCallFeedback
  let language: String

  var body: some View {
    Section {
      PageHeader(title)
      ForEach(feedback.corrections.indices, id: \.self) { index in
        CallCorrection(
          correction: feedback.corrections[index], language: language, first: index == 0)
      }
    }

    if feedback.corrections.isEmpty, let strength = feedback.strength, !strength.isEmpty {
      Section {
        let quoted = Text(
          "“\(strength)”", tableName: "Voice", comment: "A phrase the learner said well, quoted")
        quoted
          .typeWeight(.medium)
          .typesettingLanguage(.init(identifier: language))
          .layoutPart(.label, text: quoted)
          .layoutRow(.listGroup)
      } header: {
        SectionTitle(Text("What went well", tableName: "Voice"))
      }
    }

    if !feedback.pronunciation.isEmpty {
      Section {
        ForEach(feedback.pronunciation.indices, id: \.self) { index in
          let item = feedback.pronunciation[index]
          HStack {
            VStack(alignment: .leading, spacing: 2) {
              ViewThatFits(in: .horizontal) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                  word(item.word)
                  respelling(item.respelling)
                }

                VStack(alignment: .leading, spacing: 2) {
                  word(item.word)
                  respelling(item.respelling)
                }
              }
              LessonRichText(item.tip)
                .typeStyle(.note)
                .foregroundStyle(.mutedForeground)
                .layoutPart(.note, text: Text(item.tip))
            }

            Spacer()

            SpeakButton(sound: .text(item.word, language: language))
              .layoutPart(.end, words: false)
          }
          .layoutRow(.listGroup)
        }
      } header: {
        SectionTitle(Text("Words to practice saying", tableName: "Voice"))
      }
    }
  }

  private func word(_ word: String) -> some View {
    Text(word)
      .typeWeight(.medium)
      .typesettingLanguage(.init(identifier: language))
      .layoutPart(.label, text: Text(word))
  }

  private func respelling(_ respelling: String) -> some View {
    Text(respelling)
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
  }
}

private struct CallCorrection: View {
  typealias Correction = Components.Schemas.LanguageCallFeedback.CorrectionsPayloadPayload

  let correction: Correction
  let language: String
  @State private var expanded: Bool
  @State private var nest = UUID()

  init(correction: Correction, language: String, first: Bool) {
    self.correction = correction
    self.language = language
    _expanded = State(initialValue: first)
  }

  var body: some View {
    if let example = correction.occurrences.first {
      FoldRow(isUnfolded: $expanded) {
        HStack(spacing: 12) {
          Group {
            if expanded {
              Text(correction.why)
                .typeWeight(.medium)
            } else {
              VStack(alignment: .leading, spacing: 2) {
                Text(example.said)
                  .foregroundStyle(.mutedForeground)
                Text(example.better)
                  .typeWeight(.medium)
              }
              .typesettingLanguage(.init(identifier: language))
            }
          }
          .layoutPart(.label, text: Text(expanded ? correction.why : example.better))
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)

          if correction.occurrences.count > 1 {
            Text(verbatim: "×\(correction.occurrences.count.formatted())")
              .monospacedDigit()
              .foregroundStyle(.mutedForeground)
          }
        }
      }
      .layoutRow(.listGroup)

      if expanded {
        ForEach(correction.occurrences.indices, id: \.self) { index in
          comparison(correction.occurrences[index])
            .layoutNest(nest)
            .listRowSeparator(.hidden)
        }
      }
    }
  }

  private func comparison(_ example: Correction.OccurrencesPayloadPayload) -> some View {
    DividedRows {
      labeled(
        Text(
          "You said", tableName: "Voice",
          comment: "[correction-label] What the learner said in the call")
      ) {
        Text(example.said)
          .typesettingLanguage(.init(identifier: language))
          .layoutPart(.label, text: Text(example.said))
      }

      labeled(Text("Better", tableName: "Voice")) {
        HStack(spacing: 12) {
          Text(example.better)
            .bold()
            .typesettingLanguage(.init(identifier: language))
            .layoutPart(.label, text: Text(example.better))
            .frame(maxWidth: .infinity, alignment: .leading)

          SpeakButton(sound: .text(example.better, language: language, personal: true))
            .layoutPart(.end, words: false)
        }
      }
    }
    .padding(.horizontal, 16)
    .panel()
  }

  private func labeled(_ label: Text, @ViewBuilder content: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      label
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)
        .layoutPart(.note, text: label)
      content()
        // A list row otherwise gives a long line one line at large text sizes, ending in "…".
        .fixedSize(horizontal: false, vertical: true)
        .layoutRow(.listGroup)
    }
  }
}

/// Main's `EarnedStep`: the Brain Power the call earned, large, under its name.
private struct CallEarnedStep: View {
  let brainPower: Int

  var body: some View {
    Stage(
      title: LocalizedStringResource(
        "Brain Power", table: "Voice"),
      objectSpeaks: true
    ) {
      EarnedNumber(value: brainPower)
        .stageObjectReadoutStyle()
        .foregroundStyle(.brainText)
        .accessibilityLabel(
          Text(
            "+\(brainPower) Brain Power", tableName: "Session",
            comment: "Spoken: the Brain Power a task earned"))
    } readouts: {
      EmptyView()
    }
  }
}

struct SpeakButton: View {
  @Environment(VoiceServices.self) private var voice
  @State private var owner = UUID()

  let sound: SpokenSound

  var body: some View {
    let state = voice.player.state(for: owner)

    Button {
      if state == .loading || state == .playing {
        voice.player.stop(owner: owner)
      } else {
        Task { await voice.player.play(sound, owner: owner) }
      }
    } label: {
      Label {
        Text("Listen", tableName: "Voice")
      } icon: {
        switch state {
        case .loading:
          ProgressView().controlSize(.mini)
        case .playing:
          Image(systemName: "stop.fill")
        case .failed:
          Image(systemName: "speaker.slash")
        case .idle:
          Image(systemName: "speaker.wave.2")
        }
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.outline)
    .onDisappear { voice.player.stop(owner: owner) }
  }
}
