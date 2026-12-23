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
          taskHeader(task)
            .modifier(RowSeparators(hidden: isOpen ? .bottom : []))
        }
        .disclosureGroupStyle(.foldUnderLabel)
      }
    } header: {
      SectionTitle(
        title
          ?? Text(
            "Speaking", tableName: "Voice",
            comment: "Title of an exam’s speaking paper, on the exam page, beside the paper’s name")
      ) {
        Text(paper.title)
      }
    } footer: {
      SectionFooter {
        if let source = URL(string: paper.source) {
          Link(destination: source) {
            Text("Official format", tableName: "Voice")
              .softLink()
          }
        }
      }
    }
  }

  /// Whom the AI plays; nothing for a role this version doesn't know.
  static func role(_ role: Components.Schemas.SpeakingPaperTask.RolePayload) -> Text? {
    switch role {
    case .partner: Text("With another candidate (AI)", tableName: "Voice")
    case .examiner: Text("With an examiner (AI)", tableName: "Voice")
    case .unrecognized: nil
    }
  }

  private func taskHeader(_ task: Components.Schemas.SpeakingPaperTask) -> some View {
    let asks = speakingTaskActivity(task.activity, officialName: task.name)
    return ListRow(asks, description: Self.role(task.role), stackedLeadingSpacing: 8) {
      RowSymbol(task.role == .partner ? "person.2" : "person.badge.clock")
    } trailing: {
      Text(speakingTaskMinutes(min: task.minutes.min, max: task.minutes.max))
        .typeStyle(.note)
    }
  }

  private func taskDetails(_ task: Components.Schemas.SpeakingPaperTask) -> some View {
    let showsStart = !pausedAtHub && paper.access != .callsPaused
    return VStack(alignment: .leading, spacing: 12) {
      if task.prepMinutes > 0 {
        taskFact(preparation(task), symbol: "timer")
      }
      if let last = task.lastTry, last.rated == 0 || paper.level != .unrecognized {
        taskFact(lastTryText(last, level: paper.level.rawValue), symbol: "clock.arrow.circlepath")
      }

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
  }

  private func taskFact(_ text: String, symbol: String) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Image(systemName: symbol)
        .accessibilityHidden(true)
      Text(text)
        .fixedSize(horizontal: false, vertical: true)
    }
    .typeStyle(.note)
  }

  private func preparation(_ task: Components.Schemas.SpeakingPaperTask) -> String {
    if let shared = task.prepShared {
      let time = ExamPrepTimer.duration(minutes: shared.minutes)
      let tasks = shared.tasks.map { String($0) }.formatted(.list(type: .and).locale(.appLanguage))
      return String(
        localized: "\(time) to prepare tasks \(tasks)", table: "Voice",
        comment:
          "Shared preparation time, then the numbers of the tasks it covers."
      )
    }

    return String(
      localized: "\(ExamPrepTimer.duration(minutes: task.prepMinutes)) to prepare",
      table: "Voice",
      comment: "Time the learner gets to prepare before answering a speaking exam task.")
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
          "It’s the same for everyone right now. Try again later.", tableName: "Voice",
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
