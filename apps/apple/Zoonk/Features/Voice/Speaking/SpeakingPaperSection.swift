import Observation
import SwiftUI

/// A speaking paper's task starts, kept above a pane split as `CallStart` is: folding iPhone Duo or
/// resizing an iPad recreates the panes, and the start under way, how it ended and the task it was
/// for stay with the screen. They're the visit's: `leave()` as the screen goes away.
@MainActor
@Observable
final class SpeakingPaperStart {
  enum Ended {
    case opened(String)
    case limit(HelpLimit)
    case failed
  }

  private let request = VisitRequest<Ended>()
  fileprivate private(set) var startingTask: String?
  fileprivate private(set) var writingTask: String?
  /// The task a learner without a subscription tried to start: its buttons give way to the gate.
  fileprivate var gatedTask: String?

  fileprivate var isRunning: Bool { request.isRunning }
  fileprivate var outcome: Ended? { request.outcome }

  /// Only on the learner's tap. `locked` runs when the server says the paper needs a subscription.
  fileprivate func start(
    _ task: String, goalId: String, voice: VoiceServices, router: AppRouter,
    locked: @escaping @MainActor () async -> Void
  ) {
    startingTask = task
    writingTask = nil

    request.run { [weak self] in
      switch await voice.startConversation(
        .LanguageConversationStartInputExamSpeaking(
          .init(goalId: goalId, kind: .examSpeaking, task: task)),
        whileWriting: { self?.writingTask = task })
      {
      case .done(.done(let id)):
        return Ended.opened(id)
      case .done(.refused(let refusal)):
        switch CallReservation(refusal: refusal) {
        case .limit(let limit):
          return Ended.limit(limit)
        case .plusRequired:
          self?.gatedTask = task
          await locked()
          return nil
        default:
          return Ended.failed
        }
      case .failed:
        return Ended.failed
      case .obsolete:
        return nil
      }
    } then: { ended in
      if case .opened(let id) = ended {
        router.open(.conversation(conversationId: id))
      }
    }
  }

  func leave() {
    request.leave()
  }
}

extension Components.Schemas.SpeakingPaper {
  /// The paper once the server refused a start for a subscription.
  func locked() -> Self {
    var paper = self
    paper.access = .plusRequired
    return paper
  }
}

/// Main's `SpeakingPaperSection`, for the speaking page and the exam page: the paper's tasks, each
/// opening to its criteria and its Start, with the card written on the learner's tap. A nil `title`
/// names it Speaking with the paper's title beside it. `locked` records the server's refusal for a
/// subscription in the read the paper came from.
struct SpeakingPaperSection: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(AppRouter.self) private var router

  let paper: Components.Schemas.SpeakingPaper
  let goalId: String
  let start: SpeakingPaperStart
  var title: Text?
  let locked: @MainActor () async -> Void

  var body: some View {
    Section {
      callsPaused

      ForEach(Array(paper.tasks.enumerated()), id: \.element.key) { index, task in
        let isOpen = router.speakingTask == task.key

        DisclosureGroup(
          isExpanded: Binding(
            get: { isOpen },
            set: { router.speakingTask = $0 ? task.key : nil })
        ) {
          taskDetails(task)
            .listRowSeparator(.hidden, edges: .top)
        } label: {
          taskHeader(task, index: index, isOpen: isOpen)
            .listRowSeparator(isOpen ? .hidden : .automatic, edges: .bottom)
        }
        .disclosureGroupStyle(.foldUnderLabel)
      }
    } header: {
      if let title {
        SectionTitle(title)
      } else {
        SectionTitle(
          Text(
            "Speaking", tableName: "Voice",
            comment: "Title of an exam's speaking paper, on the exam page, beside the paper's name")
        ) {
          Text(paper.title)
        }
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

  /// Main's `NoticeCard` under the tasks' title, as the web's paper draws it.
  @ViewBuilder
  private var callsPaused: some View {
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

  private func taskHeader(
    _ task: Components.Schemas.SpeakingPaperTask, index: Int, isOpen: Bool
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
      Text(index + 1, format: .number)
        .typeStyle(.data)
        .capitalsLevel(.data, with: .rowTitle)
    } trailing: {
      EmptyView()
    }
  }

  private func taskDetails(_ task: Components.Schemas.SpeakingPaperTask) -> some View {
    let locked = paper.access == .plusRequired
    // Tried while locked: a subscription that opens the paper takes the gate away.
    let isGated = start.gatedTask == task.key && locked
    let isWriting = start.isRunning && start.writingTask == task.key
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
            BusyButton(isBusy: start.isRunning && start.startingTask == task.key, icon: .play) {
              if locked {
                start.gatedTask = task.key
              } else {
                start.start(
                  task.key, goalId: goalId, voice: voice, router: router, locked: self.locked)
              }
            } label: {
              Text(
                "Start", tableName: "Voice", comment: "[start-button] Starts an exam speaking task")
            }
            .buttonStyle(.outline)
            .disabled(start.isRunning && start.startingTask != task.key)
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
}
