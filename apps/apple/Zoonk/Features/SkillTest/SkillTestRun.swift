import SwiftUI

extension SkillSitting {
  var deadline: Date? { dueAt.map { Date.now.addingTimeInterval($0.timeIntervalSince(now)) } }

  var progress: TaskSegments {
    let parts = target.isLanguage ? total + 2 : total
    let done = answered + (stage == .speaking ? 1 : 0)
    var bar = TestQuestionTop(
      title: "", answered: done, total: parts, hasFixedLength: true,
      groups: target.isLanguage ? [total, 1, 1] : []
    ).segments
    if target.isLanguage {
      bar = TaskSegments(
        segments: bar.segments, groups: bar.groups,
        label: Text("Part \(min(done + 1,parts)) of \(parts)", tableName: "SkillTest"))
    }
    return bar
  }
}

/// What reached the server too late to count.
private enum LostPart { case answer, text }

struct SkillTestRun: View {
  @Environment(SkillTestStore.self) private var store
  @Environment(AppRouter.self) private var router
  @Environment(\.scenePhase) private var scene
  @State private var test: SkillSitting
  @State private var deadline: Date?
  @State private var request = VisitRequest<SkillSent>()
  @State private var saving = VisitRequest<SkillSent>()
  @State private var failure: SkillAction?
  @State private var failureCount = 0
  @State private var lost: LostPart?
  @State private var draft: PracticeAnswer?
  @State private var text: String
  @State private var textFailed = false
  /// Words the phone counted and the server didn't, once it refused a text as too short.
  @State private var overcount = 0
  @State private var shown = Date.now
  @State private var overtime = false
  @State private var sendingPass = false
  @State private var leaving = false
  @State private var checking = false
  @State private var talking = false
  @State private var silent = false
  @State private var unheard = false
  @State private var report: FeedbackContext?
  let initial: SkillSitting

  init(initial: SkillSitting) {
    self.initial = initial
    _test = State(initialValue: initial)
    _deadline = State(initialValue: initial.deadline)
    _text = State(initialValue: initial.unsentText ?? initial.writing?.text ?? "")
    if initial.stage == .finish, initial.unsentText?.pageWords.isEmpty == false {
      _lost = State(initialValue: .text)
    }
  }

  private var stopped: Bool { test.stage == .paused }
  private var over: Bool { overtime || test.stage == .finish }
  private var asking: Bool { !checking && !over && test.result == nil }
  private var locked: Bool { request.isRunning || failure != nil }
  private var expired: Bool { (deadline?.timeIntervalSinceNow ?? 1) <= 0 }
  /// Words no save took yet: nothing is graded, or called saved, before they go.
  private var owed: String? {
    lost == .text ? nil : test.unsentText.flatMap { $0.pageWords.isEmpty ? nil : $0 }
  }
  private var item: String? { test.next?.value1.itemId }
  private var feedback: FeedbackContext {
    item.map { FeedbackContext(contentID: $0, contentKind: .item, screen: "skill-test") }
      ?? FeedbackContext(screen: "skill-test")
  }

  var body: some View {
    content
      .toolbar {
        if !talking {
          ToolbarItem(placement: .cancellationAction) {
            PracticeCloseButton {
              if asking { leaving = true } else { router.dismissTask() }
            }
          }
        }
        if !talking && !stopped && (asking || over) {
          ToolbarItem(placement: .principal) {
            if let deadline { MockClock(deadline: deadline) }
          }
          if item != nil || test.stage == .writing {
            ToolbarItem(placement: .primaryAction) {
              ReportProblemMenu(label: Text("Question options", tableName: "Practice")) {
                report = feedback
              }
            }
          }
        }
      }
      .reportProblemSheet($report)
      .taskProgressBar(!talking && !stopped && (asking || over) ? test.progress : nil)
      .alert(Text("Leave the test?", tableName: "SkillTest"), isPresented: $leaving) {
        Button(role: .cancel) {
        } label: {
          Text("Keep going", tableName: "SkillTest")
        }
        Button(role: .destructive) {
          router.dismissTask()
        } label: {
          Text("Leave", tableName: "Practice")
        }
      } message: {
        if stopped {
          Text("Your time is stopped. Come back any time to finish it.", tableName: "SkillTest")
        } else {
          Text(
            "The clock keeps running. Come back before it ends to go on.", tableName: "SkillTest")
        }
      }
      .task(id: asking && !talking && !locked ? deadline : nil) {
        guard asking, !talking, !locked, let deadline else { return }
        try? await Task.sleep(for: .seconds(max(0, deadline.timeIntervalSinceNow)))
        guard !Task.isCancelled, !talking, !locked else { return }
        if let answer = draft?.complete, let item {
          answerWith(answer, item: item)
        } else if test.stage == .writing, !text.pageWords.isEmpty {
          send(.text(text, done: true))
        } else if test.stage == .speaking, unheard {
          send(.talk)
        } else {
          overtime = true
        }
      }
      .task(id: over && !locked) {
        if over, !locked, test.result == nil, let owed { send(.text(owed, done: true)) }
      }
      .task(id: test.stage == .writing ? text : nil) {
        guard test.stage == .writing, text != test.writing?.text else { return }
        try? await Task.sleep(for: .milliseconds(1500))
        if !Task.isCancelled { saveText() }
      }
      .onChange(of: DeviceConnection.shared.online) { _, online in
        guard online else { return }
        if owesLastWords { goOn() } else { saveText() }
      }
      .onChange(of: scene) { _, phase in
        if phase == .active, !talking, !checking, test.result == nil { goOn() }
        if phase == .background { saveText() }
      }
      .onVisitEnd {
        if test.stage == .writing, !request.isRunning, let unsent = test.unsentText {
          let id = test.id
          Task { _ = await store.send(.text(unsent, done: false), id: id) }
        }
        saving.leave()
        request.leave()
      }
  }

  @ViewBuilder private var content: some View {
    if let result = test.result?.value1 {
      SkillTestEnd(test: test, result: result).lonePage()
    } else if checking {
      VStack(alignment: .leading, spacing: 24) {
        Text("Checking your writing and speaking", tableName: "SkillTest").typeStyle(.pageTitle)
        if failure == nil { ProgressView().frame(maxWidth: .infinity) }
      }.taskColumn().frame(maxHeight: .infinity, alignment: .top)
        .bottomBar { retry }
        .lonePage()
    } else if over || stopped {
      pauseOrFinish.lonePage()
    } else if let next = test.next?.value1, next.format != .unrecognized,
      let question = try? PracticeJSON.recode(next, as: PracticeQuestion.self)
    {
      questionPage(question)
    } else if let writing = test.writing {
      writingPage(writing).lonePage()
    } else if let conversation = test.conversation?.value1 {
      SkillTestTalk(
        conversation: conversation, talking: $talking, silent: $silent, unheard: $unheard
      ) { live in
        send(live ? .talk : .read)
      }.disabled(request.isRunning).lonePage()
    } else {
      BrandPageFailure { send(.read) }
    }
  }

  private var pauseOrFinish: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 20) {
        if stopped {
          VStack(alignment: .leading, spacing: 8) {
            SkillTestHeading(target: test.target, title: test.title)
            Text("We had a problem, so your time stopped.", tableName: "SkillTest").foregroundStyle(
              .mutedForeground)
          }
          VStack(alignment: .leading, spacing: 8) {
            BigQuantity(
              testMinutes(Int(ceil(Double(test.secondsLeft ?? 0) / 60))), style: .poster(72))
            Text("time left", tableName: "Mock").foregroundStyle(.mutedForeground)
          }
        } else {
          if overtime || (deadline?.timeIntervalSinceNow ?? 1) <= 0 {
            Text("Time’s up", tableName: "SkillTest").typeStyle(.pageTitle)
          } else {
            Text("That’s everything", tableName: "SkillTest").typeStyle(.pageTitle)
          }
          // Opened once the time was up, all it knows is what this phone never sent.
          if lost != nil || (owed == nil && initial.stage != .finish) {
            savedLine.foregroundStyle(.mutedForeground)
          }
        }
      }.taskColumn(alignment: .leading)
    }
    .bottomBar {
      retry
      PracticeMainButton(
        title: stopped
          ? LocalizedStringResource("Go on", table: "SkillTest")
          : LocalizedStringResource("See result", table: "SkillTest"), isBusy: request.isRunning,
        isDisabled: failure != nil
      ) {
        send(stopped ? .resume : .finish)
      }
    }
  }

  private var savedLine: Text {
    switch lost {
    case .answer:
      Text(
        "Your last answer wasn’t saved.", tableName: "SkillTest",
        comment: "Under “Time’s up”: the last answer in a test arrived after its time ended.")
    case .text:
      Text(
        "Your last changes weren’t saved.", tableName: "SkillTest",
        comment:
          "Under “Time’s up”: the last words somebody wrote in a test's text arrived after its time ended. What they wrote before that is saved."
      )
    case nil: Text("Your answers are saved.", tableName: "SkillTest")
    }
  }

  private func questionPage(_ question: PracticeQuestion) -> some View {
    let asked = PracticeQuestionView(
      question: question, labels: .trueFalse, isLocked: locked,
      askedIn: "\(test.id):\(question.itemId)", draft: $draft)
    let last = !test.target.isLanguage && test.answered + 1 == test.total
    return PracticeTaskLayout(reading: question.reading) {
      asked.stimulus
    } response: {
      asked.response
    } actions: {
      retry
      PracticeActionRow {
        QuestionDontKnowButton(
          title: LocalizedStringResource("I don’t know yet", table: "Practice"),
          isBusy: request.isRunning && sendingPass, isDisabled: locked
        ) {
          sendingPass = true
          answerWith(.dontKnow, item: question.itemId)
        }.practiceFocus(.notSure)
        PracticeMainButton(
          title: last
            ? LocalizedStringResource(
              "Finish", table: "Practice",
              comment: "[finish-button] Sends a test's answers to be graded.")
            : LocalizedStringResource(
              "Next", table: "Practice",
              comment: "[navigation-action] Moves to a test's next question."),
          isBusy: request.isRunning && !sendingPass, isDisabled: locked || draft?.complete == nil
        ) {
          if let answer = draft?.complete { answerWith(answer, item: question.itemId) }
        }.practiceFocus(.check)
      }
    }.id(question.itemId).trackQuestionTime($shown)
      .practiceFlow(failure == nil ? .answer : .retry, question: question)
  }

  @State private var focused = false
  @Environment(\.keyboardFillsWindow) private var keyboardFillsWindow
  @Environment(\.barKeepsOnlyMain) private var barKeepsOnlyMain

  private func writingPage(_ writing: Components.Schemas.SkillTestWriting) -> some View {
    let count = max(0, WordCount.count(text) - overcount)
    // Over a keyboard that fills the window, the prompt above the box would leave it no line to
    // write on.
    let layout =
      keyboardFillsWindow
      ? AnyLayout(HStackLayout(alignment: .top, spacing: 16))
      : AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
    return layout {
      ScrollsPast {
        Text(verbatim: writing.prompt)
          .typeStyle(keyboardFillsWindow ? .reading : .question)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
      .layoutPriority(keyboardFillsWindow ? 0 : 1)
      VStack(alignment: .leading, spacing: 12) {
        FittedTextInput(
          text: Binding(
            get: { text },
            set: { value in
              text = value
              test.storeText(value)
            }), limit: 4000, axis: .vertical
        ) { text, selection in
          ScrollingTextField(text: text, selection: selection, isFocused: $focused, style: .writing)
            .disabled(locked).autocorrectionDisabled()
            .accessibilityLabel(Text("Your answer", tableName: "Essay"))
        }.fieldBorder(isFocused: focused, holdsFocus: true).frame(
          minHeight: 64, maxHeight: .infinity)
        Group {
          if count >= writing.words {
            Text("\(count) words", tableName: "Essay", comment: "An answer's word count")
          } else {
            FactSegments(
              [
                String(
                  localized: "\(count) of at least \(writing.words) words", table: "SkillTest",
                  comment:
                    "Under a text somebody writes in a test: how many words it has so far, and the fewest it needs."
                ),
                // At the largest text sizes its line would push the page under the keyboard.
                test.target.isLanguage && !barKeepsOnlyMain ? test.target.name(nil) : nil,
              ].compactMap(\.self))
          }
        }.typeStyle(.data).foregroundStyle(.mutedForeground)
      }
    }.taskColumn().bottomBar(note: textKept, inTaskColumn: true) {
      if failure != nil { retry }
      PracticeMainButton(
        title: LocalizedStringResource(
          "Next", table: "Practice", comment: "[navigation-action] Moves to a test's next question."
        ), isBusy: request.isRunning, isDisabled: locked || count < writing.words
      ) {
        send(.text(text, done: true))
      }
    }
  }

  @ViewBuilder private var retry: some View {
    if let failure {
      PracticeSaveError(
        failures: failureCount, onReport: { report = feedback }, retry: { send(failure) })
    } else if !DeviceConnection.shared.online || textFailed {
      Group {
        if test.stage == .writing {
          Text("Your text is kept on this device.", tableName: "SkillTest")
        } else {
          Text("Connection lost", tableName: "SkillTest")
        }
      }.frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  /// A note rather than a line of the bar, which is away while the keyboard fills the window.
  private var textKept: BarNote? {
    guard failure == nil, !DeviceConnection.shared.online || textFailed else { return nil }
    return BarNote(
      LocalizedStringResource("Your text is kept on this device.", table: "SkillTest"),
      tone: .status)
  }

  private func answerWith(_ answer: PracticeAnswer, item: String) {
    send(.answer(item, answer, max(0, Int(Date.now.timeIntervalSince(shown) * 1000))))
  }

  private var owesLastWords: Bool {
    if case .text(_, done: true) = failure { true } else { expired && owed != nil }
  }

  /// Back in the app or online: what's owed goes first, since a read would only say the time is up.
  private func goOn() {
    if case .text(_, done: true) = failure, let failure {
      send(failure)
    } else if !locked {
      if expired, let owed {
        send(.text(owed, done: true))
      } else if !expired || !asking {
        send(.read)
      }
    }
  }

  private func saveText() {
    guard !locked, test.stage == .writing, let unsent = test.unsentText else { return }
    saving.run {
      await store.send(.text(unsent, done: false), id: test.id)
    } then: { sent in
      textFailed = sent == nil
      if let sent {
        if sent.isSaved { test.forgetText(unsent) }
        apply(sent.sitting)
      }
    }
  }

  private func apply(_ next: SkillSitting) {
    if next.dueAt != test.dueAt {
      deadline = next.deadline
      overtime = false
    }
    if item != next.next?.value1.itemId {
      draft = nil
      shown = .now
      sendingPass = false
    }
    if let writing = next.writing { text = next.unsentText ?? writing.text }
    if next.result != nil, let unsent = next.unsentText { next.forgetText(unsent) }
    test = next
  }

  private func fail(_ action: SkillAction) {
    failureCount += 1
    failure = action
  }

  private func send(_ action: SkillAction) {
    guard !request.isRunning else { return }
    failure = nil
    saving.leave()
    if case .talk = action { checking = true }
    if case .finish = action { checking = test.target.isLanguage }
    let id = test.id
    let expired = expired
    if case .talk = action { unheard = false }
    request.run {
      await store.send(action, id: id)
    } then: { sent in
      guard let sent else {
        if case .read = action { return }
        fail(action)
        return
      }
      let next = sent.sitting
      // The server's clock hadn't ended yet, so it still counts the words.
      if case .text(_, done: true) = action, expired, next.stage == .writing {
        fail(action)
        return
      }
      failureCount = 0
      if case .text(let words, _) = action {
        textFailed = false
        if next.stage == .writing, let needed = next.writing?.words {
          overcount = max(0, WordCount.count(words) - needed + 1)
        } else if sent.isSaved {
          test.forgetText(words)
        }
      }
      if !sent.isSaved {
        switch action {
        case .answer where next.stage == .finish: lost = .answer
        case .text where next.stage == .finish || next.stage == .speaking: lost = .text
        default: break
        }
      }
      apply(next)
      checking = false
      switch action {
      case .answer where sent.isSaved && next.stage == .finish && !expired: send(.finish)
      case .talk:
        silent = next.stage == .speaking
        if next.stage == .finish { send(.finish) }
      case .answer, .text: overtime = expired && !stopped
      case .finish where next.stage == .finish: failure = .finish
      default: break
      }
    }
  }
}

extension SkillSitting {
  fileprivate var draftKey: String { "skillTest.unsent.\(id)" }
  fileprivate var unsentText: String? { UserDefaults.standard.string(forKey: draftKey) }
  fileprivate func storeText(_ text: String) { UserDefaults.standard.set(text, forKey: draftKey) }
  fileprivate func forgetText(_ text: String) {
    if unsentText == text { UserDefaults.standard.removeObject(forKey: draftKey) }
  }
}
