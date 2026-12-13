import SwiftUI

extension Components.Schemas.SpeakingPaper {
  func hasOpenTask(_ key: String?) -> Bool {
    tasks.contains { $0.key == key }
  }
}

struct SpeakingPaperSection: View {
  @Environment(AppRouter.self) private var router

  let paper: Components.Schemas.SpeakingPaper
  let goalId: String
  var title: Text?
  var pausedAtHub = false

  var body: some View {
    Section {
      if !pausedAtHub, paper.access == .callsPaused, !paper.hasOpenTask(router.speakingTask) {
        CallsPaused()
      }

      ForEach(paper.tasks, id: \.key) { task in
        let isOpen = router.speakingTask == task.key

        DisclosureGroup(
          isExpanded: Binding(
            get: { isOpen },
            set: { router.speakingTask = $0 ? task.key : nil })
        ) {
          taskDetails(task)
            .listRowSeparator(.hidden, edges: .top)
        } label: {
          taskHeader(task, isOpen: isOpen)
            .listRowSeparator(isOpen ? .hidden : .automatic, edges: .bottom)
        }
        .disclosureGroupStyle(.foldUnderLabel)
      }
    } header: {
      SectionTitle(
        title
          ?? Text(
            "Speaking", tableName: "Voice",
            comment: "Title of an exam's speaking paper, on the exam page, beside the paper's name")
      ) {
        Text(paper.title)
      }
    } footer: {
      SectionFooter {
        if let source = URL(string: paper.source) {
          Link(destination: source) {
            Text("Official format", tableName: "Voice")
              .underline()
          }
        }
      }
    }
  }

  private func taskHeader(
    _ task: Components.Schemas.SpeakingPaperTask, isOpen: Bool
  ) -> some View {
    let asks = speakingTaskActivity(task.activity, officialName: task.name)
    let showsName = isOpen && asks != task.name
    // Main's: how the last try went shows on the row, open or not.
    let lastTry = task.lastTry.flatMap { lastTry in
      lastTry.rated == 0 || paper.level != .unrecognized
        ? Text(lastTryText(lastTry, level: paper.level.rawValue)) : nil
    }

    return ListRow(
      asks,
      description: showsName
        ? Text(task.name).typesettingLanguage(.init(identifier: paper.language)) : nil,
      descriptionFacts: facts(task), footnote: lastTry,
      alignment: showsName || lastTry != nil ? .firstTextBaseline : .center
    ) {
      RowSymbol(task.role == .partner ? "person.2" : "person.badge.clock")
    } trailing: {
      Text(speakingTaskMinutes(min: task.minutes.min, max: task.minutes.max))
        .typeStyle(.note)
    }
  }

  private func taskDetails(_ task: Components.Schemas.SpeakingPaperTask) -> some View {
    let showsStart = !pausedAtHub && paper.access != .callsPaused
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

      if !showsStart { CallsPaused() }
      if showsStart || task.lastTry != nil {
        ButtonRow(spacing: 8) {
          if showsStart {
            Button {
              router.open(.call(.examSpeaking(goalId: goalId, task: task.key)))
            } label: {
              Text(
                "Start", tableName: "Voice", comment: "[start-button] Starts an exam speaking task")
            }
            .buttonStyle(.outline)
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

    var facts = [role]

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
}

struct CallsPaused: View {
  var body: some View {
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
