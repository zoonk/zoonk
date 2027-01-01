import SwiftUI
import UIKit

/// A written question of an exam: read it, write it, read the grade, rewrite. Opening it was its
/// start (`start`), which admitted the grading, or is writing the question, or was refused.
struct EssayScreen: View {
  let blockId: String
  var start: WritingStart?

  @State private var started: WritingStart?

  private var shownStart: WritingStart? { started ?? start }

  var body: some View {
    NavigationStack {
      Group {
        switch shownStart {
        case .writing, .failed, .limitReached, .signUpRequired, .unavailable:
          WritingStartView(
            blockId: blockId, start: shownStart ?? .failed, onReady: { started = $0 })
        case .ready, nil:
          EssayLoader(
            blockId: blockId, admissionId: shownStart?.admissionId, onStart: { started = $0 })
        }
      }
      .navigationBarTitleDisplayMode(.inline)
    }
  }
}

extension WritingStart {
  fileprivate var admissionId: String? {
    if case .ready(let id) = self { id } else { nil }
  }
}

private struct EssayLoader: View {
  @Environment(ExamStore.self) private var store
  @Environment(AppRouter.self) private var router

  let blockId: String
  let admissionId: String?
  let onStart: (WritingStart) -> Void

  var body: some View {
    let essay = store.essay(blockId: blockId)

    Group {
      switch essay.state {
      case .idle, .loading:
        PageLoading()
      case .empty, .failed(.notFound):
        // No question admitted yet: a link or a screen opened again shows the task, unasked.
        UnstartedWriting(blockId: blockId) { start in
          if case .ready = start { essay.invalidate() }
          onStart(start)
        }
      case .failed:
        PageLoadFailure {
          Label {
            Text("The question didn’t load", tableName: "Essay", comment: "Loading failed")
          } icon: {
            Image(systemName: "wifi.exclamationmark")
          }
        } retry: {
          await essay.refresh()
        }
      case .loaded(let view):
        EssayContent(store: store, essay: view, admissionId: admissionId)
          .id(view.blockId)
      }
    }
    .toolbar {
      if essay.value == nil, ![.empty, .failed(.notFound)].contains(essay.state) {
        ToolbarItem(placement: .cancellationAction) {
          Button(role: .close) { router.leaveTask() }
        }
      }
    }
    .loads(essay, refreshable: false)
  }
}

/// A written answer's stop before its question is admitted: its name and time with "Write", or a stop
/// the set no longer holds, which a re-read of the exam's notice removed. Nothing starts until the
/// learner taps.
private struct UnstartedWriting: View {
  @Environment(LearnStore.self) private var home
  @Environment(AppRouter.self) private var router

  let blockId: String
  let onReady: (WritingStart) -> Void

  var body: some View {
    Group {
      switch home.learn.state {
      case .idle, .loading:
        PageLoading()
          .toolbar { close }
      case .loaded(.goal):
        if let stop = home.stop(blockID: blockId)?.stop {
          WritingStartView(
            blockId: blockId, start: nil,
            task: .init(title: stop.title ?? WritingLabels.header, minutes: stop.minutes),
            onReady: onReady)
        } else {
          WritingStartView(blockId: blockId, start: .unavailable, onReady: onReady)
        }
      default:
        NotFoundView()
          .toolbar { close }
      }
    }
    .loads(home.learn)
  }

  private var close: some ToolbarContent {
    ToolbarItem(placement: .cancellationAction) {
      Button(role: .close) { router.leaveTask() }
    }
  }
}

private struct DraftComparison: View {
  let writer: EssayWriter
  let other: String

  var body: some View {
    ZoonkList {
      Section {
        Text("This answer changed on another device", tableName: "Essay")
          .font(.headline)
          .accessibilityAddTraits(.isHeader)
        Text(
          "The version you choose will replace the other one.", tableName: "Essay",
          comment: "Choosing either draft replaces the other copy of the answer.")
      }
      Section {
        answer(writer.text)
      } header: {
        Text("This device", tableName: "Essay", comment: "The draft being edited here.")
      }
      Section {
        answer(other)
      } header: {
        Text("Other device", tableName: "Essay", comment: "The draft saved on another device.")
      }
    }
    .bottomBar {
      Button {
        writer.useTheOther()
      } label: {
        Text(
          "Use the other", tableName: "Essay",
          comment:
            "A choice between two versions of one written answer: replace what's typed here with the version saved on another device."
        )
      }
      .buttonStyle(.outline)
      Button {
        Task { await writer.keepThisOne() }
      } label: {
        Text(
          "Keep this one", tableName: "Essay",
          comment:
            "A choice between two versions of one written answer: keep what's typed on this device and save it over the other."
        )
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  private func answer(_ text: String) -> some View {
    Group {
      if text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
        Text("Empty answer", tableName: "Essay", comment: "A draft the learner cleared.")
      } else {
        Text(verbatim: text)
      }
    }
    .textSelection(.enabled)
  }
}

private struct EssayContent: View {
  @Environment(PracticeStore.self) private var practice
  @Environment(ExamStore.self) private var store
  @Environment(AppRouter.self) private var router
  @Environment(StudySessionStore.self) private var sessions
  @Environment(\.dismiss) private var dismiss
  @State private var writer: EssayWriter
  @State private var finishing = VisitRequest<Finish>()
  @State private var closing = VisitRequest<Bool>()
  @State private var finishFailures = 0
  @State private var sheet: Sheet?
  @State private var showsSaveReport = false
  @State private var openedRows: Set<String> = []
  /// Graded in this editor just now, so its walk starts at the score even on a finished block.
  @State private var gradedHere = false
  /// A close whose save didn't get through asks first: the text is kept on this device.
  @State private var asksToLeave = false

  private enum Finish {
    case finished(BlockMoment?)
    case failed
  }

  enum Sheet: String, Identifiable {
    case question
    case criteria

    var id: String { rawValue }
  }

  let essay: EssayView

  init(store: ExamStore, essay: EssayView, admissionId: String?) {
    _writer = State(initialValue: EssayWriter(store: store, view: essay, admissionId: admissionId))
    self.essay = essay
  }

  var body: some View {
    content
      .questionOptions(
        reported.map { .written(itemId: essay.itemId, screen: $0) },
        skip: writer.answers.isEmpty && writer.status != .grading
          ? .task(blockID: essay.blockId) : nil,
        beforeSkip: { await writer.flush() }
      )
      .taskTitle(
        writer.mode == .refused || showsResult ? nil : Text(WritingLabels.header),
        name: Text(WritingLabels.header)
      )
      .toolbar(removing: writer.mode == .refused ? .title : nil)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button(role: .close) {
            closing.run {
              await writer.flush()
            } then: { saved in
              guard writer.conflict == nil else { return }

              if saved == true || !writer.saveFailed || writer.mode != .write {
                router.leaveTask()
              } else {
                asksToLeave = true
              }
            }
          }
        }

        if writer.mode == .write {
          ToolbarItem(placement: .primaryAction) {
            Button {
              sheet = .question
            } label: {
              Text(
                "Question", tableName: "Essay",
                comment: "[writing-prompt] Opens the prompt the learner is writing an essay about.")
            }
          }
        }
      }
      .presentsSheet(item: $sheet) { sheet in
        DetailsSheet(
          title: sheet == .question
            ? Text(verbatim: essay.writing.title)
            : Text("Grading criteria", tableName: "Essay")
        ) {
          switch sheet {
          case .question:
            WritingQuestionBody(essay: essay)
            WritingCriteriaList(writing: essay.writing)
          case .criteria:
            WritingCriteriaList(writing: essay.writing, titled: false)
          }
        }
      }
      .feedbackSheet(
        isPresented: $showsSaveReport,
        context: FeedbackContext(screen: "essay", reportType: .saveFailure), isReport: true
      )
      .presentsSheet(isPresented: Binding(get: { writer.conflict != nil }, set: { _ in })) {
        if let other = writer.conflict {
          DraftComparison(writer: writer, other: other.text)
            .interactiveDismissDisabled()
            .zoonkSheet()
        }
      }
      .alert(
        Text("Your answer isn’t saved yet", tableName: "Essay"),
        isPresented: $asksToLeave
      ) {
        Button(role: .cancel) {
        } label: {
          Text("Keep writing", tableName: "Essay")
        }
        Button {
          router.leaveTask()
        } label: {
          Text("Leave", tableName: "Essay")
        }
      } message: {
        Text("It’s kept on this device and saves when you’re back online.", tableName: "Essay")
      }
      .task { writer.resumeSaving() }
      // Another answer's walk opens as its own: nothing the learner opened on the last one.
      .onChange(of: writer.latest?.attemptId) {
        gradedHere = true
        openedRows = []
      }
      .onVisitEnd {
        finishing.leave()
        closing.leave()
      }
  }

  /// The result's steps draw the title themselves, over their dots.
  private var showsResult: Bool { writer.mode == .result && writer.latest != nil }

  private var reported: FeedbackContext.WrittenScreen? {
    switch writer.mode {
    case .question: .question
    case .write: .answer
    // The result's own screens carry its menu, with the jump to all of its feedback.
    case .result: writer.latest == nil ? .question : nil
    case .refused: nil
    }
  }

  @ViewBuilder
  private var content: some View {
    switch writer.mode {
    case .question:
      questionPage
    case .write:
      WritingEditorPage(writer: writer, essay: essay, onSend: { Task { await writer.send() } })
    case .result:
      if let latest = writer.latest {
        resultPage(latest)
      } else {
        questionPage
      }
    case .refused:
      WritingRefusedView(
        task: .init(
          title: WritingLabels.taskTitle(task: essay.writingTask, fallback: essay.writing.title)
            ?? essay.writing.title,
          minutes: essay.pacing.minutes),
        isBusy: finishing.isRunning,
        onContinue: essay.isClosed ? { writer.mode = .result } : finish)
    }
  }

  private var questionPage: some View {
    ZoonkList {
      Section {
        PageHeader(
          essay.writing.title, facts: WritingLabels.facts(essay.writing, pacing: essay.pacing)
        ) {
          EmptyView()
        }
      }
      WritingQuestionBody(essay: essay)
      Section {
        Button {
          sheet = .criteria
        } label: {
          ListRow(Text("Grading criteria", tableName: "Essay"))
            .disclosureChevron()
        }
      }
    }
    .bottomBar {
      // A finished task's answer can still be rewritten, from its own page.
      if essay.isClosed, essay.draft == nil, !writer.hasDraft {
        todayButton
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
      } else {
        Button {
          writer.mode = .write
        } label: {
          writer.hasDraft
            ? Text("Continue", tableName: "Essay")
            : Text("Write", tableName: "Essay")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
    .lonePage()
  }

  /// The grade's walk, one screen at a time; only the last one's Continue finishes the block, and
  /// a closed block opens on it.
  private func resultPage(_ answer: WritingAnswer) -> some View {
    let walk = WritingWalk(
      grade: answer.grade, prompt: essay.writing, text: answer.text,
      question: WritingQuestion(context: essay.context, text: essay.question),
      firstDraft: writer.answers.count > 1 ? writer.answers.last?.grade : nil,
      goalId: essay.goalId,
      rewritable: essay.status != .skipped
        && answer.grade.canRewrite(unsent: hasUnsentEdits),
      itemId: essay.itemId, reported: .result, opened: $openedRows)

    return ResultSteps(
      page: ResultPage(after: 0, into: nil, returned: essay.isClosed && !gradedHere),
      steps: walk.steps(), title: WritingLabels.header,
      note: resultNote
    ) {
      resultActions(answer)
    }
    .id(answer.attemptId)
    .lonePage()
  }

  @ViewBuilder
  private func resultActions(_ answer: WritingAnswer) -> some View {
    // A finished block is done again, never finished twice.
    if essay.isClosed {
      if hasUnsentEdits || (essay.status != .skipped && answer.grade.isUngraded) {
        todayButton
          .buttonStyle(.outline)
          .disabled(writer.isRewriting)

        rewriteButton
      } else {
        todayButton
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
      }
    } else if onlyContinues(from: answer) {
      BusyButton(isBusy: finishing.isRunning) {
        finish()
      } label: {
        Text("Continue", tableName: "Essay")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    } else {
      BusyButton(isBusy: finishing.isRunning, icon: hasUnsentEdits ? .skip : nil) {
        finish()
      } label: {
        hasUnsentEdits
          ? Text("Skip", tableName: "Essay", comment: "Goes on without rewriting")
          : Text("Continue", tableName: "Essay")
      }
      .buttonStyle(.outline)
      .disabled(writer.isRewriting)

      rewriteButton
        .disabled(finishing.isRunning)
    }
  }

  private var rewriteButton: some View {
    RewriteButton(isBusy: writer.isRewriting, needsAccount: writer.needsAccount) {
      Task { await writer.rewrite() }
    }
  }

  /// A skipped task's answer can't be rewritten.
  private var hasUnsentEdits: Bool {
    writer.editsAfterGrading != nil && essay.status != .skipped
  }

  /// A whole answer is an hour's work, so its rewrite waits for another day (the answer's own page
  /// offers it) unless it got no grade to learn from: too short, or zeroed. Edits this device still
  /// holds keep the bar that brings them back.
  private func onlyContinues(from answer: WritingAnswer) -> Bool {
    guard !hasUnsentEdits else { return false }

    return !answer.grade.isUngraded
  }

  private var todayButton: some View {
    Button {
      router.showRoot(of: .learn)
    } label: {
      Text("Done", tableName: "Essay", comment: "[button] Leaves a finished written task for Learn")
    }
  }

  private var resultNote: BarNote? {
    guard finishFailures > 0 || writer.failures > 0, !finishing.isRunning else {
      if writer.needsAccount { return .rewriteNeedsAccount }

      return hasUnsentEdits && writer.editsAfterGrading?.over == writer.latest?.attemptId
        ? .editsKeptForRewrite : nil
    }

    return BarNote(
      LocalizedStringResource(
        "That didn’t go through. Try again in a moment.", table: "Essay",
        comment: "Finishing or rewriting a written task failed"),
      action: .init(
        label: Text("Report", tableName: "Essay", comment: "Reports a save that keeps failing"),
        perform: { showsSaveReport = true }))
  }

  /// The session tells what the answer earned, then goes on.
  private func finish() {
    let essay = essay

    finishing.run {
      let result = await store.cache.mutate(
        invalidating: [.goals, .learnerModel, .userProgress, .userSession],
        { [api = practice.api] identity in
          try await api.finishStudyBlock(
            token: identity.bearerToken, sessionId: essay.sessionId, blockId: essay.blockId)
        })

      switch result {
      case .done(let completion):
        return .finished(try? PracticeJSON.recode(completion, as: BlockMoment.self))
      case .failed: return .failed
      case .obsolete: return nil
      }
    } then: { finish in
      switch finish {
      case .finished(let moment):
        finishFailures = 0

        if let moment {
          sessions.finished(moment)
          router.tell(ToldStory(moment))
        } else {
          dismiss()
        }
      case .failed: finishFailures += 1
      case nil: break
      }
    }
  }
}

/// The field fills the screen; the line count graders would read stays under the bar, in view
/// while the keyboard is up.
struct WritingEditorPage: View {
  @Bindable var writer: EssayWriter
  let essay: EssayView
  let onSend: () -> Void
  @State private var isFocused = false
  @Environment(\.keyboardFillsWindow) private var keyboardFillsWindow
  @Environment(\.scenePhase) private var scenePhase

  private var label: Text {
    writer.answers.isEmpty
      ? Text("Your answer", tableName: "Essay", comment: "The box for a written answer")
      : Text("Rewrite what needs work", tableName: "Essay", comment: "The rewrite box")
  }

  var body: some View {
    let count = WritingLabels.lengthCount(writer.text, writing: essay.writing)

    VStack(alignment: .leading, spacing: 8) {
      FittedTextInput(
        text: Binding(get: { writer.text }, set: writer.write), limit: EssayWriter.maxLength,
        axis: .vertical
      ) { text, selection in
        ScrollingTextField(text: text, selection: selection, isFocused: $isFocused, style: .writing)
          // What's being graded is what was sent.
          .disabled(writer.status == .grading)
          .accessibilityLabel(label)
          .accessibilityHint(Text(count.words))
      }
      .fieldBorder(isFocused: isFocused, holdsFocus: true)
      .frame(maxHeight: .infinity)
    }
    // Over a keyboard that fills the window, this room is one more line to write on.
    .padding(.top, keyboardFillsWindow ? 0 : 8)
    .padding(.bottom, keyboardFillsWindow ? 0 : 4)
    .taskWidth()
    .taskProgressBar(WritingLineCount(count: count).accessibilityHidden(true))
    .bottomBar(note: note, inTaskColumn: true) {
      BusyButton(isBusy: writer.status == .grading) {
        onSend()
      } label: {
        writer.answers.isEmpty
          ? Text("Grade answer", tableName: "Essay")
          : Text("Grade rewrite", tableName: "Essay", comment: "Sends a rewrite to be graded")
      }
      .buttonStyle(.mainAction)
      .disabled(!writer.canSend)
    }
    .lonePage()
    .onAppear { writer.startTiming() }
    .onDisappear {
      writer.stopTiming()
      Task { await writer.flush() }
    }
    .onChange(of: scenePhase) { _, phase in
      if phase == .active {
        writer.startTiming()
      } else {
        writer.stopTiming()
        flushInBackground()
      }
    }
  }

  /// The app leaving the screen saves the last edit, with the time iOS gives a task to finish.
  private func flushInBackground() {
    let writer = writer
    let time = BackgroundTime("Save writing")

    Task {
      await writer.flush()
      time.end()
    }
  }

  private var note: BarNote? {
    switch writer.status {
    case .failed:
      BarNote(
        LocalizedStringResource(
          "That didn’t go through. Your text is still here. Try again in a moment.",
          table: "Essay", comment: "Grading failed"))
    case .grading:
      BarNote(
        writer.slow
          ? LocalizedStringResource(
            "Still grading. This is taking longer than usual.", table: "Essay",
            comment: "Grading is slow")
          : LocalizedStringResource(
            "Reading your answer against each criterion. It can take up to 30 seconds.",
            table: "Essay"),
        tone: .status)
    case .idle where writer.saveFailed:
      BarNote(
        LocalizedStringResource("Not saved yet. It’s kept on this device.", table: "Essay"),
        tone: .status)
    case .idle:
      nil
    }
  }
}

/// Main's `WritingLineCount`: the count under a meter that fills as the answer grows, with a tick at
/// the exam's minimum, warning once it's past the most the exam takes; the words alone without a maximum. `meter: false` leaves the meter to a
/// header that already draws the task's own.
struct WritingLineCount: View {
  let count: WritingCount
  var meter = true

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      if meter, let share = count.share {
        Meter(value: share, fill: count.isOver ? .warning : .success, height: 4)
          .overlay {
            if let minimum = count.minimumShare { MeterTick(share: minimum) }
          }
          .accessibilityHidden(true)
      }

      Text(count.words)
        .typeStyle(.data)
        .foregroundStyle(count.isOver ? .warningText : .mutedForeground)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

/// The support text and what to write: the question's body, on its page and in the writer's sheet.
struct WritingQuestionBody: View {
  let essay: EssayView

  var body: some View {
    if let context = essay.context, !context.isEmpty {
      Section {
        QuotedPassage(context, isItalic: false, style: .smallPassage)
          .layoutBlock(.readout)
      } header: {
        SectionTitle(
          Text("Support text", tableName: "Essay"))
      }
    }

    Section {
      LessonTextBlocks(essay.question)
        .typeStyle(.passage)
        .layoutBlock(.readout)
    } header: {
      SectionTitle(Text("What to write", tableName: "Essay"))
    }
  }
}

/// How the question's points are split, one row away from it. In its own sheet, the sheet's title
/// names it.
struct WritingCriteriaList: View {
  let writing: WritingPrompt
  var titled = true

  var body: some View {
    Section {
      ForEach(writing.criteria) { criterion in
        LabeledContent {
          if let points = criterion.points {
            Text(verbatim: WritingLabels.points(points))
              .layoutPart(.value)
              .typeStyle(.data)
          }
        } label: {
          Text(criterion.name)
            .layoutPart(.label)
        }
        .layoutRow(.listGroup)
      }
    } header: {
      if titled {
        SectionTitle(Text("Grading criteria", tableName: "Essay"))
      }
    } footer: {
      SectionFooter {
        writing.keySource == .notice
          ? Text("From the exam notice.", tableName: "Essay")
          : Text(
            "From the exam notice. The answer key is ours, for practice.", tableName: "Essay")
      }
    }
  }
}
