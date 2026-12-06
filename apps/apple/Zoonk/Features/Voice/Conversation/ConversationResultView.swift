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
  private var startFailure: StartFailure? { again.outcome }
  let conversation: LanguageConversation
  /// Nil for a call opened later, which shows only its own result.
  var day: DayResult?
  /// Shows the new call this result started in its place.
  let onStartedAgain: (String) -> Void

  /// The call's own result, then what it earned, one screen each.
  var body: some View {
    ResultStory(
      earned: StoryBeat.earned(from: day, id: "call:\(conversation.id)"),
      goalID: conversation.goalId, openingSound: day != nil, lastNote: barNote
    ) { next in
      page(next: next)
    } wayOn: {
      wayOn
    }
    .onDisappear {
      again.leave()
      isWritingAgain = false
    }
  }

  private func page(next: (() -> Void)?) -> some View {
    ZoonkList {
      if let result = conversation.result {
        if showsStars {
          CallVerdict(conversation: conversation, result: result)
        }

        switch result.feedback {
        case .LanguageCallFeedback(let feedback):
          CallFeedbackSections(conversation: conversation, feedback: feedback)
        case .ExamSpeakingFeedback(let feedback):
          if let task = conversation.speakingTask {
            ExamSpeakingSections(
              task: task, feedback: feedback, language: conversation.targetLanguage)
          }
        case .LanguageSpeakingMockFeedback(let feedback):
          SpeakingMockSections(feedback: feedback)
        case .LanguageConversationResultFeedbackUnknown:
          EmptyView()
        case nil:
          if conversation.kind == .speakingMock {
            SpeakingMockSections(feedback: nil)
          } else if let task = conversation.speakingTask {
            ExamSpeakingSections(task: task, feedback: nil, language: conversation.targetLanguage)
          }
        }

        // Never "0": a call that earned nothing doesn't list it, as on main.
        if result.brainPower > 0 {
          Section {
            IconLabeledContent {
              Text(result.brainPower, format: .number.sign(strategy: .always()))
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
    }
    .bottomBar(note: next == nil ? barNote : nil) {
      if let next {
        ResultContinueButton(action: next)
      } else {
        wayOn
      }
    }
  }

  @ViewBuilder
  private var wayOn: some View {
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
      .buttonStyle(.outline)
    }

    mainAction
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
    Button {
      if let nextTask {
        router.speakingTask = nextTask.key
        router.open(.speaking)
      } else {
        dismiss()
      }
    } label: {
      if nextTask != nil {
        Text("Next task", tableName: "Voice", comment: "Opens the speaking paper's next task")
      } else {
        Text("Continue", tableName: "Voice", comment: "Leaves a call's result")
      }
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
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

  /// An exam task or speaking mock is rated on its exam's criteria instead.
  private var showsStars: Bool {
    conversation.speakingTask == nil && conversation.mockExam == nil
  }
}

/// A call's three stars, each over what earned it, then its title; only a phase's boss call has a
/// pass mark, so only it says whether it passed.
private struct CallVerdict: View {
  let conversation: LanguageConversation
  let result: Components.Schemas.LanguageConversation.ResultPayload

  @ScaledMetric(relativeTo: .largeTitle) private var starSize = 56.0

  private var isBossCall: Bool {
    conversation.challenge == .boss || conversation.challenge == .finalBoss
  }

  var body: some View {
    Section {
      VStack(spacing: 24) {
        HStack(alignment: .top, spacing: 24) {
          ForEach(stars, id: \.label) { star in
            VStack(spacing: 12) {
              Image(systemName: star.earned ? "star.fill" : "star")
                .font(.system(size: starSize * 0.8, weight: .light))
                .foregroundStyle(star.earned ? AnyShapeStyle(.success) : AnyShapeStyle(.faint))
                .frame(width: starSize, height: starSize)
                .settles()
                .environment(\.celebrates, star.earned)
              Text(star.label)
                .typeStyle(.body)
                .foregroundStyle(.mutedForeground)
                .multilineTextAlignment(.center)
            }
            .frame(width: 96)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(
              Text(
                star.earned
                  ? LocalizedStringResource(
                    "\(star.label), earned", table: "Voice",
                    comment:
                      "Spoken for one of a call's three stars: what earns it, and it was earned")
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

        VStack(spacing: 6) {
          if isBossCall {
            Text(
              result.passed
                ? LocalizedStringResource(
                  "Challenge passed", table: "Voice", comment: "A checkpoint call passed")
                : LocalizedStringResource(
                  "Not this time", table: "Voice", comment: "A checkpoint call not passed")
            )
            .typeStyle(.section)
            .accessibilityAddTraits(.isHeader)
            Text(conversation.title)
              .foregroundStyle(.mutedForeground)
          } else {
            Text(conversation.title)
              .typeStyle(.section)
              .accessibilityAddTraits(.isHeader)
            ConversationTitle(conversation: conversation).text
              .foregroundStyle(.mutedForeground)
          }
        }
        .multilineTextAlignment(.center)

        if isBossCall, !result.passed, !conversation.locked {
          Label {
            Text(
              "Rematch next time you study", tableName: "Voice",
              comment: "A checkpoint call that didn't pass")
          } icon: {
            Image(systemName: "arrow.counterclockwise")
              .foregroundStyle(.mutedForeground)
          }
        }
      }
      .frame(maxWidth: .infinity)
      .padding(.vertical, 8)
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)
    }
  }

  /// A star for finishing, one for getting every goal across and one without Help.
  private var stars: [(earned: Bool, label: String)] {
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

private struct CallFeedbackSections: View {
  let conversation: LanguageConversation
  let feedback: Components.Schemas.LanguageCallFeedback

  var body: some View {
    let language = conversation.targetLanguage
    let met = conversation.objectives.filter(\.met)
    let missed = conversation.objectives.filter { !$0.met }

    if !met.isEmpty || !feedback.wentWell.isEmpty {
      Section {
        ForEach(met, id: \.label) { objective in
          goal(objective.label, met: true, language: language)
        }

        ForEach(feedback.wentWell, id: \.self) { phrase in
          Text("“\(phrase)”", tableName: "Voice", comment: "A phrase the learner said well, quoted")
            .typeWeight(.medium)
            .typesettingLanguage(.init(identifier: language))
        }
      } header: {
        SectionTitle(
          Text("What went well", tableName: "Voice", comment: "A call result's first part"))
      }
    }

    if feedback.improve != nil || !missed.isEmpty || !feedback.pronunciation.isEmpty {
      Section {
        if let improve = feedback.improve {
          VStack(alignment: .leading, spacing: 8) {
            LabeledContent {
              Text(improve.said).typesettingLanguage(.init(identifier: language))
            } label: {
              Text(
                "You said", tableName: "Voice",
                comment: "[correction-label] What the learner said in the call")
            }

            HStack {
              LabeledContent {
                Text(improve.better)
                  .typeWeight(.medium)
                  .typesettingLanguage(.init(identifier: language))
              } label: {
                Text("Better", tableName: "Voice", comment: "A better way to say it")
              }

              Spacer()

              SpeakButton(sound: .text(improve.better, language: language, personal: true))
            }

            Text(improve.why)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
          .labeledContentStyle(.vertical)
        }

        ForEach(missed, id: \.label) { objective in
          goal(objective.label, met: false, language: language)
        }

        ForEach(feedback.pronunciation, id: \.word) { item in
          HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 2) {
              Text(item.word)
                .typeWeight(.medium)
                .typesettingLanguage(.init(identifier: language))
              Text(item.respelling)
                .typeStyle(.data)
                .foregroundStyle(.mutedForeground)
              Text(item.tip)
                .typeStyle(.note)
                .foregroundStyle(.mutedForeground)
            }

            Spacer()

            SpeakButton(sound: .text(item.word, language: language))
          }
        }
      } header: {
        SectionTitle(Text("To improve", tableName: "Voice", comment: "A call result's second part"))
      }
    }
  }

  private func goal(_ label: String, met: Bool, language: String) -> some View {
    Label {
      Text(label).typesettingLanguage(.init(identifier: language))
    } icon: {
      Image(systemName: met ? "checkmark.circle.fill" : "circle")
        .foregroundStyle(met ? .success : .faint)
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

extension LabeledContentStyle where Self == VerticalLabeledContentStyle {
  fileprivate static var vertical: VerticalLabeledContentStyle { VerticalLabeledContentStyle() }
}

private struct VerticalLabeledContentStyle: LabeledContentStyle {
  func makeBody(configuration: Configuration) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      configuration.label
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)
      configuration.content
    }
  }
}
