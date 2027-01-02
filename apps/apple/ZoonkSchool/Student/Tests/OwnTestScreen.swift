import SwiftUI
import ZoonkSchoolsAPI

/// A student's test on their own device.
struct OwnTestPage: SchoolPage {
  let assignmentID: String

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .test }
  var screen: some View { OwnTestScreen(assignmentID: assignmentID) }
}

private struct OwnTestScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var run: SchoolTestRun?
  @State private var signing = SigningChoice()

  let assignmentID: String

  private var read: Resource<TestRead> { dependencies.student.test[assignmentID] }

  var body: some View {
    let test = read.value?.test

    Group {
      if let run, run.isOver {
        TestStop(
          assignmentID: assignmentID, state: run.hasLost ? .closed : .done, hasLost: run.hasLost,
          isHeard: isHeard, seesResults: test?.seesResults == true)
      } else if let run, let running = run.running {
        TakenTest(run: run, running: running, isHeard: isHeard, signing: signing, signed: signed)
      } else if let test, test.state != .open {
        TestStop(
          assignmentID: assignmentID, state: test.state, isHeard: isHeard,
          seesResults: test.seesResults)
      } else if let test, test.open == nil {
        StartTest(assignmentID: assignmentID, test: test, isHeard: isHeard)
      } else {
        StudyNotRead(read: read)
      }
    }
    // A test may have opened, closed or been handed in elsewhere since it was last read.
    .loads(read, refreshable: false)
    .task { await dependencies.student.restoreTest(assignmentID) }
    .task(id: read.revision) {
      guard let read = read.value else { return }
      signing.take(SignedPages(read.shown.signed?.value1)?.offer, dependencies.student)
      let run = run ?? newRun()
      self.run = run
      await run.take(read.test)
    }
    .onDisappear { run?.close() }
  }

  /// For a child who doesn't read yet: marks in place of words.
  private var isHeard: Bool { read.value?.shown.isHeard == true }

  private var signed: Set<String> {
    SignedPages(read.value?.shown.signed?.value1)?.questionIDs ?? []
  }

  private func newRun() -> SchoolTestRun {
    let (student, cache, id) = (dependencies.student, dependencies.cache, assignmentID)
    let owner = dependencies.sessions.authenticatedSession

    return SchoolTestRun(
      api: LiveOwnTestAPI(
        client: dependencies.client, cache: cache, owner: owner
      ),
      waiting: dependencies.waiting, kind: dependencies.testAnswers, clock: student.serverClock,
      keep: { student.keepTest(id, $0, left: $1, as: owner) },
      whenOver: { cache.invalidate(.ownWork) })
  }
}

/// What stands where the questions would be: before its time, after it, or once it's handed in.
private struct TestStop: View {
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolDependencies.self) private var dependencies

  let assignmentID: String
  let state: SchoolTest.State
  /// It ended before everything they said got there.
  var hasLost = false
  let isHeard: Bool
  let seesResults: Bool

  var body: some View {
    switch state {
    case .early:
      StudyStop(
        title: LocalizedStringResource("This test isn’t open yet", table: "Study"),
        symbol: "calendar"
      ) {
        ToToday(isHeard: isHeard)
      }
    case .closed, .open:
      StudyStop(
        title: LocalizedStringResource("This test has closed", table: "Study"), symbol: "lock",
        line: hasLost
          ? LocalizedStringResource("Your last answers couldn’t be saved.", table: "Study") : nil
      ) {
        ToToday(isHeard: isHeard)
      }
    case .done:
      StudyStop(
        title: LocalizedStringResource(
          "Handed in", table: "Study", comment: "A student finished their test."),
        symbol: "checkmark"
      ) {
        if seesResults {
          Button {
            let title = dependencies.student.test[assignmentID].value?.test.title ?? ""
            router.open(TestResultPage(assignmentID: assignmentID, title: title))
          } label: {
            Text(
              "See how it went", tableName: "Study",
              comment: "[own-test] Opens a student's own results in a test.")
          }
          .buttonStyle(.mainAction)
        } else {
          ToToday(isHeard: isHeard)
        }
      }
    }
  }
}

private struct StartTest: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var starting = OneChange()

  let assignmentID: String
  let test: SchoolTest
  let isHeard: Bool

  private var facts: [String] {
    [
      String(
        localized: "\(test.total) questions", table: "Study",
        comment: "[assessment-count] How many questions a test has."),
      test.minutes.map { PlanDate.exactDuration(seconds: $0 * 60) },
    ].compactMap(\.self)
  }

  var body: some View {
    StudyTask {
      FillingScrollView(fillsHeight: true, centersContent: true) {
        VStack(alignment: .leading, spacing: 12) {
          Text(withSigns: test.title)
            .typeStyle(.heroTitle)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
          FactSegments(facts)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
        }
        .taskColumn(alignment: .leading)
      }
      .bottomBar(note: starting.problem == nil ? nil : BarNote(NotSavedLine.words)) {
        BusyButton(isBusy: starting.running != nil, action: start) {
          StudyLabel(
            words: test.isAgain
              ? Text(
                "Try again", tableName: "Study",
                comment: "Takes a test they already handed in once more.") : StartLabel.words,
            mark: "arrow.right", isHeard: isHeard)
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
    .onVisitEnd { starting.leave() }
  }

  private func start() {
    let (student, id) = (dependencies.student, assignmentID)
    starting.run("start", id) { await student.startTest(id, key: $0) }
  }
}

private struct TakenTest: View {
  /// How often a screen with a test open says it's there.
  private static let beat = Duration.seconds(20)

  @Environment(\.scenePhase) private var scenePhase
  /// What each field holds while it isn't an answer yet, such as "2/".
  @State private var drafts: [String: PracticeAnswer] = [:]
  @State private var cantListen = false

  let run: SchoolTestRun
  let running: SchoolTestRun.Running
  let isHeard: Bool
  let signing: SigningChoice
  /// The questions a translator may sign: a teacher's own words may name somebody.
  let signed: Set<String>

  var body: some View {
    TimedTask(run: run, endsAt: running.endsAt, signing: signing) {
      PracticeTaskLayout(
        reading: running.question?.question.reading ?? .init(), segments: segments,
        index: running.index, note: note, centersContent: isHeard
      ) {
        if let heard {
          heard.stimulus
        } else if let asked = running.question {
          AskedQuestion(asked: asked.question, draft: draft(asked), onReturn: run.goOn).stimulus
            .modifier(LargerPrint(isOn: running.isLarge))
        } else {
          LastLook(
            answered: running.isFirst ? [] : running.answered, isHeard: isHeard, onOpen: run.open)
        }
      } response: {
        if let heard {
          heard.response
        } else if let asked = running.question {
          AskedQuestion(asked: asked.question, draft: draft(asked), onReturn: run.goOn).response
            .modifier(LargerPrint(isOn: running.isLarge))
        }
      } actions: {
        actions
      }
      .taskProgressBar(firstTestProgress)
      .practiceFlow(
        running.question == nil ? .finish : .answer, question: running.question?.question
      )
      .saysQuestions(
        running.questions.map(\.question), current: running.question?.question,
        cantListen: cantListen)
    }
    .signed(signing, words: words)
    .task(id: scenePhase == .active) {
      guard scenePhase == .active else { return }
      repeat { await run.beat() } while (try? await Task.sleep(for: Self.beat)) != nil
    }
    .onChange(of: scenePhase, initial: true) { _, phase in
      run.time.setActive(phase == .active)
      if phase != .active { run.leave() }
    }
  }

  private var heard: HeardQuestion? {
    running.question.flatMap { asked in
      asked.question.heard.map { heard in
        let draft = draft(asked)
        return HeardQuestion(
          question: asked.question, heard: heard, picked: draft.wrappedValue?.picks.first,
          cantListen: $cantListen, pick: { draft.wrappedValue = .choice($0) })
      }
    }
  }

  private func mark(_ symbol: String) -> String? { isHeard ? symbol : nil }

  private var words: String? {
    running.question.flatMap { signed.contains($0.id) ? SignedWords.of($0.question) : nil }
  }

  private var segments: [TaskSegment]? {
    running.isFirst
      ? nil
      : running.answered.enumerated().map { index, isAnswered in
        index == running.index ? .current : isAnswered ? .done : .ahead
      }
  }

  /// The year's first says how far it is and never which question went how.
  private var firstTestProgress: Meter? {
    running.isFirst
      ? Meter(value: Double(running.asked), total: Double(max(running.total, 1)), height: 4) : nil
  }

  private var note: BarNote? {
    if run.hasFailed { return BarNote(NotSavedLine.words) }
    return run.isUnsent
      ? BarNote(
        LocalizedStringResource(
          "No connection. Your answers are safe here until it’s back.", table: "Study",
          comment: "While a student takes a test."),
        tone: .status) : nil
  }

  private func draft(_ asked: AskedOnTest<PracticeQuestion>) -> Binding<PracticeAnswer?> {
    Binding {
      drafts[asked.id] ?? running.answers[asked.id].map { $0.shown(for: asked.question) }
    } set: { next in
      // A pick stays picked. Only what's typed is taken back.
      let isPick = (next ?? drafts[asked.id] ?? running.answers[asked.id])?.isPick ?? true
      guard next != nil || !isPick else { return }
      drafts[asked.id] = next
      run.say(next?.said, isTyped: !isPick)
    }
  }

  private var actions: some View {
    PracticeActionRow {
      if !running.isFirst, running.index > 0 {
        StepBackButton(
          label: Text("Back", tableName: "Study", comment: "The question before.")
        ) {
          run.open(running.index - 1)
        }
      }

      if running.question == nil {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Hand in", table: "Study", comment: "Gives finished work to the teacher."),
          mark: mark("checkmark"), isBusy: run.isMoving, action: run.handIn
        )
        .practiceFocus(.finish)
      } else {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Next", table: "Study", comment: "[navigation-action] Goes to the next question."),
          mark: mark("arrow.right"), isBusy: run.isMoving, isDisabled: !running.canGoOn,
          action: run.goOn
        )
        .practiceFocus(.next)
      }
    }
  }
}

extension PracticeAnswer {
  /// As the school's side reads it: a true or false is one of two choices there. Nil while it says
  /// nothing.
  fileprivate var said: PracticeAnswer? {
    switch complete {
    case .trueFalse(let isTrue): .choice(isTrue ? 0 : 1)
    case let answer: answer
    }
  }

  fileprivate func shown(for question: PracticeQuestion) -> PracticeAnswer {
    if question.format == .trueFalse, case .choice(let index) = self {
      return .trueFalse(index == 0)
    }

    return self
  }
}

/// The task's frame with the time left as its title. A test open until tonight or until Friday has no
/// clock to race: it shows once the end is near.
private struct TimedTask<Content: View>: View {
  private static var shownFor: Duration { .seconds(2 * 60 * 60) }

  let run: SchoolTestRun
  let endsAt: Date?
  let signing: SigningChoice
  @ViewBuilder let content: Content
  @Environment(\.scenePhase) private var scenePhase
  @State private var left: Duration?

  /// The school's clock waits for a device that's locked or in another app, so nothing ends there.
  private struct Shown: Hashable {
    let endsAt: Date?
    let isSeen: Bool
  }

  var body: some View {
    let shown = Shown(endsAt: endsAt, isSeen: scenePhase != .background)

    StudyTask(title: clock, titleName: timeLeft, titleStyle: .readout, signing: signing) { content }
      .task(id: shown) {
        while shown.isSeen, !Task.isCancelled {
          left = run.left
          guard let left else { return }
          guard left > .zero else { return run.timeUp() }
          // On the clock's own second, however long the last one took.
          let part = Double(left.components.attoseconds) / 1e18
          try? await Task.sleep(for: .seconds(part > 0.001 ? part : 1))
        }
      }
  }

  private var clock: String? {
    guard let left, left <= Self.shownFor else { return nil }
    return PlanDate.clock(seconds: Int(left.components.seconds))
  }

  private var timeLeft: String? {
    clock.map { "\(String(localized: "Time left", table: "Study")), \($0)" }
  }
}

/// One question of a test. It takes an answer and says nothing of whether it's right.
@MainActor
private struct AskedQuestion {
  let asked: PracticeQuestion
  @Binding var draft: PracticeAnswer?
  let onReturn: () -> Void

  private var isWritten: Bool { asked.format == .typed }

  private var question: PracticeQuestionView {
    PracticeQuestionView(
      question: asked, labels: .trueFalse, draft: $draft,
      onSubmit: { answer in
        draft = answer
        onReturn()
      })
  }

  @ViewBuilder var stimulus: some View {
    if isWritten {
      if let set = asked.set { ItemSetStimulusView(set: set) }
      ItemSupportView(context: asked.context, image: asked.image, visual: asked.visual)
      QuestionTitle(text: asked.question)
    } else {
      question.stimulus
    }
  }

  @ViewBuilder var response: some View {
    if isWritten {
      WrittenTestAnswer(draft: $draft)
        .id(asked.id)
    } else {
      question.response
    }
  }
}

private struct WrittenTestAnswer: View {
  @Binding var draft: PracticeAnswer?
  @State private var isFocused = true

  var body: some View {
    MultilineTextField(
      text: Binding {
        if case .text(let text) = draft { text } else { "" }
      } set: {
        draft = .text($0)
      },
      limit: SchoolTestRun.mostText, lines: 6...Int.max,
      label: Text("Your answer", tableName: "Practice"), isFocused: $isFocused
    )
    .environment(\.typeStyle, .reading)
    .fieldBorder(isFocused: isFocused)
  }
}

/// For a student whose paper would be printed larger: about a third more, over their own size.
private struct LargerPrint: ViewModifier {
  private static let steps = 3

  @Environment(\.dynamicTypeSize) private var size

  let isOn: Bool

  func body(content: Content) -> some View {
    content.dynamicTypeSize(isOn ? larger : size)
  }

  private var larger: DynamicTypeSize {
    let all = DynamicTypeSize.allCases
    let index = all.firstIndex(of: size).map { $0 + Self.steps } ?? 0
    return all[min(index, all.count - 1)]
  }
}

/// Before the last press: each question by its number, the empty ones easy to see and to go back to.
private struct LastLook: View {
  @ScaledMetric(relativeTo: .body) private var size = 48.0

  let answered: [Bool]
  /// The numbers say it all to a child who doesn't read yet.
  let isHeard: Bool
  let onOpen: (Int) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      if isHeard {
        Color.clear
          .frame(width: 1, height: 1)
          .accessibilityElement()
          .accessibilityLabel(words)
          .accessibilityAddTraits(.isHeader)
      } else {
        words
          .typeStyle(.question)
          .accessibilityAddTraits(.isHeader)
      }

      FlowLayout(spacing: isHeard ? 16 : 10, rowAlignment: isHeard ? .center : .leading) {
        ForEach(Array(answered.enumerated()), id: \.offset) { index, isAnswered in
          Button {
            onOpen(index)
          } label: {
            Text(index + 1, format: .number.locale(.appLanguage))
              .typeStyle(isHeard ? .question : .rowTitle)
              .monospacedDigit()
              .foregroundStyle(Color(.foreground))
              .frame(width: isHeard ? size * 4 / 3 : size, height: isHeard ? size * 4 / 3 : size)
              .background(isAnswered ? Color.muted : .clear, in: .circle)
              .overlay { Circle().strokeBorder(isAnswered ? .clear : Color.mutedForeground) }
              .contentShape(.circle)
          }
          .buttonStyle(.plain)
          .accessibilityLabel(
            isAnswered
              ? Text(
                "Question \(index + 1), answered", tableName: "Study",
                comment: "For VoiceOver: a question of a test, by its number.")
              : Text(
                "Question \(index + 1), no answer", tableName: "Study",
                comment: "For VoiceOver: a question of a test, by its number."))
        }
      }
      .frame(maxWidth: .infinity, alignment: isHeard ? .center : .leading)
    }
  }

  private var words: Text {
    let blanks = answered.count { !$0 }

    return blanks > 0
      ? Text(
        "\(blanks) questions have no answer yet", tableName: "Study",
        comment: "Before a student hands a test in.")
      : Text("Every question has an answer", tableName: "Study")
  }
}
