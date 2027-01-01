import SwiftUI

/// Something a teacher gave to practice.
struct PracticePage: SchoolPage {
  let assignmentID: String

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .practice }
  var screen: some View { PracticeScreen(assignmentID: assignmentID) }
}

private struct PracticeScreen: View {
  /// As this visit plays it, whatever is read again meanwhile.
  private struct Played {
    let practice: SchoolPractice
    let run: SchoolPracticeRun
  }

  @Environment(SchoolDependencies.self) private var dependencies
  @State private var played: Played?
  @State private var signing = SigningChoice()

  let assignmentID: String

  private var read: Resource<SchoolPractice> { dependencies.student.practice[assignmentID] }

  var body: some View {
    Group {
      if let played {
        PlayedPractice(
          practice: played.practice, run: played.run, signing: signing,
          onPath: dependencies.student.nextOnPath[assignmentID].value, onReread: reread
        ) {
          var again = played.practice
          again.startOver()
          play(again)
        }
        .id(ObjectIdentifier(played.run))
      } else {
        StudyNotRead(read: read)
      }
    }
    .loads(read, refreshable: false)
    .task { await dependencies.student.nextOnPath[assignmentID].prepare() }
    .onChange(of: read.value, initial: true) { _, practice in
      if played?.run.isUnderWay != true, let practice { play(practice) }
    }
  }

  private func play(_ practice: SchoolPractice) {
    signing.take(practice.signing?.offer, dependencies.student)
    played = Played(
      practice: practice,
      run: SchoolPracticeRun(
        asked: practice.questions.map { .init(id: $0.itemId, isRight: $0.answered?.isCorrect) },
        workID: practice.workID,
        api: SchoolPracticeAPI(
          assignmentID: assignmentID, client: dependencies.client, cache: dependencies.cache,
          owner: dependencies.sessions.authenticatedSession, shown: read),
        isRight: \.isCorrect))
  }

  /// One of them was answered on another device, so what's left is asked for again.
  private func reread() async {
    let revision = read.revision
    await read.refresh()
    if read.revision != revision, let practice = read.value { play(practice) }
  }
}

typealias SchoolPracticeRun = PracticeRun<PracticeAnswer, SchoolFeedback>

private struct PlayedPractice: View {
  private static let labels = PracticeTrueFalseLabels.trueFalse

  @Environment(SchoolRouter.self) private var router
  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var scenePhase
  @State private var isExplaining = false
  @State private var cantListen = false

  let practice: SchoolPractice
  @Bindable var run: SchoolPracticeRun
  let signing: SigningChoice
  let onPath: NextOnPath?
  let onReread: () async -> Void
  /// Once more from the start, in a try of its own that its first answer opens.
  let onAgain: () -> Void

  private var question: PracticeQuestion? {
    practice.questions.indices.contains(run.index) ? practice.questions[run.index] : nil
  }

  /// For a child who doesn't read yet: marks in place of words.
  private var isHeard: Bool { practice.questions.contains { $0.heard != nil } }

  private var heard: HeardQuestion? {
    question.flatMap { question in
      question.heard.map { heard in
        HeardQuestion(
          question: question, heard: heard,
          picked: (feedback?.answer ?? run.draft)?.picks.first,
          outcome: feedback.map {
            HeardOutcome(
              isCorrect: $0.feedback.isCorrect, rightIndex: $0.feedback.correctAnswer?.picks.first,
              reason: $0.feedback.explanation ?? "")
          },
          isLocked: !run.acceptsAnswer, cantListen: $cantListen, pick: { run.draft = .choice($0) })
      }
    }
  }

  var body: some View {
    StudyTask(
      title: isHeard ? nil : practice.title, titleName: practice.title, signing: signing
    ) {
      if case .finished(let marks) = run.phase {
        StudyEnd(title: practice.title) { StudyEndMarks(marks: marks) }
          .toolbar(removing: .title)
          .bottomBar {
            BarLines(spacing: 8) {
              if marks.wrong > 0 {
                Button(action: onAgain) {
                  StudyLabel(
                    words: Text(tryAgain), mark: "arrow.counterclockwise", isHeard: isHeard)
                }
                .buttonStyle(.outline)
              }
              Button {
                if case .stop(let stop) = onPath { router.openNext(stop) } else { dismiss() }
              } label: {
                if case .stop = onPath {
                  StudyLabel(words: NextLabel.words, mark: "arrow.right", isHeard: isHeard)
                } else {
                  StudyLabel(words: DoneLabel.words, mark: "house", isHeard: isHeard)
                }
              }
              .buttonStyle(.mainAction)
              .keyboardShortcut(.defaultAction)
            }
          }
      } else {
        questions
          .toolbar(removing: isHeard ? .title : nil)
          .saysQuestions(practice.questions, current: question, cantListen: cantListen)
      }
    }
    .signed(signing, words: words)
    .onChange(of: scenePhase, initial: true) { _, phase in run.time.setActive(phase == .active) }
    .presentsSheet(isPresented: $isExplaining) {
      if let checked {
        VerdictExplainSheet {
          isExplaining = false
        } content: {
          PracticeExplainView(checked: checked)
        } bar: {
          PracticeMainButton(title: continueTitle, action: next)
        }
      }
    }
  }

  private var questions: some View {
    PracticeTaskLayout(
      reading: question?.reading ?? .init(), segments: segments, index: run.index, note: note,
      band: band, centersContent: heard != nil
    ) {
      if let heard {
        heard.stimulus
      } else if let question {
        asked(question).stimulus
      } else {
        Text(
          "Every question is answered", tableName: "Practice",
          comment: "Title of a block opened again with every answer in."
        )
        .typeStyle(.section)
        .accessibilityAddTraits(.isHeader)
      }
    } response: {
      if let heard {
        heard.response
      } else if let question {
        asked(question).response
      }
    } actions: {
      actions
    }
    .practiceFlow(focus, question: question)
    .environment(\.answerArrives, true)
    // A heard answer's pick says its name.
    .answerSounds(
      answer: heard == nil ? run.draft : nil, verdict: checked.flatMap(\.verdict.sound)
    )
    .announcesStatus(checked?.announcement)
  }

  private var band: BarBand? {
    checked.map { checked in
      // The voice says it and the answers show it, so only the bar's color is left to add.
      if heard != nil {
        return BarBand(tone: checked.verdict.tone, arrives: true) { Color.clear.frame(height: 0) }
      }

      return BarBand(checked, explain: checked.explains() ? { isExplaining = true } : nil) {
        EmptyView()
      }
    }
  }

  private func asked(_ question: PracticeQuestion) -> PracticeQuestionView {
    PracticeQuestionView(
      question: question, labels: Self.labels,
      result: feedback.map {
        PracticeItemResult(answer: $0.answer, feedback: $0.feedback)
      },
      isLocked: !run.acceptsAnswer, continuesSet: continuesSet, askedIn: practice.title,
      transcript: feedback?.feedback.transcript, draft: $run.draft,
      onSubmit: { answer in Task { await run.submit(answer) } })
  }

  /// The question before it shared its text.
  private var continuesSet: Bool {
    guard run.index > 0, let set = question?.set else { return false }
    return practice.questions[run.index - 1].set?.id == set.id
  }

  private var feedback: (answer: PracticeAnswer, feedback: SchoolFeedback)? {
    if case .checked(let answer, let feedback) = run.phase { (answer, feedback) } else { nil }
  }

  private var checked: CheckedQuestion? {
    guard let (answer, feedback) = feedback, let question else { return nil }

    return CheckedQuestion(
      answer: answer, question: question, labels: Self.labels, feedback: feedback)
  }

  private var segments: [TaskSegment] {
    run.asked.enumerated().map { index, asked in
      guard let isRight = asked.isRight else { return index == run.index ? .current : .ahead }
      return isRight ? .right : .wrong
    }
  }

  private var note: BarNote? {
    switch run.phase {
    case .answerFailed, .finishFailed: BarNote(NotSavedLine.words)
    case .alreadyAnswered:
      BarNote(
        LocalizedStringResource("You already answered this question.", table: "Practice"),
        tone: .status)
    default: nil
    }
  }

  @ViewBuilder private var actions: some View {
    switch run.phase {
    case .finished: EmptyView()
    case .alreadyAnswered:
      PracticeMainButton(title: continueTitle, mark: mark("arrow.right")) {
        Task { await onReread() }
      }
      .practiceFocus(.next)
    case .finishFailed:
      PracticeMainButton(title: tryAgain, mark: mark("arrow.counterclockwise")) {
        Task { await run.finish() }
      }
      .practiceFocus(.finish)
    case .finishing, .finishReady:
      PracticeMainButton(
        title: LocalizedStringResource(
          "Finish", table: "Practice",
          comment: "[finish-button] Finishes a block opened with every answer in."),
        mark: mark("checkmark"), isBusy: isFinishing
      ) {
        Task { await run.finish() }
      }
      .practiceFocus(.finish)
    case .checked:
      PracticeMainButton(title: continueTitle, mark: mark("arrow.right"), action: next)
        .practiceFocus(.next)
    case .answering, .answerFailed, .checking:
      check
    }
  }

  private var check: some View {
    PracticeActionRow {
      PracticeNotSureButton(
        drill: nil, question: question, isBusy: isChecking && run.draft?.complete == nil,
        isDisabled: !run.acceptsAnswer
      ) {
        Task { await run.submit(.dontKnow) }
      }

      // A match checks each pair as it's made, and sends itself with its last.
      let isAutomatic = question?.checksEachPair == true
      PracticeMainButton(
        title: hasFailed
          ? tryAgain
          : isAutomatic ? continueTitle : LocalizedStringResource("Check", table: "Practice"),
        mark: mark(hasFailed ? "arrow.counterclockwise" : "checkmark"),
        isBusy: isChecking,
        isDisabled: !hasFailed
          && (isAutomatic || !run.acceptsAnswer || run.draft?.complete == nil)
      ) {
        Task {
          if let answer = run.draft?.complete {
            await run.submit(answer)
          } else {
            await run.retry()
          }
        }
      }
      .practiceFocus(.check)
    }
  }

  private func mark(_ symbol: String) -> String? { isHeard ? symbol : nil }

  private func next() {
    isExplaining = false
    Task { await run.next() }
  }

  private var hasFailed: Bool { if case .answerFailed = run.phase { true } else { false } }
  private var isChecking: Bool { if case .checking = run.phase { true } else { false } }
  private var isFinishing: Bool { if case .finishing = run.phase { true } else { false } }

  private var focus: PracticeFocus? {
    switch run.phase {
    case .answering: .answer
    case .checking, .answerFailed: .check
    case .checked, .alreadyAnswered: .next
    case .finishReady, .finishing, .finishFailed: .finish
    case .finished: nil
    }
  }

  private var words: String? {
    guard let question, practice.signing?.questionIDs.contains(question.itemId) == true else {
      return nil
    }

    return SignedWords.of(question)
  }

  private var continueTitle: LocalizedStringResource {
    LocalizedStringResource("Continue", table: "Practice")
  }

  private var tryAgain: LocalizedStringResource {
    LocalizedStringResource("Try again", table: "Practice")
  }
}
