import SwiftUI

struct ConversationResultView: View {
  private enum StartFailure: Equatable {
    case limit(HelpLimit)
    case failed
  }

  @Environment(VoiceServices.self) private var voice
  @Environment(AppRouter.self) private var router
  @Environment(\.dismiss) private var dismiss
  private var isStartingAgain: Bool { again.isRunning }
  @State private var isWritingAgain = false
  @State private var again = VisitRequest<StartFailure>()
  @State private var showsCriteria = false
  private var startFailure: StartFailure? { again.outcome }
  let conversation: LanguageConversation
  /// Nil for a call opened later, which shows only its own result.
  var day: DayResult?
  /// Shows the new call this result started in its place.
  let onStartedAgain: (String) -> Void

  /// The call's own result as main's steps for its kind, then what it earned, one screen each.
  var body: some View {
    ResultStory(
      earned: StoryBeat.earned(from: day, id: "call:\(conversation.id)"),
      goalID: conversation.goalId, openingSound: day != nil
    ) { page in
      ResultSteps(page: page, steps: steps, ask: ask, note: barNote) {
        mainAction
      } finalOptions: {
        finalOptions
      }
    } wayOn: {
      mainAction
    }
    .onDisappear {
      again.leave()
      isWritingAgain = false
    }
    .sheet(isPresented: $showsCriteria) {
      criteriaDetails
    }
  }

  // MARK: - Steps

  /// Main's `ConversationResult`, `SpeakingMockResult` or `ExamSpeakingResult`, by the call's kind.
  private var steps: [ResultStep] {
    guard let result = conversation.result else { return [] }

    if conversation.kind == .speakingMock {
      return SpeakingMockSteps(conversation: conversation, feedback: mockFeedback).steps
    }

    if let task = conversation.speakingTask {
      return ExamSpeakingSteps(
        conversation: conversation, task: task, feedback: examFeedback
      ).steps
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
        graded: ExamSpeakingSteps(conversation: conversation, task: task, feedback: examFeedback)
          .isGraded)
    } else {
      topic = .call
      suggestions = TutorSuggestion.call(
        hasFeedback: callFeedback != nil,
        missedGoal: conversation.objectives.contains { !$0.met },
        betterWay: callFeedback?.improve != nil,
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

  /// Main's final options: a new try, then every criterion's evidence and tip.
  @ViewBuilder
  private var finalOptions: some View {
    if let input = againInput {
      BusyButton(isBusy: isStartingAgain, icon: .retry) {
        again.run { await startAgain(input) }
      } label: {
        if conversation.kind == .speakingMock {
          Text("Try another mock", tableName: "Voice", comment: "Starts a new speaking mock")
        } else {
          Text(
            "Try again", tableName: "Voice",
            comment: "Starts the same exam task again with a new card")
        }
      }
      .buttonStyle(.ghost)
    }

    if hasCriteriaDetails {
      Button {
        showsCriteria = true
      } label: {
        Text("See every criterion", tableName: "Voice")
      }
      .buttonStyle(.ghost)
    }
  }

  private var hasCriteriaDetails: Bool {
    if conversation.kind == .speakingMock {
      return SpeakingMockSteps(conversation: conversation, feedback: mockFeedback).hasDetails
    }

    if let task = conversation.speakingTask {
      return ExamSpeakingSteps(conversation: conversation, task: task, feedback: examFeedback)
        .isGraded
    }

    return false
  }

  @ViewBuilder
  private var criteriaDetails: some View {
    if conversation.kind == .speakingMock {
      SpeakingMockSteps(conversation: conversation, feedback: mockFeedback).details
    } else if let task = conversation.speakingTask {
      ExamSpeakingSteps(conversation: conversation, task: task, feedback: examFeedback).details
    }
  }

  /// A new card being written keeps "Try again" busy, and says it opens by itself.
  private var barNote: BarNote? {
    if let startFailure {
      BarNote(startFailureMessage(startFailure))
    } else if isWritingAgain {
      BarNote(writingAgain, tone: .status)
    } else {
      nil
    }
  }

  private var writingAgain: LocalizedStringResource {
    conversation.kind == .speakingMock
      ? LocalizedStringResource(
        "Your mock opens as soon as it's ready.", table: "Voice",
        comment: "A speaking mock opens by itself once it's written")
      : LocalizedStringResource(
        "Your task opens as soon as its card is ready.", table: "Voice",
        comment: "An exam task opens by itself once its card is written")
  }

  /// The paper's next task when this one stands alone: a mock's tasks go back to the mock.
  private var nextTask: (key: String, number: Int)? {
    guard let task = conversation.speakingTask, task.sectionId == nil, let next = task.nextTask
    else {
      return nil
    }

    return (next, task.number + 1)
  }

  /// A speaking mock, or an exam task outside a mock, starts again with a new card.
  private var againInput: Components.Schemas.LanguageConversationStartInput? {
    guard let goalId = conversation.goalId else {
      return nil
    }

    if conversation.kind == .speakingMock {
      return .LanguageConversationStartInputSpeakingMock(.init(goalId: goalId, kind: .speakingMock))
    }

    if let task = conversation.speakingTask, task.sectionId == nil {
      return .LanguageConversationStartInputExamSpeaking(
        .init(goalId: goalId, kind: .examSpeaking, task: task.task.key))
    }

    return nil
  }

  private var mainAction: some View {
    PracticeMainButton(
      title: nextTask != nil
        ? LocalizedStringResource(
          "Next task", table: "Voice", comment: "Opens the speaking paper's next task")
        : LocalizedStringResource("Continue", table: "Voice", comment: "Leaves a call's result")
    ) {
      if let nextTask {
        router.speakingTask = nextTask.key
        router.open(.speaking)
      } else {
        dismiss()
      }
    }
  }

  private func startFailureMessage(_ failure: StartFailure) -> String {
    let isMock = conversation.kind == .speakingMock

    switch failure {
    case .limit(let limit):
      return limit.words(.callTime).said
    case .failed:
      return isMock
        ? String(
          localized: "The mock didn't start. Try again in a moment.", table: "Voice",
          comment: "Starting the speaking mock failed")
        : String(
          localized: "The task didn't start. Try again in a moment.", table: "Voice",
          comment: "Starting an exam task failed")
    }
  }

  /// Only on the learner's tap.
  private func startAgain(_ input: Components.Schemas.LanguageConversationStartInput) async
    -> StartFailure?
  {
    var outcome: StartFailure? = nil

    defer {
      if !Task.isCancelled { isWritingAgain = false }
    }

    let result = await voice.startConversation(
      input,
      whileWriting: {
        if !Task.isCancelled { isWritingAgain = true }
      })
    guard !Task.isCancelled else { return nil }
    switch result {
    case .done(.done(let id)):
      onStartedAgain(id)
    case .done(.refused(let refusal)):
      if case .limit(let limit) = CallReservation(refusal: refusal) {
        outcome = .limit(limit)
      } else {
        outcome = .failed
      }
    case .failed:
      outcome = .failed
    case .obsolete:
      break
    }

    return outcome
  }
}

/// Main's `ConversationResult`: the stars, what went well, what to improve, then the Brain Power
/// earned, each a step where it has something to show.
@MainActor
private struct CallSteps {
  let conversation: LanguageConversation
  let result: Components.Schemas.LanguageConversation.ResultPayload
  let feedback: Components.Schemas.LanguageCallFeedback?

  var steps: [ResultStep] {
    let met = conversation.objectives.filter(\.met)
    let missed = conversation.objectives.filter { !$0.met }
    let wentWell = !met.isEmpty || !(feedback?.wentWell.isEmpty ?? true)
    let toImprove =
      !missed.isEmpty || feedback?.improve != nil || !(feedback?.pronunciation.isEmpty ?? true)
    var steps = [
      ResultStep(id: "stars", layout: .stage) {
        CallStarsStep(conversation: conversation, result: result)
      }
    ]

    if wentWell {
      steps.append(
        ResultStep(id: "wentWell", title: CallSteps.wentWellTitle) {
          CallWentWellStep(conversation: conversation, met: met, feedback: feedback)
        })
    }

    if toImprove {
      steps.append(
        ResultStep(id: "improve", title: CallSteps.improveTitle) {
          CallImproveStep(conversation: conversation, missed: missed, feedback: feedback)
        })
    }

    // Never "0": a call that earned nothing doesn't show it, as on main.
    if result.brainPower > 0 {
      steps.append(
        ResultStep(id: "earned", layout: .stage) {
          CallEarnedStep(brainPower: result.brainPower)
        })
    }

    return steps
  }

  static let wentWellTitle = LocalizedStringResource(
    "What went well", table: "Voice", comment: "A call result's first part")

  static let improveTitle = LocalizedStringResource(
    "To improve", table: "Voice", comment: "A call result's second part")
}

/// Main's `StarsStep`: a call's three stars, each over what earned it, then its title and kind;
/// only a phase's boss call has a pass mark, so only it says whether it passed.
private struct CallStarsStep: View {
  let conversation: LanguageConversation
  let result: Components.Schemas.LanguageConversation.ResultPayload

  @ScaledMetric(relativeTo: .largeTitle) private var starSize = 56.0
  @Environment(\.stacksContent) private var isStacked

  private var isBossCall: Bool {
    conversation.challenge == .boss || conversation.challenge == .finalBoss
  }

  var body: some View {
    Stage(
      title: title,
      detail: isBossCall
        ? Text(conversation.title) : ConversationTitle(conversation: conversation).text,
      objectSpeaks: true
    ) {
      stars
    } readouts: {
      if isBossCall, !result.passed {
        Group {
          if conversation.locked {
            SubscribeGate(title: CallStartFooter.lockedTitle, line: CallStartFooter.lockedLine)
          } else {
            Label {
              Text(
                "Rematch next time you study", tableName: "Voice",
                comment: "A checkpoint call that didn't pass")
            } icon: {
              Image(systemName: "arrow.counterclockwise")
                .foregroundStyle(.mutedForeground)
            }
            .stageLabel()
          }
        }
        .multilineTextAlignment(.center)
      }
    }
  }

  private var title: any PageTitleSource {
    guard isBossCall else {
      return conversation.title
    }

    return result.passed
      ? LocalizedStringResource(
        "Challenge passed", table: "Voice", comment: "A checkpoint call passed")
      : LocalizedStringResource(
        "Not this time", table: "Voice", comment: "A checkpoint call not passed")
  }

  /// Side by side, each over its words in main's 96pt column; at accessibility sizes, where those
  /// words would break mid-word, one under another.
  private var stars: some View {
    let layout =
      isStacked
      ? AnyLayout(VStackLayout(spacing: 20)) : AnyLayout(HStackLayout(alignment: .top, spacing: 24))

    return layout {
      ForEach(starList, id: \.label) { star in
        VStack(spacing: 12) {
          CallStar(earned: star.earned, size: starSize)
          Text(star.label)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .multilineTextAlignment(.center)
        }
        .frame(width: isStacked ? nil : 96)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
          Text(
            star.earned
              ? LocalizedStringResource(
                "\(star.label), earned", table: "Voice",
                comment: "Spoken for one of a call's three stars: what earns it, and it was earned")
              : LocalizedStringResource(
                "\(star.label), not earned", table: "Voice",
                comment:
                  "Spoken for one of a call's three stars: what earns it, and it wasn't earned")
          ))
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text("\(result.stars) of 3 stars", tableName: "Voice", comment: "A call's stars"))
  }

  /// A star for finishing, one for getting every goal across and one without Help.
  private var starList: [(earned: Bool, label: String)] {
    let total = conversation.objectives.count
    let met = conversation.objectives.filter(\.met).count
    let allMet = total > 0 && met >= total

    return [
      (
        result.stars > 0,
        String(
          localized: "Finished", table: "Voice",
          comment: "Under the star a call earns for finishing.")
      ),
      (
        allMet,
        String(
          localized: "\(met) of \(total) goals", table: "Voice", locale: .appLanguage,
          comment: "Under the star a call earns for getting every goal across: goals met of all.")
      ),
      (
        result.stars - 1 - (allMet ? 1 : 0) > 0,
        String(
          localized: "No help", table: "Voice",
          comment: "Under the star a call earns when the learner didn't use Help.")
      ),
    ]
  }
}

/// Main's call star: earned, filled blue and settling in once; not earned, a pale filled star.
private struct CallStar: View {
  let earned: Bool
  let size: CGFloat

  var body: some View {
    Group {
      if earned {
        Image(systemName: "star.fill")
          .foregroundStyle(.success)
      } else {
        Image(systemName: "star.fill")
          .foregroundStyle(.muted)
          .overlay {
            Image(systemName: "star")
              .foregroundStyle(Color.mutedForeground.opacity(0.3))
          }
      }
    }
    .font(.system(size: size * 0.8, weight: .light))
    .frame(width: size, height: size)
    .settles()
    .environment(\.celebrates, earned)
  }
}

/// Main's `WentWellStep`: the goals the call got across, then the phrases said well.
private struct CallWentWellStep: View {
  let conversation: LanguageConversation
  let met: [LanguageConversation.ObjectivesPayloadPayload]
  let feedback: Components.Schemas.LanguageCallFeedback?

  var body: some View {
    let language = conversation.targetLanguage

    Section {
      PageHeader(CallSteps.wentWellTitle)
    }

    if !met.isEmpty {
      Section {
        ForEach(met, id: \.label) { objective in
          CallGoalRow(label: objective.label, met: true, language: language)
        }
      }
    }

    if let phrases = feedback?.wentWell, !phrases.isEmpty {
      Section {
        ForEach(phrases, id: \.self) { phrase in
          let quoted = Text(
            "“\(phrase)”", tableName: "Voice", comment: "A phrase the learner said well, quoted")

          quoted
            .typeWeight(.medium)
            .typesettingLanguage(.init(identifier: language))
            .layoutPart(.label, text: quoted)
            .layoutRow(.listGroup)
        }
      } header: {
        SectionTitle(Text("Phrases you said well", tableName: "Voice"))
      }
    }
  }
}

/// Main's `ImproveStep`: a better way to say one line, the goals not yet got across, then the
/// words to practice saying.
private struct CallImproveStep: View {
  let conversation: LanguageConversation
  let missed: [LanguageConversation.ObjectivesPayloadPayload]
  let feedback: Components.Schemas.LanguageCallFeedback?

  var body: some View {
    let language = conversation.targetLanguage

    Section {
      PageHeader(CallSteps.improveTitle)
    }

    if let improve = feedback?.improve {
      Section {
        VStack(alignment: .leading, spacing: 8) {
          labeled(
            Text("You said", tableName: "Voice", comment: "What the learner said in the call")
          ) {
            Text(improve.said)
              .typesettingLanguage(.init(identifier: language))
              .layoutPart(.label, text: Text(improve.said))
          }

          labeled(Text("Better", tableName: "Voice", comment: "A better way to say it")) {
            Text(improve.better)
              .typeWeight(.medium)
              .typesettingLanguage(.init(identifier: language))
          }

          HStack(alignment: .top, spacing: 12) {
            Text(improve.why)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
              .layoutPart(.note, text: Text(improve.why))
              .frame(maxWidth: .infinity, alignment: .leading)

            SpeakButton(sound: .text(improve.better, language: language, personal: true))
              .layoutPart(.end, words: false)
          }
        }
        .layoutRow(.listGroup)
      }
    }

    if !missed.isEmpty {
      Section {
        ForEach(missed, id: \.label) { objective in
          CallGoalRow(label: objective.label, met: false, language: language)
        }
      }
    }

    if let words = feedback?.pronunciation, !words.isEmpty {
      Section {
        ForEach(words, id: \.word) { item in
          HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 2) {
              ViewThatFits(in: .horizontal) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                  word(item.word, language: language)
                  respelling(item.respelling)
                }

                VStack(alignment: .leading, spacing: 2) {
                  word(item.word, language: language)
                  respelling(item.respelling)
                }
              }
              Text(item.tip)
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
}

extension CallImproveStep {
  fileprivate func word(_ word: String, language: String) -> some View {
    Text(word)
      .typeWeight(.medium)
      .typesettingLanguage(.init(identifier: language))
      .layoutPart(.label, text: Text(word))
  }

  fileprivate func respelling(_ respelling: String) -> some View {
    Text(respelling)
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
  }

  /// A line of the better way under its small label, as main's `DiffLines` labels them.
  fileprivate func labeled(_ label: Text, @ViewBuilder content: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      label
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)
      content()
        // A list row otherwise gives a long line one line at large text sizes, ending in "…".
        .fixedSize(horizontal: false, vertical: true)
    }
  }
}

/// Main's `ChecklistRow`: one of the call's goals, got across or not yet.
private struct CallGoalRow: View {
  let label: String
  let met: Bool
  let language: String

  var body: some View {
    Label {
      Text(label)
        .typesettingLanguage(.init(identifier: language))
        .layoutPart(.label, text: Text(label))
    } icon: {
      Image(systemName: met ? "checkmark.circle.fill" : "circle")
        .foregroundStyle(met ? .success : .faint)
        .layoutPart(.mark)
    }
    .layoutRow(.listGroup)
  }
}

/// Main's `EarnedStep`: the Brain Power the call earned, large, under its name.
private struct CallEarnedStep: View {
  let brainPower: Int

  var body: some View {
    Stage(
      title: LocalizedStringResource(
        "Brain Power", table: "Voice", comment: "Points earned label"),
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
        Text("Listen", tableName: "Voice", comment: "Plays a phrase aloud")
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
