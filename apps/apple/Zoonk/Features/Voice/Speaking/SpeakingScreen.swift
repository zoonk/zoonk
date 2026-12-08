import SwiftUI

struct SpeakingScreen: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(LearnerSummaryStore.self) private var summary

  var body: some View {
    Group {
      if let goalId = summary.summary.value?.activeGoalID {
        SpeakingPaperView(goalId: goalId, paper: voice.speakingPaper(goalId: goalId))
      } else {
        StateMessage {
          Label {
            Text("Speaking practice", tableName: "Voice")
          } icon: {
            Image(systemName: "mic")
          }
        } description: {
          Text(
            "Calls in the language you're learning, at your level.", tableName: "Voice",
            comment: "What speaking practice is, without a goal")
        }
        .lonePage()
      }
    }
    .barTitleAfterHero(
      String(
        localized: "Speaking practice", table: "Voice"))
  }
}

private struct SpeakingPaperView: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(AppRouter.self) private var router
  @State private var startingTask: String?
  @State private var writingTask: String?
  @State private var start = VisitRequest<StartEnd>()
  /// The task a learner without a subscription tried to start: its buttons give way to the gate.
  @State private var gatedTask: String?

  let goalId: String
  let paper: Resource<Components.Schemas.SpeakingPaper>

  private enum StartEnd {
    case opened(String)
    case limit(HelpLimit)
    case failed
  }

  var body: some View {
    content
      .loads(paper)
      .onDisappear { start.leave() }
  }

  @ViewBuilder
  private var content: some View {
    switch paper.state {
    case .idle, .loading:
      ProgressView()
    case .empty, .failed(.notFound):
      // Main's: a goal with no speaking format has no such page.
      NotFoundView()
    case .failed:
      PageLoadFailure {
        Label {
          Text("Speaking practice didn't load", tableName: "Voice", comment: "Loading failed")
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } retry: {
        await paper.refresh()
      }
    case .loaded(let value):
      list(value)
    }
  }

  private func list(_ paper: Components.Schemas.SpeakingPaper) -> some View {
    PaneSplit(primaryShare: 0.55) {
      ZoonkList {
        exam(paper)
      }
    } secondary: {
      ZoonkList {
        tasks(paper)
      }
    } single: {
      ZoonkList {
        exam(paper)
        tasks(paper)
      }
    }
  }

  private func exam(_ paper: Components.Schemas.SpeakingPaper) -> some View {
    Section {
      PageHeader(
        paper.title,
        facts: [
          String(
            localized: "\(paper.tasks.count) tasks", table: "Voice", locale: .appLanguage,
            comment: "How many tasks a speaking exam paper has, before how long it takes"),
          String(
            localized:
              "\(speakingTaskMinutes(min: paper.minutes.min, max: paper.minutes.max)) in the exam",
            table: "Voice",
            comment: "How long a speaking exam paper takes in the real exam, after its task count"),
        ])
    }
  }

  /// Main's `NoticeCard` under the tasks' title, as the web's paper draws it.
  @ViewBuilder
  private func callsPaused(_ paper: Components.Schemas.SpeakingPaper) -> some View {
    if paper.access == .callsPaused {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        Image(systemName: "phone.down")
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)

        VStack(alignment: .leading, spacing: 2) {
          Text("Calls are paused", tableName: "Voice")
            .typeStyle(.rowTitle)
          Text(
            "It's the same for everyone right now. Try again later.", tableName: "Voice",
            comment:
              "Under the title \"Calls are paused\": the pause applies to every learner, not only this one."
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
      }
      .accessibilityElement(children: .combine)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(16)
      .panel()
      .layoutBlock(.card)
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)
    }
  }

  private func tasks(_ paper: Components.Schemas.SpeakingPaper) -> some View {
    Section {
      callsPaused(paper)

      ForEach(Array(paper.tasks.enumerated()), id: \.element.key) { index, task in
        let isOpen = router.speakingTask == task.key

        DisclosureGroup(
          isExpanded: Binding(
            get: { isOpen },
            set: { router.speakingTask = $0 ? task.key : nil })
        ) {
          taskDetails(task, paper: paper)
            .listRowSeparator(.hidden, edges: .top)
        } label: {
          taskHeader(task, index: index, paper: paper, isOpen: isOpen)
            .listRowSeparator(isOpen ? .hidden : .automatic, edges: .bottom)
        }
        .disclosureGroupStyle(.foldUnderLabel)
      }
    } header: {
      SectionTitle(Text("Tasks", tableName: "Voice"))
    } footer: {
      SectionFooter {
        VStack(alignment: .leading, spacing: 8) {
          if let source = URL(string: paper.source) {
            Link(destination: source) {
              Text(
                "Official format", tableName: "Voice"
              )
              .underline()
            }
          }
        }
      }
    }
  }

  private func taskHeader(
    _ task: Components.Schemas.SpeakingPaperTask, index: Int,
    paper: Components.Schemas.SpeakingPaper, isOpen: Bool
  ) -> some View {
    let asks = speakingTaskActivity(task.activity, officialName: task.name)
    let showsName = isOpen && asks != task.name

    return ListRow(
      asks,
      description: showsName
        ? Text(task.name).typesettingLanguage(.init(identifier: paper.language)) : nil,
      descriptionFacts: facts(task),
      alignment: showsName ? .firstTextBaseline : .center
    ) {
      Text(index + 1, format: .number)
        .typeStyle(.data)
        .capitalsLevel(.data, with: .rowTitle)
    } trailing: {
      EmptyView()
    }
  }

  private func taskDetails(
    _ task: Components.Schemas.SpeakingPaperTask, paper: Components.Schemas.SpeakingPaper
  ) -> some View {
    let locked = paper.access == .plusRequired
    // Tried while locked: a subscription that opens the paper takes the gate away.
    let isGated = gatedTask == task.key && locked
    let isWriting = start.isRunning && writingTask == task.key
    let showsStart = paper.access != .callsPaused && !isWriting && !isGated

    return VStack(alignment: .leading, spacing: 8) {
      if !task.criteria.isEmpty {
        Text(
          speakingRatedOn(
            task.criteria.map { speakingCriterionName($0.key, officialName: $0.name) })
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .layoutPart(.label)
      }

      if let lastTry = task.lastTry, lastTry.rated == 0 || paper.level != .unrecognized {
        Text(lastTryText(lastTry, level: paper.level.rawValue))
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }

      if isWriting {
        WritingWait(
          title: Text(
            "Writing your task", tableName: "Voice"
          ),
          hint: Text(
            "Your task opens as soon as its card is ready.", tableName: "Voice"))
      }

      if isGated {
        SubscribeGate(
          title: Text(
            "Speaking practice needs a subscription", tableName: "Voice")
        )
        .padding(.top, 4)
      }

      // The gate takes Start's place only; the last result stays one tap away.
      if showsStart || task.lastTry != nil {
        ButtonRow(spacing: 8) {
          if showsStart {
            BusyButton(isBusy: start.isRunning && startingTask == task.key, icon: .play) {
              if locked {
                gatedTask = task.key
              } else {
                startTask(task.key)
              }
            } label: {
              Text(
                "Start", tableName: "Voice", comment: "[start-button] Starts an exam speaking task")
            }
            .buttonStyle(.outline)
            .disabled(start.isRunning && startingTask != task.key)
          }

          if let lastTry = task.lastTry {
            Button {
              router.open(.conversation(conversationId: lastTry.conversationId))
            } label: {
              Text("Last result", tableName: "Voice")
            }
            .buttonStyle(.outline)
          }
        }
        .controlSize(.small)
        .padding(.top, 4)
      }

      // Only the open task starts, so a failure is said right under its button.
      switch start.outcome {
      case .limit(let limit):
        LimitNotice(limit: limit, kind: .callTime)
          .announcesAlert(limit.words(.callTime).said)
      case .failed:
        FailureLine(
          message: LocalizedStringResource(
            "The task didn't start. Try again in a moment.", table: "Voice")
        )
        .typeStyle(.body)
      case .opened, nil:
        EmptyView()
      }
    }
    .padding(.vertical, 4)
    .layoutRow(.listGroup)
    .layoutNest()
  }

  private func facts(_ task: Components.Schemas.SpeakingPaperTask) -> [String] {
    let role =
      task.role == .partner
      ? String(
        localized: "With another candidate (AI)", table: "Voice")
      : String(
        localized: "With an examiner (AI)", table: "Voice")

    var facts = [role, speakingTaskMinutes(min: task.minutes.min, max: task.minutes.max)]

    if task.prepMinutes > 0 {
      facts.append(
        String(
          localized:
            "\(ExamPrepTimer.duration(minutes: task.prepMinutes)) to prepare",
          table: "Voice",
          comment:
            "Time the learner gets to prepare before answering a speaking exam task."))
    }

    return facts
  }

  private func lastTryText(
    _ lastTry: Components.Schemas.SpeakingPaperTask.LastTryPayload, level: String
  ) -> String {
    if lastTry.rated == 0 {
      return String(
        localized: "Last try: no estimate", table: "Voice")
    }

    if lastTry.atLevel > 0 {
      return String(
        localized: "Last try: at \(level) on \(lastTry.atLevel) of \(lastTry.rated) criteria",
        table: "Voice", locale: .appLanguage)
    }

    return lastTry.nearLevel > 0
      ? String(
        localized: "Last try: near \(level) on \(lastTry.nearLevel) of \(lastTry.rated) criteria",
        table: "Voice",
        locale: .appLanguage)
      : String(
        localized: "Last try: below \(level)", table: "Voice")
  }

  /// Only on the learner's tap.
  private func startTask(_ task: String) {
    startingTask = task
    writingTask = nil

    start.run { [voice, goalId, paper] in
      switch await voice.startConversation(
        .LanguageConversationStartInputExamSpeaking(
          .init(goalId: goalId, kind: .examSpeaking, task: task)),
        whileWriting: { writingTask = task })
      {
      case .done(.done(let id)):
        return StartEnd.opened(id)
      case .done(.refused(let refusal)):
        switch CallReservation(refusal: refusal) {
        case .limit(let limit):
          return StartEnd.limit(limit)
        case .plusRequired:
          gatedTask = task
          // The server's answer is the access now, even if the read after it fails; a later read
          // (a subscription bought) replaces it.
          paper.update { paper in
            var locked = paper
            locked.access = .plusRequired
            return locked
          }
          await paper.refresh()
          return nil
        default:
          return StartEnd.failed
        }
      case .failed:
        return StartEnd.failed
      case .obsolete:
        return nil
      }
    } then: { [router] ended in
      if case .opened(let id) = ended {
        router.open(.conversation(conversationId: id))
      }
    }
  }
}

extension VoiceServices {
  /// Only on the learner's tap. `whileWriting` runs when its call must be written first: it starts
  /// once written.
  func startConversation(
    _ input: Components.Schemas.LanguageConversationStartInput,
    whileWriting: @escaping @MainActor () -> Void
  ) async -> MutationResult<Refusable<String>> {
    await cache.mutate { [liveCalls] identity in
      try await liveCalls.startOnceWritten(
        input, token: identity.bearerToken, whileWriting: whileWriting)
    }
  }

  /// Only on the learner's tap. Says so instead of waiting when the call isn't written.
  func startWrittenConversation(
    _ input: Components.Schemas.LanguageConversationStartInput
  ) async -> MutationResult<Written<Refusable<String>>> {
    await cache.mutate { [liveCalls] identity in
      try await liveCalls.start(input, token: identity.bearerToken)
    }
  }
}
