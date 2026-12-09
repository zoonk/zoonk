import SwiftUI

/// Main's `PlanEditor`: the plan's content choices, each saved at once. An exam keeps its date and
/// "Keep studying after the exam".
struct AdjustPlanSheet: View {
  enum Section: Hashable, Identifiable {
    /// Whom the lessons are written for.
    case audience
    /// One of the exam's choices, by its group.
    case choice(String)
    case focus
    /// A language plan's activities.
    case practice
    case top

    var id: Self { self }
  }

  @Environment(\.dismiss) private var dismiss
  @Environment(\.legibilityWeight) private var legibility
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var plans
  @State private var editor: PlanEditor
  @State private var audience = PlanAudienceVisit()
  @State private var picker: GoalPicker?
  @State private var scriptSave = VisitRequest<Bool>()
  /// The alphabet being saved; nil while none is.
  @State private var savingScript: ReadingScript?
  /// The exam date's own sheet, presented from here so it lands over the editor.
  @State private var isPickingExamDate = false

  let goal: LearnerGoal
  let plan: GoalPlan
  let section: Section

  init(goal: LearnerGoal, plan: GoalPlan, section: Section, store: PlanStore) {
    self.goal = goal
    self.plan = plan
    self.section = section
    _editor = State(initialValue: PlanEditor(goalId: goal.id, store: store))
  }

  var body: some View {
    NavigationStack {
      ScrollViewReader { proxy in
        ZoonkList {
          if let languageAim = plan.languageAim, !languageAim.choices.isEmpty {
            aimSection(languageAim)
          }

          if let focus = plan.languageFocus {
            focusSection(focus)
          }

          if goal.kind == .exam, let examDate = plan.examDate {
            SwiftUI.Section {
              ExamDateRow(examDate: examDate) { isPickingExamDate = true }

              SettingToggle(
                isOn: Binding(
                  get: { plan.keepsStudying },
                  set: { on in editor.run { await editor.change([.fullCourse(on)]) } }),
                title: Text(
                  "Keep studying after the exam", tableName: "Plan",
                  comment: "Setting: the plan goes on after the exam"),
                systemImage: "figure.walk")
            }
          }

          AdjustPlanSections(editor: editor, goal: goal, plan: plan, audience: audience) {
            AdjustPlanLanguageSections(
              goal: goal, open: { picker = $0 }, savingScript: savingScript, pickScript: saveScript)
          }

          // At the foot, as main's: over the settings, every save pushed them down under the finger.
          PlanEditorLatestSection(editor: editor)
        }
        .disabled(editor.isSaving)
        .announcesStatus(PlanEditorLatestSection.announcement(of: editor.latest))
        .onAppear {
          if section != .top {
            proxy.scrollTo(section, anchor: .top)
          }
        }
      }
      .navigationTitle(
        Text("Adjust plan", tableName: "Plan", comment: "Opens the plan's settings to change them")
      )
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
      .toolbar {
        if editor.isSaving {
          ToolbarItem(placement: .status) {
            ProgressView()
          }
        }
      }
      .alert(
        Text("Couldn't save", tableName: "Plan", comment: "Title of an error saving the plan"),
        isPresented: failed
      ) {
      } message: {
        Text(
          "Check your connection and try again.", tableName: "Plan",
          comment: "Explains a failed save")
      }
    }
    .presentationDetents([.medium, .large])
    .sheet(item: $picker) { picker in
      GoalPickerSheet(picker: picker, goal: goal)
        .zoonkSheet()
    }
    .sheet(isPresented: $isPickingExamDate) {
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

  private var failed: Binding<Bool> {
    Binding {
      editor.failed || audience.save.outcome == false || scriptSave.outcome == false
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

/// Main's editor note: what the change did, its consequence and "All changes", how it applies,
/// and Undo while the change is the plan's latest.
struct PlanEditorLatestSection: View {
  let editor: PlanEditor

  var body: some View {
    if let latest = editor.latest {
      Section {
        if case .applied(let change, let sentence) = latest {
          VStack(alignment: .leading, spacing: 6) {
            Text(sentence)
              .typeStyle(.body.weight(.semibold))

            PlanEffectDiff(effect: change.effect)

            if let applied = PlanChangeWords.appliedLine(
              switchesAudience: change.effect?.audience != nil)
            {
              Text(applied)
                .typeStyle(.note)
                .foregroundStyle(.mutedForeground)
            }
          }

          if change.canUndo {
            Button {
              editor.run { await editor.undo() }
            } label: {
              Text("Undo", tableName: "Plan", comment: "Undoes the latest plan change")
            }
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
      PlanChangeWords.appliedLine(switchesAudience: change.effect?.audience != nil),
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
    case .unchanged(let sentence, _):
      sentence
        ?? String(
          localized: "Your plan already works that way.", table: "Plan",
          comment: "Says a change wasn't needed")
    case .invalid:
      String(
        localized: "That change doesn't fit your plan.", table: "Plan",
        comment: "Says the API refused a plan change")
    case .applied:
      nil
    }
  }
}
