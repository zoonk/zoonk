import SwiftUI

/// Swiping it away is off while it runs: ✕ leaves once the answers are saved, and the clock keeps
/// running, as in the exam.
struct MockScreen: View {
  @Environment(ExamStore.self) private var exam
  @State private var run: MockRun?

  let blockId: String
  var sessionId: String? = nil

  var body: some View {
    NavigationStack {
      if let run {
        MockStage(run: run, sessionId: sessionId)
          .loads(run.mock, refreshable: false)
      }
    }
    .interactiveDismissDisabled()
    .onAppear {
      run = run ?? MockRun(store: exam, blockId: blockId)
    }
  }
}

private struct MockStage: View {
  @Environment(AppRouter.self) private var router
  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var scenePhase
  @Bindable var run: MockRun
  let sessionId: String?
  /// A result opened again shows its day moment still; one finished here, or still settling when
  /// opened, celebrates what it earned once that's in.
  @State private var finishedHere = false
  @State private var closing = VisitRequest<Void>()

  var body: some View {
    content
      .navigationBarTitleDisplayMode(.inline)
      .taskClose {
        Button(role: .close) {
          closing.run {
            await run.prepareToLeave()
          } then: { _ in
            dismiss()
          }
        }
        .disabled(run.pending || closing.isRunning)
        .leavesOnEscape()
      }
      .onChange(of: run.view, initial: true) {
        if let view = run.view {
          run.adopt(view)
        }
      }
      .onChange(of: run.view?.status) { previous, status in
        if previous != nil, previous != .finished, status == .finished {
          finishedHere = true
        }
      }
      .onChange(of: run.view?.isSettling, initial: true) { _, settling in
        if settling == true {
          finishedHere = true
        }
      }
      .task(
        id: scenePhase == .active
          && (run.view?.gradingEssays == true || run.view?.isSettling == true)
      ) {
        if scenePhase == .active { await run.follow() }
      }
      .onChange(of: scenePhase) { _, phase in
        if phase == .active {
          run.queue.retryNow()
        }
      }
      .onDisappear {
        closing.leave()
        run.stop()
      }
  }

  @ViewBuilder
  private var content: some View {
    switch run.mock.state {
    case .idle, .loading:
      PageLoading()
        .navigationTitle(untitledMock)
    case .empty, .failed(.notFound):
      NotFoundView()
        .navigationTitle(untitledMock)
    case .failed:
      PageLoadFailure {
        Label {
          Text("The mock exam didn’t load", tableName: "Mock", comment: "Loading a mock failed")
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } retry: {
        await run.mock.refresh()
      }
      .navigationTitle(untitledMock)
    case .loaded(let view):
      stage(view)
    }
  }

  private var untitledMock: Text {
    Text("Mock exam", tableName: "Mock", comment: "Names a mock exam's screen until it loads")
  }

  @ViewBuilder
  private func stage(_ view: MockView) -> some View {
    if view.status == .ready {
      // Before it starts, its challenge introduces it and starts it.
      PageLoading()
        .task {
          guard let planItemId = view.planItemId else { return }
          router.dismissTask()
          router.open(.challenge(planItemId: planItemId, sessionId: sessionId ?? view.sessionId))
        }
        .navigationTitle(MockLabels.title(number: view.number))
    } else if view.status == .expired {
      MockExpiredView(view: view)
        .navigationTitle(MockLabels.title(number: view.number))
    } else if view.status == .handedIn {
      MockScorePendingView(run: run)
        .navigationTitle(MockLabels.title(number: view.number))
    } else if view.status == .finished {
      MockResultView(run: run, view: view)
        .environment(\.celebrates, finishedHere)
    } else if let until = view.breakUntil, view.current == nil {
      MockBreakView(run: run, view: view, until: until)
    } else if let current = view.current, run.timeUp {
      MockTimeUpView(run: run, view: view, current: current)
    } else if let current = view.current, current.kind == .speaking {
      MockSpeakingView(run: run, view: view, current: current)
    } else if let current = view.current {
      MockRunnerView(run: run, view: view, current: current)
    } else {
      MockHandInAgainView(run: run)
        .navigationTitle(MockLabels.title(number: view.number))
    }
  }
}

struct MockClock: View {
  let deadline: Date
  var pace: MockPaceReading?

  private var paceLine: String? {
    guard let pace else { return nil }

    return pace.speedUp
      ? String(
        localized: "speed up", table: "Mock",
        comment:
          "Under a mock exam's countdown, in place of \"time left\": the learner is answering too slowly to finish the section's questions in time and should answer faster. Lowercase, as short as the English."
      )
      : String(
        localized: "on time", table: "Mock",
        comment:
          "Under a mock exam's countdown, in place of \"time left\": at this speed the learner finishes the section's questions in time. Lowercase, as short as the English."
      )
  }

  var body: some View {
    VStack(spacing: 0) {
      PlanDate.countdown(to: deadline)
        .typeStyle(.body.weight(.semibold).monospaced())
      Group {
        if let paceLine {
          Text(verbatim: paceLine)
        } else {
          Text("time left", tableName: "Mock", comment: "Under the mock's clock")
        }
      }
      .typeStyle(pace?.speedUp == true ? .small.weight(.medium) : .small)
      .foregroundStyle(pace?.speedUp == true ? Color.warningText : .mutedForeground)
      .accessibilityHidden(true)
    }
    .accessibilityElement(children: .combine)
    .accessibilityLabel(
      paceLine.map {
        Text(verbatim: "\(String(localized: "Time left", table: "Mock")), \($0)")
      }
        ?? Text("Time left", tableName: "Mock", comment: "The mock's clock")
    )
    .announcesStatus(paceLine)
  }
}

extension MockRun {
  var barNote: BarNote? {
    Self.barNote(failed: failed, save: queue.status, slow: slow ? busy : nil) { [queue] in
      queue.retryNow()
    }
  }

  /// The one line over a mock step's buttons: an answer that didn't get through, then a step that
  /// didn't, then what the `slow` step is still doing. A step that timed out waiting on an answer
  /// that keeps failing is that one failure, so the answer's own note and its "Try again" stay.
  static func barNote(
    failed: Bool, save: MockDraftQueue.Status, slow: Step?, retry: @escaping () -> Void
  ) -> BarNote? {
    switch save {
    case .retrying, .resending:
      return BarNote(
        String(localized: "Your answer isn’t saved yet", table: "Essay"),
        tone: .waiting,
        action: BarNote.Action(
          label: Text("Try again", tableName: "Mock"), isBusy: save == .resending,
          perform: retry))
    case .saved, .saving, .refused:
      break
    }

    if failed && save != .refused {
      return BarNote(
        save == .saved
          ? String(
            localized: "That didn’t go through. Your answers are saved. Try again in a moment.",
            table: "Mock", comment: "A mock step failed; the answers are saved")
          : String(
            localized: "That didn’t go through. Try again in a moment.", table: "Mock",
            comment: "A mock step failed"))
    }

    if save == .refused {
      return BarNote(
        LocalizedStringResource(
          "An answer wasn’t saved.", table: "Mock",
          comment: "During a mock exam: one of the learner's answers couldn't be saved."))
    }

    return slow.map { BarNote(slowLine($0), tone: .status) }
  }

  /// Main's `useSlowLine`: what a step taking longer than usual is still doing.
  private static func slowLine(_ step: Step) -> String {
    switch step {
    case .submit:
      String(
        localized: "Still handing it in. This is taking longer than usual.", table: "Mock",
        comment: "A mock step is slow")
    case .finish:
      String(localized: "This is taking longer than usual.", table: "Mock")
    case .endBreak, .startSpeaking:
      String(localized: "Still starting. This is taking longer than usual.", table: "Mock")
    }
  }
}

/// A mock step's buttons; its note goes over the page with `barNote(run.barNote)`.
struct MockActionBar<Actions: View>: View {
  @ViewBuilder let actions: Actions

  var body: some View {
    AccessibilityStack(spacing: 12) {
      actions
    }
    .environment(\.mainActionFillsRow, true)
    .scenePadding(.horizontal)
    .padding(.top, 10)
    .barFootRoom(10)
  }
}

/// Main's `StepCard` on a mock's step: its mark, if it has one, then its title and line, at the top
/// of the page; the mock's name stays in the bar.
private struct MockStepCard: View {
  var systemImage: String?
  let title: Text
  var detail: Text?

  var body: some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 20) {
          if let systemImage {
            Image(systemName: systemImage)
              .typeStyle(.section)
              .foregroundStyle(.mutedForeground)
              .accessibilityHidden(true)
          }

          PageHeader(title, supporting: detail)
        }
        .listRowBackground(Color.clear)
      }
    }
  }
}

/// A clock never hands a section in: time closes the answers, and the learner hands them in.
private struct MockTimeUpView: View {
  let run: MockRun
  let view: MockView
  let current: MockCurrent

  var body: some View {
    MockStepCard(
      systemImage: "timer",
      title: Text("Time’s up", tableName: "Mock", comment: "A mock section's time ran out"),
      detail: run.queue.status == .saved
        ? Text(
          "Your answers are saved.", tableName: "Mock",
          comment: "Under time's up, once every answer is stored") : nil
    )
    .navigationTitle(MockLabels.title(number: view.number))
    .bottomBar(note: run.barNote) {
      BusyButton(isBusy: run.busy == .submit) {
        run.start { await run.submitSection() }
      } label: {
        if view.isLastSectionCurrent {
          Text("See result", tableName: "Mock", comment: "Hands in the mock's last section")
        } else {
          Text("Continue", tableName: "Mock", comment: "Hands in a section after its time")
        }
      }
      .buttonStyle(.mainAction)
      .disabled(run.pending(besides: .submit))
      .keyboardShortcut(.defaultAction)
    }
    .lonePage()
  }
}

/// Every section is done, but the hand-in didn't go through.
private struct MockHandInAgainView: View {
  let run: MockRun

  var body: some View {
    MockStepCard(
      title: Text("Mock exam handed in", tableName: "Mock", comment: "A mock waiting to be graded"),
      detail: Text(
        "Your answers are saved.", tableName: "Mock",
        comment: "Under a mock with no section left whose hand-in didn't go through")
    )
    .bottomBar(note: run.barNote) {
      BusyButton(isBusy: run.busy == .finish) {
        run.start { await run.finish() }
      } label: {
        Text("See result", tableName: "Mock", comment: "Grades a handed-in mock")
      }
      .buttonStyle(.mainAction)
      .disabled(run.pending(besides: .finish))
      .keyboardShortcut(.defaultAction)
    }
    .lonePage()
  }
}

/// The report while a typed answer is still graded: its score's place held, so it lands there.
struct MockScorePendingView: View {
  let run: MockRun

  var body: some View {
    ZoonkList {
      Section {
        MockReadoutPending(
          title: LocalizedStringResource(
            "Checking your answers", table: "Mock",
            comment:
              "Where a handed-in mock's score will show, while a typed answer is still being graded"
          )
        )
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
      }
    }
    .bottomBar(note: run.barNote) {
      Button {
      } label: {
        Text("Continue", tableName: "Mock", comment: "Goes on from a mock's report")
      }
      .buttonStyle(.mainAction)
      .disabled(true)
    }
    .lonePage()
  }
}

/// A mock taken any time whose time ran out while the learner was away isn't scored.
private struct MockExpiredView: View {
  @Environment(AppRouter.self) private var router
  let view: MockView

  var body: some View {
    MockStepCard(
      systemImage: "timer",
      title: Text(
        "Time ran out while you were away", tableName: "Mock", comment: "An abandoned mock"),
      detail: Text(
        "This one doesn’t count.",
        tableName: "Mock", comment: "Why an abandoned mock has no result")
    )
    .bottomBar {
      Button {
        if let planItemId = view.planItemId {
          router.dismissTask()
          router.open(.challenge(planItemId: planItemId, sessionId: view.sessionId))
        } else {
          router.open(.mockChooser)
        }
      } label: {
        Text("Take another", tableName: "Mock", comment: "Starts over after expiring")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
    .lonePage()
  }
}

private struct MockBreakView: View {
  let run: MockRun
  let view: MockView
  let until: Date

  var body: some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 8) {
          PlanDate.countdown(to: until)
            .typeStyle(.momentReadout)
            .accessibilityLabel(
              Text("Break time left", tableName: "Mock", comment: "The break's clock"))
          Text(
            "The next section starts on its own when the break ends.", tableName: "Mock",
            comment: "Under a mock's break clock"
          )
          .foregroundStyle(.mutedForeground)
        }
        .padding(.vertical, 4)
      }

      if let next = view.currentSection {
        Section {
          LabeledContent {
            Text(MockLabels.duration(minutes: next.minutes)).monospacedDigit()
          } label: {
            if let name = next.name {
              Text("Next: \(name)", tableName: "Mock", comment: "The section after the break")
            } else {
              Text("Next section", tableName: "Mock", comment: "The section after the break")
            }
            if let tools = next.tools {
              Text(tools)
            }
          }
        }
      }
    }
    .navigationTitle(Text("Break", tableName: "Mock", comment: "A break between mock sections"))
    .task(id: until) {
      // When the break ends, the server already started the next section: this shows it.
      let wait = until.timeIntervalSinceNow
      if wait > 0 {
        try? await Task.sleep(for: .seconds(wait))
      }
      guard !Task.isCancelled else { return }
      await run.endBreak()
    }
    .bottomBar(note: run.barNote) {
      BusyButton(isBusy: run.busy == .endBreak) {
        run.start { await run.endBreak() }
      } label: {
        Text("Start now", tableName: "Mock", comment: "Ends a mock's break early")
      }
      .buttonStyle(.mainAction)
      .disabled(run.pending(besides: .endBreak))
    }
    .lonePage()
  }
}

private struct MockSpeakingView: View {
  @State private var openTask: MockSpeaking.Task?
  @State private var confirmsHandIn = false
  let run: MockRun
  let view: MockView
  let current: MockCurrent

  private var left: Int {
    view.speaking?.tasks.filter { $0.status != .completed }.count ?? 0
  }

  var body: some View {
    ZoonkList {
      Section {
        if let speaking = view.speaking {
          ForEach(Array(speaking.tasks.enumerated()), id: \.element.id) { index, task in
            taskRow(task, number: index + 1)
          }
        } else if run.isWritingPaper {
          WritingWait(
            title: Text(
              "Writing your speaking paper", tableName: "Mock",
              comment: "A mock's speaking paper is being written"),
            hint: Text(
              "Your speaking paper opens as soon as it’s ready.", tableName: "Mock",
              comment: "A mock's speaking part opens by itself once its paper is written"))
        } else {
          Text(
            "Each task is a live call with an examiner, as in the exam: an AI stands in for the person.",
            tableName: "Mock")
        }
      } header: {
        SectionTitle(Text(view.currentSection?.name ?? view.speaking?.title ?? ""))
      } footer: {
        SectionFooter {
          if view.speaking != nil, left == 0 {
            Text(
              "Every task is done. Hand in this section to go on.", tableName: "Mock",
              comment: "Every mock speaking task is done")
          }
        }
      }
    }
    .navigationTitle(MockLabels.title(number: view.number))
    .toolbar {
      ToolbarItem(placement: .principal) { MockClock(deadline: current.deadline) }
    }
    .deadline(current.deadline, run: run)
    .fullScreenCover(item: $openTask) { task in
      ConversationScreen(conversationId: task.conversationId) {
        openTask = nil
      }
      .onDisappear { Task { await run.reload() } }
      .zoonkStyles()
    }
    .bottomBar(note: run.barNote) {
      if view.speaking == nil {
        if !run.isWritingPaper {
          BusyButton(isBusy: run.busy == .startSpeaking) {
            run.start { await run.startSpeaking() }
          } label: {
            Text("Start", tableName: "Mock", comment: "[start-button] Starts mock speaking")
          }
          .buttonStyle(.mainAction)
          .disabled(run.pending(besides: .startSpeaking))
        }
      } else {
        BusyButton(isBusy: run.busy == .submit) {
          confirmsHandIn = true
        } label: {
          handInLabel
        }
        .buttonStyle(left > 0 ? .outline : .mainAction)
        .disabled(run.pending(besides: .submit))
      }
    }
    .lonePage()
    .alert(handInTitle, isPresented: $confirmsHandIn) {
      Button(role: .cancel) {
      } label: {
        Text("Keep going", tableName: "Mock", comment: "Cancels handing in speaking")
      }
      Button(role: .destructive) {
        run.start { await run.submitSection() }
      } label: {
        Text("Hand in", tableName: "Mock", comment: "Confirms handing in")
      }
    } message: {
      if left > 0 {
        Text(
          "\(left) tasks aren’t done, so this paper gets no estimate. After this, you can’t do them in this mock.",
          tableName: "Mock", comment: "Handing in speaking with tasks left")
      } else {
        Text(
          "Every task is done. After this, you can’t do them again in this mock exam.",
          tableName: "Mock", comment: "Handing in speaking with every task done")
      }
    }
  }

  private func taskRow(_ task: MockSpeaking.Task, number: Int) -> some View {
    AccessibilityStack {
      VStack(alignment: .leading, spacing: 2) {
        Text(
          "Task \(number)\u{00A0}· \(speakingTaskMinutes(min: task.minutes.min, max: task.minutes.max))",
          tableName: "Mock", comment: "A speaking task's number and how long it lasts"
        )
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
        Text(speakingTaskActivity(task.activity ?? "", officialName: task.name))
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      if task.status == .completed {
        Label {
          Text(
            "Done", tableName: "Mock", comment: "[completion-status] A speaking task that's done")
        } icon: {
          StatusMark(status: .done)
        }
        .foregroundStyle(.mutedForeground)
      } else {
        Button {
          openTask = task
        } label: {
          Text("Start", tableName: "Mock", comment: "[start-button] Starts a speaking task's call")
        }
        .accessibilityLabel(
          Text(
            "Start task \(number)", tableName: "Mock",
            comment: "Spoken name of a speaking task's Start button, such as “Start task 2”")
        )
        .buttonStyle(
          view.speaking?.tasks.first(where: { $0.status != .completed })?.id == task.id
            ? .mainAction : .outline)
      }
    }
    // The Done label would otherwise start the row's separator under its title.
    .alignmentGuide(.listRowSeparatorLeading) { $0[.leading] }
  }

  private var handInLabel: Text {
    view.isLastSectionCurrent
      ? Text("Hand in", tableName: "Mock", comment: "Hands in the last section")
      : Text("Hand in section", tableName: "Mock", comment: "Hands in a section")
  }

  private var handInTitle: Text {
    view.isLastSectionCurrent
      ? Text("Hand in the mock exam?", tableName: "Mock", comment: "Confirms handing in a mock")
      : Text("Hand in this section?", tableName: "Mock", comment: "Confirms handing in a section")
  }
}

extension View {
  func deadline(_ deadline: Date, run: MockRun) -> some View {
    task(id: deadline) {
      let wait = deadline.timeIntervalSinceNow

      if wait > 0 {
        try? await Task.sleep(for: .seconds(wait))
      }

      guard !Task.isCancelled else { return }
      run.timeOutSection()
    }
  }
}
