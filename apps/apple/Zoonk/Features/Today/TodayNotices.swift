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
  let choice: TodayView.ExamChoice?
  /// Today's, kept above the panes with the options ticked, so folding keeps both.
  let editor: PlanEditor?
  @Binding var draft: [String]
  let open: () -> Void
  let pick: ([String]) -> Void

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
      TodayPromptSection(
        mark: "signpost.right",
        label: Text("Choose", tableName: "Plan", comment: "Opens an exam choice's options"),
        failed: editor?.failed == true, open: open
      ) {
        Text.examChoiceQuestion(choice)
      } details: {
        TodayExamChoiceOptions(
          choice: choice, isSaving: editor?.isSaving == true, draft: $draft, pick: pick)
      } actions: {
        TodayExamChoiceSave(
          choice: choice, isSaving: editor?.isSaving == true, draft: draft, pick: pick)
      }
    }
  }

  @ViewBuilder
  private var failure: some View {
    if editor?.failed == true {
      FailureLine(message: .didntSave)
        .typeStyle(.note)
    } else if editor?.undoRefused == true {
      UndoRefusedLine()
    }
  }
}

struct TodayExamChoiceSheet: View {
  let choice: TodayView.ExamChoice
  let editor: PlanEditor?
  @Binding var draft: [String]
  let pick: ([String]) -> Void

  var body: some View {
    TodayPromptSheet(failed: editor?.failed == true) {
      TodayExamChoiceOptions(
        choice: choice, isSaving: editor?.isSaving == true, draft: $draft, pick: pick)
    } actions: {
      TodayExamChoiceSave(
        choice: choice, isSaving: editor?.isSaving == true, draft: draft, pick: pick)
    }
  }
}

private struct TodayExamChoiceOptions: View {
  let choice: TodayView.ExamChoice
  let isSaving: Bool
  @Binding var draft: [String]
  let pick: ([String]) -> Void

  var body: some View {
    SuggestionHeader(Text.examChoiceQuestion(choice))
    ExamChoiceAnswers(
      group: choice.group, options: choice.options, take: choice.take,
      unavailable: choice.unavailable, draft: $draft, choose: pick
    )
    .disabled(isSaving)
  }
}

private struct TodayExamChoiceSave: View {
  let choice: TodayView.ExamChoice
  let isSaving: Bool
  let draft: [String]
  let pick: ([String]) -> Void

  var body: some View {
    if choice.take > 1 {
      Button {
        pick(draft)
      } label: {
        Text("Save", tableName: "Plan", comment: "Saves the options picked for an exam's choice")
      }
      .mainActionUnlessBarHoldsOne()
      .disabled(draft.isEmpty || isSaving)
    }
  }
}

extension Text {
  fileprivate static func examChoiceQuestion(_ choice: TodayView.ExamChoice) -> Text {
    examChoiceQuestion(group: choice.group, take: choice.take, unavailable: choice.unavailable)
  }
}

private struct TodayPromptSheet<Details: View, Actions: View>: View {
  var failed = false
  var tracksInsets = true
  @ViewBuilder let details: Details
  @ViewBuilder let actions: Actions

  var body: some View {
    SuggestionSheet {
      SuggestionSheetBody(
        note: failed ? BarNote(.didntSave) : nil, tracksInsets: tracksInsets
      ) {
        details
      } actions: {
        actions
      }
    }
    .zoonkSheet()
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

struct TodayUploadRequestSheet: View {
  let request: TodayView.UploadRequest
  let answer: AnsweredUpload?
  let composer: MaterialComposer
  let dismissal: VisitRequest<Bool>
  let onAnswered: (AttachedSource) -> Void

  var body: some View {
    TodayPromptSheet(failed: dismissal.outcome == false, tracksInsets: false) {
      TodayUploadForm(
        request: request, answer: answer, composer: composer, dismissal: dismissal,
        onAnswered: onAnswered)
    } actions: {
      TodayUploadNotNow(request: request, composer: composer, dismissal: dismissal)
    }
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

    MaterialBoxNotes(composer: composer, isMaterialOnly: true)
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
    case (.classMaterial, let kind) where kind != .exam:
      String(localized: OwnMaterialCopy.title)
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
    case (.classMaterial, let kind) where kind != .exam:
      String(localized: OwnMaterialCopy.line)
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
  let offer: FocusTestSummary.Size?
  /// Kept by Today for the visit, since Today stops holding the suggestion once it's dismissed;
  /// true once Not now saved.
  let dismissal: VisitRequest<Bool>
  let open: () -> Void
  let start: () -> Void
  let dismiss: () -> Void

  private var dismissed: Bool { dismissal.outcome == true }

  var body: some View {
    if dismissed || offer != nil {
      Group {
        if dismissed {
          Section {
            TodayAnswer(text: String(localized: Self.noted), mark: "scope") { EmptyView() }
          }
        } else if let offer {
          TodayPromptSection(mark: "scope", failed: dismissal.outcome == false, open: open) {
            Text(
              "The Focus test shows what to study most.", tableName: "Today",
              comment: "Today's suggestion of the Focus test, in one line")
          } details: {
            TodayFocusTestDetails(offer: offer)
          } actions: {
            TodayFocusTestActions(isDismissing: dismissal.isRunning, start: start, dismiss: dismiss)
          }
        }
      }
      .announcesStatus(dismissed ? String(localized: Self.noted) : nil)
    }
  }

  private static let noted = LocalizedStringResource(
    "You can take the test from your plan.", table: "Today",
    comment: "After the learner dismissed Today's suggestion of the Focus test")
}

struct TodayFocusTestSheet: View {
  let offer: FocusTestSummary.Size
  let dismissal: VisitRequest<Bool>
  let start: () -> Void
  let dismiss: () -> Void

  var body: some View {
    TodayPromptSheet(failed: dismissal.outcome == false) {
      TodayFocusTestDetails(offer: offer)
    } actions: {
      TodayFocusTestActions(isDismissing: dismissal.isRunning, start: start, dismiss: dismiss)
    }
  }
}

private struct TodayFocusTestDetails: View {
  let offer: FocusTestSummary.Size

  var body: some View {
    SuggestionHeader(Text(FocusTestCopy.title(findsFocus: true)))

    SuggestionDescription(
      Text(
        "A \(studyDuration(minutes: offer.minutes)) test shows what you already know, so more of your time goes to what you need most. It never removes a subject.",
        tableName: "Today",
        comment:
          "What the Focus test is and why, on Today; the argument is how long it takes, such as \"15 min\""
      ))
  }
}

private struct TodayFocusTestActions: View {
  let isDismissing: Bool
  let start: () -> Void
  let dismiss: () -> Void

  var body: some View {
    SuggestionActions {
      Button(action: start) {
        Text(FocusTestCopy.start)
      }
      .mainActionUnlessBarHoldsOne()
      .disabled(isDismissing)
    } other: {
      BusyButton(isBusy: isDismissing, action: dismiss) {
        Text(FocusTestCopy.notNow)
      }
      .buttonStyle(.outline)
    }
  }
}

/// The exam's last days and "How did it go?", a suggestion like the others: its line, then a sheet
/// with the day's checklist and the way to the exam.
struct TodayExamMomentSection: View {
  let moment: ExamMoment
  /// Kept above the panes while the learner stays, as the Exam screen keeps its own.
  @Binding var checked: Set<ExamView.ChecklistItem>
  let open: () -> Void
  let openExam: () -> Void

  var body: some View {
    let words = moment.words

    TodayPromptSection(mark: moment.icon, label: moment.openLabel, open: open) {
      Text(words.title)
    } details: {
      TodayExamMomentDetails(moment: moment, words: words, checked: $checked)
    } actions: {
      TodayExamMomentAction(moment: moment, openExam: openExam)
    }
  }
}

struct TodayExamMomentSheet: View {
  let moment: ExamMoment
  @Binding var checked: Set<ExamView.ChecklistItem>
  let openExam: () -> Void

  var body: some View {
    TodayPromptSheet {
      TodayExamMomentDetails(moment: moment, words: moment.words, checked: $checked)
    } actions: {
      TodayExamMomentAction(moment: moment, openExam: openExam)
    }
  }
}

private struct TodayExamMomentDetails: View {
  let moment: ExamMoment
  let words: ExamMoment.Words
  @Binding var checked: Set<ExamView.ChecklistItem>

  var body: some View {
    SuggestionHeader(Text(words.title))

    if let day = moment.dayFacts {
      FactSegments(facts: day)
        .typeStyle(.data)
    }

    if let body = words.body {
      SuggestionDescription(Text(body))
    }

    if !moment.checklist.isEmpty {
      ExamChecklistRows(items: moment.checklist, checked: $checked)

      ExamToolsLine(tools: moment.tools)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
  }
}

/// Main's `CompanyLessonsNotice`: a company's month reached its limit, and the day its lessons are
/// back.
struct CompanyLessonsNotice: View {
  let company: Brand
  let backAt: Date

  var body: some View {
    MarkedRow(alignment: .center, stackedSpacing: 8) {
      CompanyMark(company, size: 28)
    } content: {
      Text(
        "Lessons from \(company.name) are back on \(PlanDate.moment(backAt, .sentence, year: .never))",
        tableName: "Today",
        comment:
          "Title when a company paid for as many lessons as it wanted to this month. The first value is its name and the second the day it pays for lessons again, like “January 1”."
      )
      .typeStyle(.rowTitle)
      .foregroundStyle(Color(.foreground))
      .frame(maxWidth: .infinity, alignment: .leading)
    } end: {
      EmptyView()
    }
    .noticeCard()
    .listRowSeparator(.hidden)
    .listBlock()
  }
}

private struct TodayExamMomentAction: View {
  let moment: ExamMoment
  let openExam: () -> Void

  var body: some View {
    Button(action: openExam) {
      moment.openLabel
    }
    .mainActionUnlessBarHoldsOne()
  }
}

extension ExamMoment {
  fileprivate var openLabel: Text {
    stage == .afterExam
      ? Text(
        "Add your result", tableName: "Today",
        comment: "Opens the exam to add the official result")
      : Text("See your exam", tableName: "Today", comment: "Opens the exam")
  }
}
