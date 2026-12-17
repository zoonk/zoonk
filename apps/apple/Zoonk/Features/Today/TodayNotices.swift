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
      } details: {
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
          "That didn’t save. Try again.", table: "Today",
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
  @Binding var isOpen: Bool
  let mark: String
  var label: Text?
  var failed = false
  @ViewBuilder let summary: Summary
  @ViewBuilder let details: Details
  @ViewBuilder let actions: Actions

  var body: some View {
    TodayPromptSection(mark: mark, label: label, failed: failed) {
      isOpen = true
    } summary: {
      summary
    } details: {
      details
    } actions: {
      actions
    }
    .sheet(isPresented: $isOpen) {
      SuggestionSheet {
        SuggestionSheetBody(note: failed ? BarNote(SuggestionSaveError.message) : nil) {
          details
        } actions: {
          actions
        }
      }
      .zoonkSheet()
    }
  }
}

/// A prompt as the list draws it: a line that opens its sheet, or the whole card in a pane.
private struct TodayPromptSection<Summary: View, Details: View, Actions: View>: View {
  @Environment(\.isPaneSplit) private var isBeside
  let mark: String
  var label: Text?
  var failed = false
  let open: () -> Void
  @ViewBuilder let summary: Summary
  @ViewBuilder let details: Details
  @ViewBuilder let actions: Actions

  var body: some View {
    Section {
      if isBeside {
        TodaySuggestionCard {
          details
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
          SuggestionViewButton(label: label, action: open)
        }
        .listRowSeparator(.hidden)
      }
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
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(\.scenePhase) private var scenePhase

  let request: TodayView.UploadRequest
  /// Answered here, it thanks the learner while they stay and it's being read, whatever Today
  /// reads since.
  let answer: AnsweredUpload?
  /// Today's, with room for one piece: typed words, or one file, photo, link or long paste.
  let composer: MaterialComposer
  /// Today's, ended as its visit ends; true once Not now saved.
  let dismissal: VisitRequest<Bool>
  /// Opens `TodayUploadRequestSheet`, which Today presents from above its list.
  let open: () -> Void
  let onAnswered: (AttachedSource) -> Void
  /// Once reading the answer ends: readable, or with nothing to read on it.
  let onRead: (SourceReadStatus) -> Void

  private var answered: Bool {
    answer.map { !$0.isUnreadable } ?? false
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
            TodayPromptSection(
              mark: "doc.text.magnifyingglass",
              label: Text("Upload", tableName: "Today", comment: "Opens the document request"),
              failed: dismissal.outcome == false, open: open
            ) {
              if let unreadableTitle = request.unreadableTitle(answer) {
                Text(LocalizedStringResource.unreadableMaterial(title: unreadableTitle))
                  .lineLimit(nil)
              } else {
                Text(request.title)
              }
            } details: {
              TodayUploadForm(
                request: request, answer: answer, composer: composer, dismissal: dismissal,
                picker: picker, onAnswered: onAnswered)
            } actions: {
              TodayUploadNotNow(request: request, composer: composer, dismissal: dismissal)
            }
          }
        }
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

  private var thanks: String {
    String(
      localized: "Thanks. We’re reading it now, and your plan will update in a few minutes.",
      table: "Today", comment: "After the learner uploaded the document research asked for")
  }
}

/// The ask in its sheet. Today presents it from above its list: presented by the row, it was drawn
/// again as the keyboard resized the list, which dropped the box's focus.
struct TodayUploadRequestSheet: View {
  let request: TodayView.UploadRequest
  let answer: AnsweredUpload?
  let composer: MaterialComposer
  let dismissal: VisitRequest<Bool>
  let onAnswered: (AttachedSource) -> Void

  var body: some View {
    SuggestionSheet {
      SuggestionSheetBody(
        note: dismissal.outcome == false ? BarNote(SuggestionSaveError.message) : nil,
        tracksInsets: false
      ) {
        TodayUploadForm(
          request: request, answer: answer, composer: composer, dismissal: dismissal,
          onAnswered: onAnswered)
      } actions: {
        TodayUploadNotNow(request: request, composer: composer, dismissal: dismissal)
      }
    }
    .zoonkSheet()
  }
}

private struct TodayUploadForm: View {
  @Environment(TodayStore.self) private var store
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SettingsStore.self) private var settings
  @Environment(\.isInSuggestionSheet) private var isInSheet

  let request: TodayView.UploadRequest
  let answer: AnsweredUpload?
  let composer: MaterialComposer
  let dismissal: VisitRequest<Bool>
  var picker: Binding<MaterialPick?>?
  let onAnswered: (AttachedSource) -> Void

  var body: some View {
    let unreadableTitle = request.unreadableTitle(answer)

    SuggestionHeader(Text(request.title))
    if unreadableTitle == nil,
      !learner.atUploadsLimit(for: composer, allowance: settings.allowance.value)
    {
      SuggestionDescription(Text(request.description))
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
      limit: PastedMaterial.maxTextLength, style: isInSheet ? .sheetText : .meta,
      returnKey: .send, uploadLabel: Text(request.action), picker: picker,
      isReadOnly: composer.isSending,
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
}

private struct TodayUploadNotNow: View {
  @Environment(TodayStore.self) private var store

  let request: TodayView.UploadRequest
  let composer: MaterialComposer
  let dismissal: VisitRequest<Bool>

  var body: some View {
    BusyButton(isBusy: dismissal.isRunning, action: dismiss) {
      Text("Not now", tableName: "Today", comment: "Dismisses the ask for a document")
    }
    .buttonStyle(.outline)
    .disabled(composer.isSending)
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
}

extension TodayView.UploadRequest {
  /// The upload that last answered it with nothing to read on it, by name.
  fileprivate func unreadableTitle(_ answer: AnsweredUpload?) -> String? {
    if let answer, answer.isUnreadable {
      answer.source.title ?? ""
    } else {
      unreadableUpload?.title
    }
  }

  private var isNotice: Bool { examDocument == .notice }

  fileprivate var title: String {
    switch (reason, goalKind) {
    case (.classMaterial, _):
      String(
        localized: "Add your class material", table: "Today",
        comment: "Asks for a class's material, since the teacher's test isn't published")
    case (_, let kind) where kind != .exam:
      String(
        localized: "We couldn’t find the official source", table: "Today",
        comment: "Research found no official source for the goal")
    case (.unverified, _):
      String(
        localized: "We couldn’t confirm your exam’s details", table: "Today",
        comment: "What research found didn't match the exam")
    case (.noOfficialSource, _):
      isNotice
        ? String(
          localized: "We couldn’t find the official notice", table: "Today",
          comment: "Research found no exam notice")
        : String(
          localized: "We couldn’t find the official guide", table: "Today",
          comment: "Research found no official guide for a language certificate")
    }
  }

  fileprivate var description: String {
    switch (reason, goalKind) {
    case (.classMaterial, _):
      String(
        localized:
          "Your teacher’s test isn’t published anywhere. Upload the slides, notes or list of topics so your plan follows your class.",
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

  fileprivate var action: String {
    if reason == .classMaterial {
      return String(
        localized: "Upload your material", table: "Today",
        comment: "Opens the ways to add a class's material")
    }

    if goalKind != .exam {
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
          } details: {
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
      } details: {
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

/// Main's `TodayProfileQuestion`: one quiet row in the notice slot, the question as its title and
/// what the answer is for under it. It opens the question with Skip.
struct TodayProfileQuestionSection: View {
  let goalID: String
  let question: ProfileQuestion

  @Environment(AppRouter.self) private var router

  /// These change how every lesson is written; the rest pick what its examples are about.
  private static let lessonQuestions: Set<ProfileQuestion> = [
    .addressForm, .conditions, .learningSupport,
  ]

  var body: some View {
    Section {
      Button {
        router.present(.profileQuestion(goalId: goalID, question: question))
      } label: {
        ListRow(ProfileCopy.title(question), description: description) {
          RowSymbol("person")
        }
        .disclosureChevron()
      }
      .foregroundStyle(.primary)
    }
  }

  private var description: Text {
    Self.lessonQuestions.contains(question)
      ? Text(
        "For your lessons", tableName: "Today",
        comment:
          "Under a question about the learner: what the answer is used for, how lessons are written."
      )
      : Text(
        "For your examples", tableName: "Today",
        comment:
          "Under a question about the learner: what the answer is used for, picking the examples in lessons."
      )
  }
}
