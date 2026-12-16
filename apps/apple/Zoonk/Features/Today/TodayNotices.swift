import SwiftUI

/// Main's `TodayChangeNotice`: a correction to the source material the goal follows.
struct TodaySourceChangeSection: View {
  let message: String
  @Environment(\.isPaneSplit) private var isBeside

  var body: some View {
    Section {
      if isBeside {
        TodaySuggestionCard {
          SuggestionHeader(
            Text("What changed", tableName: "Today", comment: "A change to the goal's sources"))
          SuggestionDescription(Text(message), color: Color(.foreground))
        }
      } else {
        SuggestionLine {
          SuggestionMark(kind: .symbol("clock.arrow.circlepath"))
        } summary: {
          Text(message)
            .typeWeight(.medium)
            .lineLimit(nil)
        } action: {
          EmptyView()
        }
        .listRowSeparator(.hidden)
      }
    }
  }
}

/// Main's `TodayExamChoice`: equal options, one under the other in their order. Once picked, it
/// says what the plan studies, with Undo.
struct TodayExamChoiceSection: View {
  @Environment(PlanStore.self) private var plans

  let goalID: String
  let choice: TodayView.ExamChoice?
  /// Kept above the panes, so folding keeps the answer and the options ticked.
  @Binding var editor: PlanEditor?
  @Binding var draft: [String]
  @State private var isOpen = false

  var body: some View {
    if let editor, case .applied(let change, let sentence) = editor.latest {
      Section {
        TodayAnswer(text: sentence, mark: "signpost.right") {
          if change.canUndo {
            BusyButton(isBusy: editor.isSaving, icon: .undo) {
              editor.run { await editor.undo() }
            } label: {
              Text("Undo", tableName: "Today", comment: "Undoes a plan change the learner applied")
            }
            .buttonStyle(.outline)
          }
        }

        failure
      }
    } else if let choice {
      let title = Text.examChoiceQuestion(
        group: choice.group, take: choice.take, unavailable: choice.unavailable)
      TodayPrompt(
        isOpen: $isOpen, mark: "signpost.right",
        label: Text("Choose", tableName: "Plan", comment: "Opens an exam choice's options"),
        failed: editor?.failed == true
      ) {
        title
      } details: { _ in
        SuggestionHeader(title)
        ExamChoiceAnswers(
          group: choice.group, options: choice.options, take: choice.take,
          unavailable: choice.unavailable, draft: $draft
        ) { pick($0, in: choice.group) }
        .disabled(editor?.isSaving == true)
      } actions: {
        save(choice)
      }
    }
  }

  @ViewBuilder
  private func save(_ choice: TodayView.ExamChoice) -> some View {
    if choice.take > 1 {
      Button {
        pick(draft, in: choice.group)
      } label: {
        Text("Save", tableName: "Plan", comment: "Saves the options picked for an exam's choice")
      }
      .mainActionUnlessBarHoldsOne()
      .disabled(draft.isEmpty || editor?.isSaving == true)
    }
  }

  @ViewBuilder
  private var failure: some View {
    if editor?.failed == true {
      FailureLine(
        message: LocalizedStringResource(
          "That didn't save. Try again.", table: "Today",
          comment: "A change couldn't be saved")
      )
      .typeStyle(.note)
    } else if editor?.undoRefused == true {
      UndoRefusedLine()
    }
  }

  private func pick(_ subjects: [String], in group: String) {
    let editor = editor ?? PlanEditor(goalId: goalID, store: plans)
    self.editor = editor

    let result = String(
      localized: "\(subjects.formatted(.list(type: .and))) is in your plan.", table: "Today",
      comment: "After an exam choice, the subject or list of subjects the learner picked")
    editor.run {
      if await editor.chooseExamOptions(subjects, in: group, sentence: result),
        case .applied(_, let sentence) = editor.latest
      {
        isOpen = false
        announcePolitely(sentence)
      }
    }
  }
}

private struct TodayPrompt<Summary: View, Details: View, Actions: View>: View {
  @Environment(\.isPaneSplit) private var isBeside
  @Binding var isOpen: Bool
  let mark: String
  var label: Text?
  var failed = false
  var tracksHeight = true
  @ViewBuilder let summary: Summary
  @ViewBuilder let details: (_ inSheet: Bool) -> Details
  @ViewBuilder let actions: Actions

  var body: some View {
    Section {
      if isBeside {
        TodaySuggestionCard {
          details(false)
          ButtonRow(wraps: true) { actions }
          if failed { SuggestionSaveError() }
        }
        .controlSize(.small)
      } else {
        SuggestionLine {
          SuggestionMark(kind: .symbol(mark))
        } summary: {
          summary
        } action: {
          SuggestionViewButton(label: label) { isOpen = true }
        }
        .listRowSeparator(.hidden)
      }
    }
    .sheet(isPresented: $isOpen) {
      SuggestionSheet {
        SuggestionSheetBody(
          note: failed ? BarNote(SuggestionSaveError.message) : nil, tracksHeight: tracksHeight
        ) {
          details(true)
        } actions: {
          actions
        }
      }
      .zoonkSheet()
    }
  }
}

private struct TodayAnswer<Action: View>: View {
  @Environment(\.isPaneSplit) private var isBeside
  let text: String
  let mark: String
  @ViewBuilder let action: Action

  var body: some View {
    Group {
      if isBeside {
        TodaySuggestionCard {
          SuggestionResult(text: text)
          action
        }
      } else {
        SuggestionLine {
          SuggestionMark(kind: .symbol(mark))
        } summary: {
          SuggestionResult(text: text)
            .lineLimit(nil)
        } action: {
          action
        }
        .listRowSeparator(.hidden)
      }
    }
    .controlSize(.small)
  }
}

/// What the learner answered the upload request with, kept by Today while they stay, with what
/// reading it found.
struct AnsweredUpload: Equatable {
  let request: TodayView.UploadRequest
  var source: AttachedSource

  /// Reading it found nothing, so the request asks again.
  var isUnreadable: Bool { source.readStatus == .unreadable }
}

/// Main's `UploadRequestClient`: research couldn't read the official document or class material,
/// so the learner can upload it, and research reads it instead, or dismiss the ask.
struct TodayUploadRequestSection: View {
  @Environment(TodayStore.self) private var store
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SettingsStore.self) private var settings
  @Environment(\.scenePhase) private var scenePhase

  @State private var isOpen = false

  let request: TodayView.UploadRequest
  /// Answered here, it thanks the learner while they stay and it's being read, whatever Today
  /// reads since.
  let answer: AnsweredUpload?
  /// Today's, with room for one piece: typed words, or one file, photo, link or long paste.
  let composer: MaterialComposer
  /// Today's, ended as its visit ends; true once Not now saved.
  let dismissal: VisitRequest<Bool>
  let onAnswered: (AttachedSource) -> Void
  /// Once reading the answer ends: readable, or with nothing to read on it.
  let onRead: (SourceReadStatus) -> Void

  private var answered: Bool {
    answer.map { !$0.isUnreadable } ?? false
  }

  private var atUploadsLimit: Bool {
    learner.atUploadsLimit(for: composer, allowance: settings.allowance.value)
  }

  /// The upload that last answered it with nothing to read on it, by name.
  private var unreadableTitle: String? {
    if let answer, answer.isUnreadable {
      answer.source.title ?? ""
    } else {
      request.unreadableUpload?.title
    }
  }

  var body: some View {
    if dismissal.outcome != true {
      Group {
        if answered {
          Section {
            TodayAnswer(text: thanks, mark: "doc.text.magnifyingglass") { EmptyView() }
          }
        } else {
          // A picker opened from the wide card stays presented when the card folds into a line.
          MaterialPicker(composer: composer, language: request.language) { picker in
            TodayPrompt(
              isOpen: $isOpen, mark: "doc.text.magnifyingglass",
              label: Text("Upload", tableName: "Today", comment: "Opens the document request"),
              failed: dismissal.outcome == false, tracksHeight: false
            ) {
              if let unreadableTitle {
                Text(LocalizedStringResource.unreadableMaterial(title: unreadableTitle))
                  .lineLimit(nil)
              } else {
                Text(title)
              }
            } details: { inSheet in
              form(inSheet: inSheet, picker: inSheet ? nil : picker)
            } actions: {
              notNow
            }
          }
        }
      }
      .onChange(of: answered) {
        if answered { isOpen = false }
      }
      .announcesStatus(answered ? thanks : nil)
      // Read only: an answered upload is followed while it's read, to ask again if it can't be,
      // and checked again as soon as the learner comes back to it.
      .task(id: scenePhase == .active ? answer : nil) {
        if scenePhase == .active {
          await followAnswer()
        }
      }
    }
  }

  @ViewBuilder private func form(inSheet: Bool, picker: Binding<MaterialPick?>?) -> some View {
    SuggestionHeader(Text(title))
    if !atUploadsLimit, unreadableTitle == nil {
      SuggestionDescription(Text(description))
    }

    if composer.failure == nil, let unreadableTitle {
      let line = LocalizedStringResource.unreadableMaterial(title: unreadableTitle)
      SuggestionDescription(Text(line), color: .destructiveText)
        .announcesAlert(String(localized: line))
    }

    let words = Binding {
      composer.words
    } set: {
      composer.words = $0
    }

    MaterialBox(
      words: words, composer: composer, language: request.language,
      label: Text("Your material", tableName: "Onboarding", comment: "The learner's material"),
      limit: PastedMaterial.maxTextLength, style: inSheet ? .sheetText : .meta,
      returnKey: .send, uploadLabel: Text(action), picker: picker, isReadOnly: composer.isSending,
      onSubmit: send
    ) {
      BusyButton(isBusy: composer.isSending, action: send) {
        Text("Send", tableName: "Tutor")
      }
      .mainActionUnlessBarHoldsOne()
      .disabled(!canSend)
    }
    .disabled(dismissal.isRunning)

    MaterialBoxNotes(composer: composer)
  }

  private var notNow: some View {
    BusyButton(isBusy: dismissal.isRunning, action: dismiss) {
      Text("Not now", tableName: "Today", comment: "Dismisses the ask for a document")
    }
    .buttonStyle(.outline)
    .disabled(composer.isSending)
  }

  private var canSend: Bool {
    !composer.items.isEmpty
      || !composer.words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
  }

  /// The words or the one piece answer the ask once added.
  private func send() {
    guard !dismissal.isRunning, canSend else {
      return
    }

    // Added with no goal: the answer links it, so removing it or Not now leaves nothing linked.
    composer.send(
      words: composer.words, wordsAreMaterial: true, language: request.language,
      onboarding: onboarding
    ) { sources in
      guard let source = sources.first else {
        return
      }

      try await answer(with: source)
      composer.clear()
      onAnswered(source)
    }
  }

  /// Answers the ask with the added source; a throw shows as a failure to add it.
  private func answer(with source: AttachedSource) async throws {
    // Nothing to read on it: answering would only bring the ask back, so it's kept as this
    // answer, which asks again and names it above the buttons.
    guard source.readStatus != .unreadable else {
      return
    }

    switch await store.answer(request, sourceID: source.id) {
    case .done(.alreadyRead):
      throw OnboardingError.alreadyRead
    case .done(.unreadable):
      throw OnboardingError.unreadable(title: source.title ?? "")
    case .failed(let error):
      throw error
    case .done(.answered), .obsolete:
      break
    }
  }

  /// While the answered upload is read; once reading it ends, Today keeps what it found, so a
  /// readable one isn't checked again and one with nothing to read on it brings the ask back.
  private func followAnswer() async {
    guard let answer, answer.source.readStatus == .reading else {
      return
    }

    while true {
      do {
        let status = try await onboarding.readStatus(sourceID: answer.source.id)

        if status != .reading {
          onRead(status)
          return
        }
      } catch {
        // Asked again on the next beat.
      }

      do {
        try await Task.sleep(for: .seconds(3))
      } catch {
        return
      }
    }
  }

  private func dismiss() {
    dismissal.run { [store, request] in
      switch await store.dismiss(request) {
      case .done: true
      case .failed: false
      case .obsolete: nil
      }
    }
  }

  private var thanks: String {
    String(
      localized: "Thanks. We're reading it now, and your plan will update in a few minutes.",
      table: "Today", comment: "After the learner uploaded the document research asked for")
  }

  private var isNotice: Bool { request.examDocument == .notice }

  private var title: String {
    switch (request.reason, request.goalKind) {
    case (.classMaterial, _):
      String(
        localized: "Add your class material", table: "Today",
        comment: "Asks for a class's material, since the teacher's test isn't published")
    case (_, let kind) where kind != .exam:
      String(
        localized: "We couldn't find the official source", table: "Today",
        comment: "Research found no official source for the goal")
    case (.unverified, _):
      String(
        localized: "We couldn't confirm your exam's details", table: "Today",
        comment: "What research found didn't match the exam")
    case (.noOfficialSource, _):
      isNotice
        ? String(
          localized: "We couldn't find the official notice", table: "Today",
          comment: "Research found no exam notice")
        : String(
          localized: "We couldn't find the official guide", table: "Today",
          comment: "Research found no official guide for a language certificate")
    }
  }

  private var description: String {
    switch (request.reason, request.goalKind) {
    case (.classMaterial, _):
      String(
        localized:
          "Your teacher's test isn't published anywhere. Upload the slides, notes or list of topics so your plan follows your class.",
        table: "Today", comment: "Why a class's material is asked for")
    case (_, let kind) where kind != .exam:
      String(
        localized: "Upload the official text or guide you study from so your lessons follow it.",
        table: "Today", comment: "Why the goal's official source is asked for")
    case (.unverified, _), (.noOfficialSource, _):
      isNotice
        ? String(
          localized: "Upload the official notice so your plan follows the real exam.",
          table: "Today", comment: "Why the exam notice is asked for")
        : String(
          localized: "Upload the official guide so your plan follows the real exam.",
          table: "Today", comment: "Why a language certificate's official guide is asked for")
    }
  }

  private var action: String {
    if request.reason == .classMaterial {
      return String(
        localized: "Upload your material", table: "Today",
        comment: "Opens the ways to add a class's material")
    }

    if request.goalKind != .exam {
      return String(
        localized: "Upload a document", table: "Today",
        comment: "Opens the ways to add the goal's official source")
    }

    return isNotice
      ? String(
        localized: "Upload the notice", table: "Today",
        comment: "Opens the ways to add the exam notice")
      : String(
        localized: "Upload the official guide", table: "Today",
        comment: "Opens the ways to add a language certificate's official guide")
  }
}

/// Main's `TodayFocusTest`: in a short exam plan's first week, the Focus test for a learner who
/// hasn't started it. Answered with "Not now", it stays while the learner is here to say what the
/// answer did; gone for any other reason, such as a test taken since, it's gone here too.
struct TodayFocusTestSection: View {
  let goalID: String
  let offer: FocusTestSummary.Size?
  /// Kept by Today for the visit, since Today stops holding the suggestion once it's dismissed;
  /// true once Not now saved.
  let dismissal: VisitRequest<Bool>
  let onAnswer: () -> Void

  @Environment(AppRouter.self) private var router
  @Environment(PlanStore.self) private var plans
  @State private var kept: FocusTestSummary.Size?
  @State private var isOpen = false

  private var dismissed: Bool { dismissal.outcome == true }

  var body: some View {
    let shown = offer ?? (dismissal.isRunning ? kept : nil)

    if dismissed || shown != nil {
      Group {
        if dismissed {
          Section {
            TodayAnswer(text: String(localized: Self.noted), mark: "scope") { EmptyView() }
          }
        } else if let shown {
          TodayPrompt(isOpen: $isOpen, mark: "scope", failed: dismissal.outcome == false) {
            Text(
              "The Focus test shows what to study most.", tableName: "Today",
              comment: "Today's suggestion of the Focus test, in one line")
          } details: { _ in
            details(shown)
          } actions: {
            SuggestionActions {
              Button {
                isOpen = false
                router.open(.focusTest(goalId: goalID, startsTest: true))
              } label: {
                Text(FocusTestCopy.start)
              }
              .mainActionUnlessBarHoldsOne()
              .disabled(dismissal.isRunning)
            } other: {
              BusyButton(isBusy: dismissal.isRunning, action: dismiss) {
                Text(FocusTestCopy.notNow)
              }
              .buttonStyle(.outline)
            }
          }
        }
      }
      .announcesStatus(dismissed ? String(localized: Self.noted) : nil)
      .onAppear { kept = offer ?? kept }
      .onChange(of: offer) { kept = offer ?? kept }
    }
  }

  private static let noted = LocalizedStringResource(
    "You can take the test from your plan.", table: "Today",
    comment: "After the learner dismissed Today's suggestion of the Focus test")

  @ViewBuilder
  private func details(_ shown: FocusTestSummary.Size) -> some View {
    SuggestionHeader(Text(FocusTestCopy.title(findsFocus: true)))

    SuggestionDescription(
      Text(
        "A \(studyDuration(minutes: shown.minutes)) test shows what you already know, so more of your time goes to what you need most. It never removes a subject.",
        tableName: "Today",
        comment:
          "What the Focus test is and why, on Today; the argument is how long it takes, such as \"15 min\""
      ))
  }

  private func dismiss() {
    guard !dismissal.isRunning else {
      return
    }

    onAnswer()

    dismissal.run { [plans, goalID] in
      switch await plans.updateFocusTest(
        goalId: goalID, FocusTestControls(suggestion: .dismissed))
      {
      case .done: true
      case .failed: false
      case .obsolete: nil
      }
    } then: { dismissed in
      if dismissed == true {
        isOpen = false
      }
    }
  }
}

/// The exam's last days and "How did it go?", a suggestion like the others: its line, then a sheet
/// with the day's checklist and the way to the exam.
struct TodayExamMomentSection: View {
  @Environment(AppRouter.self) private var router
  @State private var isOpen = false

  let moment: ExamMoment
  /// Kept above the panes while the learner stays, as the Exam screen keeps its own.
  @Binding var checked: Set<ExamView.ChecklistItem>

  var body: some View {
    if let words = moment.words {
      TodayPrompt(isOpen: $isOpen, mark: moment.icon, label: openLabel) {
        Text(words.title)
      } details: { _ in
        details(words)
      } actions: {
        Button {
          isOpen = false
          router.open(.exam())
        } label: {
          openLabel
        }
        .mainActionUnlessBarHoldsOne()
      }
    }
  }

  private var openLabel: Text {
    moment.stage == .afterExam
      ? Text(
        "Add your result", tableName: "Today",
        comment: "Opens the exam to add the official result")
      : Text("See your exam", tableName: "Today", comment: "Opens the exam")
  }

  @ViewBuilder
  private func details(_ words: ExamMoment.Words) -> some View {
    SuggestionHeader(Text(words.title))

    if let day = moment.dayFacts {
      FactSegments(facts: day)
        .typeStyle(.data)
    }

    SuggestionDescription {
      ExamMomentBody(words: words)
    }

    ExamChecklistRows(moment: moment, checked: $checked)

    if let tools = moment.toolsLine {
      Text(tools)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
  }
}
