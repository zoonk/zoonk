import SwiftUI

/// Main's `LearnChangeNotice`: a correction to the source material the goal follows.
struct LearnSourceChangeSection: View {
  let message: String
  @Environment(\.isPaneSplit) private var isBeside

  var body: some View {
    Section {
      if isBeside {
        LearnSuggestionCard {
          SuggestionHeader(
            Text("What changed", tableName: "Home", comment: "A change to the goal's sources"))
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

/// Main's `LearnExamChoice`: equal options, one under the other in their order. Once picked, it
/// says what the plan studies, with Undo.
struct LearnExamChoiceSection: View {
  let choice: LearnView.ExamChoice?
  /// Learn's, kept above the panes with the options ticked, so folding keeps both.
  let editor: PlanEditor?
  @Binding var draft: [String]
  let open: () -> Void
  let pick: ([String]) -> Void

  var body: some View {
    if let editor, case .applied(let change, let sentence) = editor.latest {
      Section {
        LearnAnswer(text: sentence, mark: "signpost.right") {
          if change.canUndo {
            BusyButton(isBusy: editor.isSaving, icon: .undo) {
              editor.run { await editor.undo() }
            } label: {
              Text("Undo", tableName: "Home", comment: "Undoes a plan change the learner applied")
            }
            .buttonStyle(.outline)
          }
        }

        failure
      }
    } else if let choice {
      let form = LearnExamChoiceSheet(choice: choice, editor: editor, draft: $draft, pick: pick)
      LearnPromptSection(
        mark: "signpost.right",
        label: Text("Choose", tableName: "Plan", comment: "Opens an exam choice's options"),
        failed: editor?.failed == true, open: open
      ) {
        Text.examChoiceQuestion(choice)
      } details: {
        form.options
      } actions: {
        form.save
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

struct LearnExamChoiceSheet: View {
  let choice: LearnView.ExamChoice
  let editor: PlanEditor?
  @Binding var draft: [String]
  let pick: ([String]) -> Void

  var body: some View {
    LearnPromptSheet(failed: editor?.failed == true) {
      options
    } actions: {
      save
    }
  }

  var options: some View {
    LearnExamChoiceOptions(
      choice: choice, isSaving: editor?.isSaving == true, draft: $draft, pick: pick)
  }

  var save: some View {
    LearnExamChoiceSave(
      choice: choice, isSaving: editor?.isSaving == true, draft: draft, pick: pick)
  }
}

private struct LearnExamChoiceOptions: View {
  let choice: LearnView.ExamChoice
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

private struct LearnExamChoiceSave: View {
  let choice: LearnView.ExamChoice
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
  fileprivate static func examChoiceQuestion(_ choice: LearnView.ExamChoice) -> Text {
    examChoiceQuestion(group: choice.group, take: choice.take, unavailable: choice.unavailable)
  }
}

private struct LearnPromptSheet<Details: View, Actions: View>: View {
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
private struct LearnPromptSection<Summary: View, Details: View, Actions: View>: View {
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
        LearnSuggestionCard {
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

private struct LearnAnswer<Action: View>: View {
  @Environment(\.isPaneSplit) private var isBeside
  let text: String
  let mark: String
  @ViewBuilder let action: Action

  var body: some View {
    Group {
      if isBeside {
        LearnSuggestionCard {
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

/// What the learner answered the upload request with, kept by Learn while they stay, with what
/// reading it found.
struct AnsweredUpload: Equatable {
  let request: LearnView.UploadRequest
  var source: AttachedSource

  /// Reading it found nothing, so the request asks again.
  var isUnreadable: Bool { source.readStatus == .unreadable }
}

/// Main's `UploadRequestClient`: research couldn't read the official document or class material,
/// so the learner can upload it, and research reads it instead, or dismiss the ask.
struct LearnUploadRequestSection: View {
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(\.scenePhase) private var scenePhase

  let request: LearnView.UploadRequest
  /// Answered here, it thanks the learner while they stay and it's being read, whatever Learn
  /// reads since.
  let answer: AnsweredUpload?
  /// Learn's, with room for one piece: typed words, or one file, photo, link or long paste.
  let composer: MaterialComposer
  /// Learn's, ended as its visit ends; true once Not now saved.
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
            LearnAnswer(text: thanks, mark: "doc.text.magnifyingglass") { EmptyView() }
          }
        } else {
          // A picker opened from the wide card stays presented when the card folds into a line.
          MaterialPicker(composer: composer, language: request.language) { picker in
            LearnPromptSection(
              mark: "doc.text.magnifyingglass",
              label: Text("Upload", tableName: "Home", comment: "Opens the document request"),
              failed: dismissal.outcome == false, open: open
            ) {
              if let unreadableTitle = request.unreadableTitle(answer) {
                Text(LocalizedStringResource.unreadableMaterial(title: unreadableTitle))
                  .lineLimit(nil)
              } else {
                Text(request.title)
              }
            } details: {
              LearnUploadForm(
                request: request, answer: answer, composer: composer, dismissal: dismissal,
                picker: picker, onAnswered: onAnswered)
            } actions: {
              LearnUploadNotNow(request: request, composer: composer, dismissal: dismissal)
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

  /// While the answered upload is read; once reading it ends, Learn keeps what it found, so a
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
      table: "Home", comment: "After the learner uploaded the document research asked for")
  }
}

struct LearnUploadRequestSheet: View {
  let request: LearnView.UploadRequest
  let answer: AnsweredUpload?
  let composer: MaterialComposer
  let dismissal: VisitRequest<Bool>
  let onAnswered: (AttachedSource) -> Void

  var body: some View {
    LearnPromptSheet(failed: dismissal.outcome == false, tracksInsets: false) {
      LearnUploadForm(
        request: request, answer: answer, composer: composer, dismissal: dismissal,
        onAnswered: onAnswered)
    } actions: {
      LearnUploadNotNow(request: request, composer: composer, dismissal: dismissal)
    }
  }
}

private struct LearnUploadForm: View {
  @Environment(LearnStore.self) private var store
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SettingsStore.self) private var settings
  @Environment(\.isInSuggestionSheet) private var isInSheet

  let request: LearnView.UploadRequest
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

private struct LearnUploadNotNow: View {
  @Environment(LearnStore.self) private var store

  let request: LearnView.UploadRequest
  let composer: MaterialComposer
  let dismissal: VisitRequest<Bool>

  var body: some View {
    BusyButton(isBusy: dismissal.isRunning, action: dismiss) {
      Text("Not now", tableName: "Home", comment: "Dismisses the ask for a document")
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

extension LearnView.UploadRequest {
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
        localized: "Add your class material", table: "Home",
        comment: "Asks for a class's material, since the teacher's test isn't published")
    case (_, let kind) where kind != .exam:
      String(
        localized: "We couldn’t find the official source", table: "Home",
        comment: "Research found no official source for the goal")
    case (.unverified, _):
      String(
        localized: "We couldn’t confirm your exam’s details", table: "Home",
        comment: "What research found didn't match the exam")
    case (.noOfficialSource, _):
      isNotice
        ? String(
          localized: "We couldn’t find the official notice", table: "Home",
          comment: "Research found no exam notice")
        : String(
          localized: "We couldn’t find the official guide", table: "Home",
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
        table: "Home", comment: "Why a class's material is asked for")
    case (_, let kind) where kind != .exam:
      String(
        localized: "Upload the official text or guide you study from so your lessons follow it.",
        table: "Home", comment: "Why the goal's official source is asked for")
    case (.unverified, _), (.noOfficialSource, _):
      isNotice
        ? String(
          localized: "Upload the official notice so your plan follows the real exam.",
          table: "Home", comment: "Why the exam notice is asked for")
        : String(
          localized: "Upload the official guide so your plan follows the real exam.",
          table: "Home", comment: "Why a language certificate's official guide is asked for")
    }
  }

  fileprivate var action: String {
    if reason == .classMaterial {
      return String(
        localized: "Upload your material", table: "Home",
        comment: "Opens the ways to add a class's material")
    }

    if goalKind != .exam {
      return String(
        localized: "Upload a document", table: "Home",
        comment: "Opens the ways to add the goal's official source")
    }

    return isNotice
      ? String(
        localized: "Upload the notice", table: "Home",
        comment: "Opens the ways to add the exam notice")
      : String(
        localized: "Upload the official guide", table: "Home",
        comment: "Opens the ways to add a language certificate's official guide")
  }
}

/// Main's `LearnFocusTest`: in a short exam plan's first week, the Focus test for a learner who
/// hasn't started it. Answered with "Not now", it stays while the learner is here to say what the
/// answer did; gone for any other reason, such as a test taken since, it's gone here too.
struct LearnFocusTestSection: View {
  let offer: FocusTestSummary.Size?
  /// Kept by Learn for the visit, since Learn stops holding the suggestion once it's dismissed;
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
            LearnAnswer(text: String(localized: Self.noted), mark: "scope") { EmptyView() }
          }
        } else if let offer {
          LearnPromptSection(mark: "scope", failed: dismissal.outcome == false, open: open) {
            Text(
              "The Focus test shows what to study most.", tableName: "Home",
              comment: "Learn's suggestion of the Focus test, in one line")
          } details: {
            LearnFocusTestDetails(offer: offer)
          } actions: {
            LearnFocusTestActions(isDismissing: dismissal.isRunning, start: start, dismiss: dismiss)
          }
        }
      }
      .announcesStatus(dismissed ? String(localized: Self.noted) : nil)
    }
  }

  private static let noted = LocalizedStringResource(
    "You can take the test from your plan.", table: "Home",
    comment: "After the learner dismissed Learn's suggestion of the Focus test")
}

struct LearnFocusTestSheet: View {
  let offer: FocusTestSummary.Size
  let dismissal: VisitRequest<Bool>
  let start: () -> Void
  let dismiss: () -> Void

  var body: some View {
    LearnPromptSheet(failed: dismissal.outcome == false) {
      LearnFocusTestDetails(offer: offer)
    } actions: {
      LearnFocusTestActions(isDismissing: dismissal.isRunning, start: start, dismiss: dismiss)
    }
  }
}

private struct LearnFocusTestDetails: View {
  let offer: FocusTestSummary.Size

  var body: some View {
    SuggestionHeader(Text(FocusTestCopy.title(findsFocus: true)))

    SuggestionDescription(
      Text(
        "A \(studyDuration(minutes: offer.minutes)) test shows what you already know, so more of your time goes to what you need most. It never removes a subject.",
        tableName: "Home",
        comment:
          "What the Focus test is and why, on Learn; the argument is how long it takes, such as \"15 min\""
      ))
  }
}

private struct LearnFocusTestActions: View {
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
struct LearnExamMomentSheet: View {
  let moment: ExamMoment
  @Binding var checked: Set<ExamView.ChecklistItem>
  let openExam: () -> Void

  var body: some View {
    LearnPromptSheet {
      SuggestionHeader(Text(moment.title))
      ExamChecklistRows(items: moment.checklist, checked: $checked)
      ExamToolsLine(tools: moment.tools)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    } actions: {
      Button(action: openExam) { moment.openLabel }
        .mainActionUnlessBarHoldsOne()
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
        tableName: "Home",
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
