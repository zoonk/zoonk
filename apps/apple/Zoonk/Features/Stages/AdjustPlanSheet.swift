import SwiftUI

/// Main's `PlanEditor`: the plan's content choices, each saved at once. An exam keeps its date and
/// "Keep studying after the exam".
struct AdjustPlanSheet: View {
  enum Section: Hashable, Identifiable {
    /// Whom the lessons are written for.
    case audience
    case top

    var id: Self { self }
  }

  @Environment(\.dismiss) private var dismiss
  @Environment(\.legibilityWeight) private var legibility
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var plans
  @State private var editor: PlanEditor
  @State private var audience = PlanAudienceVisit()
  @State private var changingBases = false
  @State private var showsUndoNotice = false
  @State private var listHeight: CGFloat?
  @State private var picker: GoalPicker?
  @State private var scriptSave = VisitRequest<Bool>()
  /// The alphabet being saved; nil while none is.
  @State private var savingScript: ReadingScript?
  /// The exam date's own sheet, presented from here so it lands over the editor.
  @State private var isPickingExamDate = false

  let goal: LearnerGoal
  let plan: GoalPlan
  let section: Section
  /// Closes the sheet, then opens sign-up.
  let createAccount: () -> Void

  init(
    goal: LearnerGoal, plan: GoalPlan, section: Section, store: PlanStore,
    createAccount: @escaping () -> Void
  ) {
    self.goal = goal
    self.plan = plan
    self.section = section
    self.createAccount = createAccount
    _editor = State(initialValue: PlanEditor(goalId: goal.id, store: store))
  }

  var body: some View {
    NavigationStack {
      ZoonkList {
        if section == .audience {
          PlanAudienceSection(goal: goal, visit: audience, createAccount: createAccount)
        }

        if let languageAim = plan.languageAim, !languageAim.choices.isEmpty {
          aimSection(languageAim)
        }

        if let focus = plan.languageFocus {
          focusSection(focus)
        }

        if goal.kind == .exam {
          PlanExamSettings(editor: editor, goal: goal, plan: plan, store: plans) {
            isPickingExamDate = true
          }
        }

        AdjustPlanSections(
          editor: editor, goal: goal, plan: plan, audience: section == .audience ? nil : audience,
          changeBases: { changingBases = true }, createAccount: createAccount
        ) {
          AdjustPlanLanguageSections(
            goal: goal, open: { picker = $0 }, savingScript: savingScript, pickScript: saveScript)
        }

        // At the foot, as main's: over the settings, every save pushed them down under the finger.
        PlanEditorLatestSection(editor: editor)
      }
      .disabled(editor.isSaving)
      .announcesStatus(PlanEditorLatestSection.announcement(of: editor.latest))
      .sheetListHeight(settingsHeight)
      .navigationTitle(
        Text("Adjust plan", tableName: "Plan", comment: "Opens the plan's settings to change them")
      )
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
      .toolbar {
        if case .applied(let change, let sentence) = editor.latest, change.canUndo,
          !editor.undoRefused
        {
          ToolbarItem(placement: .topBarLeading) {
            Button {
              editor.run {
                await editor.undo()
                showsUndoNotice = editor.undoRefused || editor.failed
                editor.failed = false
              }
            } label: {
              Label {
                Text("Undo", tableName: "Plan", comment: "Undoes the latest plan change")
              } icon: {
                Image(systemName: "arrow.uturn.backward")
              }
            }
            .accessibilityValue(Text(sentence))
            .disabled(editor.isSaving)
          }
        }
        if editor.isSaving {
          ToolbarItem(placement: .status) {
            ProgressView()
          }
        }
      }
      .saveFailedAlert(isPresented: failed)
      .alert(
        Text(
          editor.undoRefused
            ? UndoRefusedLine.message
            : LocalizedStringResource("Couldn’t undo. Try again.", table: "Settings")),
        isPresented: $showsUndoNotice
      ) {}
      .reportsShownFailure(.change, when: showsUndoNotice && !editor.undoRefused)
    }
    .presentationDetents([listHeight.map { .height($0) } ?? .large])
    .presentsSheet(isPresented: $changingBases) {
      if let bases = plan.bases {
        NavigationStack {
          PlanBasesView(editor: editor, goal: goal, plan: plan, bases: bases)
            .sheetClose { changingBases = false }
        }
        .zoonkSheet()
      }
    }
    .presentsSheet(item: $picker) { picker in
      GoalPickerSheet(picker: picker, goal: goal)
        .zoonkSheet()
    }
    .presentsSheet(isPresented: $isPickingExamDate) {
      if let examDate = plan.examDate {
        ExamDateSheet(goalId: goal.id, plan: plan, examDate: examDate, store: plans)
          .zoonkSheet()
      }
    }
    .onDisappear {
      editor.cancel()
      audience.leave()
      scriptSave.leave()
    }
  }

  /// Let the learner unfold more tools without a save or its note moving the settings.
  private var settingsHeight: Binding<CGFloat?> {
    Binding {
      listHeight
    } set: { next in
      if editor.latest == nil, let next {
        listHeight = max(listHeight ?? 0, next)
      }
    }
  }

  private var failed: Binding<Bool> {
    Binding {
      // The Prerequisites sheet says its own over this one.
      (editor.failed && !changingBases) || audience.save.outcome == false
        || scriptSave.outcome == false
    } set: { isShown in
      if !isShown {
        editor.failed = false
        audience.save.outcome = nil
        scriptSave.outcome = nil
      }
    }
  }

  /// Saved on the learner, not as a plan change: the lessons stay, read in the other alphabet.
  private func saveScript(_ script: ReadingScript, language: String) {
    savingScript = script

    scriptSave.run { [learner] in
      await learner.setReadingScript(script, language: language)
    } then: { _ in
      savingScript = nil
    }
  }

  /// Main's `PlanAim`: how far a language course goes, applied with the editor's summary and Undo.
  private func aimSection(_ languageAim: LanguageAimView) -> some View {
    SwiftUI.Section {
      ForEach(languageAim.choices, id: \.aim) { choice in
        aimRow(
          choice, name: languageAim.name(of: choice.aim), isPicked: choice.aim == languageAim.aim)
      }
    } header: {
      SectionTitle(Text(languageAim.title))
    }
  }

  private func aimRow(_ choice: LanguageAimView.Choice, name: String, isPicked: Bool) -> some View {
    ChoiceRow(isPicked: isPicked) {
      guard !isPicked else {
        return
      }

      editor.run { await editor.change([.aim(choice.aim)]) }
    } words: {
      ChoiceWords(
        title: Text(aimName: name, style: ChoiceWords.titleStyle, legibility: legibility),
        detail: nil)
    }
  }

  /// Main's `PlanLanguageFocus`: what a language plan practices most. Only a tap applies one.
  private func focusSection(_ focus: LanguageFocus) -> some View {
    let callsRequirePlus = plan.access?.callsRequirePlus ?? false

    return SwiftUI.Section {
      ForEach(LanguageFocus.allCases, id: \.self) { choice in
        ChoiceRow(isPicked: choice == focus) {
          guard choice != focus else {
            return
          }

          editor.run { await editor.change([.languageFocus(choice)]) }
        } words: {
          ChoiceWords(
            title: Text(choice.name),
            detail: choice.detail(callsRequirePlus: callsRequirePlus).map { Text($0) })
        }
      }
    } header: {
      SectionTitle(Text(LanguageFocus.title))
    }
  }
}

struct PlanEditorLatestSection: View {
  let editor: PlanEditor

  var body: some View {
    if let latest = editor.latest {
      Section {
        if case .applied(let change, let sentence) = latest {
          VStack(alignment: .leading, spacing: 6) {
            Text(sentence)
              .typeStyle(.body.weight(.semibold))

            PlanEffectDiff(effect: change.effect, title: sentence)
          }
        } else if let line = Self.line(of: latest) {
          Text(line)
        }
      }
    }
  }

  static func announcement(of latest: PlanEditor.Latest?) -> String? {
    guard case .applied(let change, let sentence) = latest else {
      return latest.flatMap(line)
    }

    return [
      sentence, PlanChangeEffect.consequence(change.effect),
    ]
    .compactMap(\.self).joinedSentences()
  }

  private static func line(of latest: PlanEditor.Latest) -> String? {
    switch latest {
    case .undone:
      String(
        localized: "Undone. Your plan is back as it was.", table: "Plan",
        comment: "Says the latest plan change was undone")
    case .saved(let sentence):
      sentence
    case .unchanged(let sentence):
      sentence
        ?? String(
          localized: "Your plan already works that way.", table: "Plan",
          comment: "Says a change wasn't needed")
    case .invalid(let sentence):
      sentence
        ?? String(
          localized: "That change doesn’t fit your plan.", table: "Plan",
          comment: "Says the API refused a plan change")
    case .applied:
      nil
    }
  }
}
