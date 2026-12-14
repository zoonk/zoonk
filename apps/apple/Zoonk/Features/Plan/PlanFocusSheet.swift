import SwiftUI

/// Main's `FocusRow`: which of an exam's subjects come first, in the list of the exam's settings.
/// A plan of one subject has none to put before others.
struct PlanFocusRow: View {
  @State private var isOpen = false

  let goal: LearnerGoal
  let plan: GoalPlan
  let store: PlanStore

  var body: some View {
    if plan.focusChoices.count > 1 {
      Button {
        isOpen = true
      } label: {
        // Names too long to sit beside the title go under it, so the title never squeezes.
        ViewThatFits(in: .horizontal) {
          ListRow(title) {
            Image(systemName: "target")
          } trailing: {
            Text(verbatim: names)
          }

          ListRow(title, description: Text(verbatim: names)) {
            Image(systemName: "target")
          }
        }
        .disclosureChevron()
      }
      .sheet(isPresented: $isOpen) {
        PlanFocusSheet(goal: goal, plan: plan, store: store)
          .zoonkSheet()
      }
    }
  }

  private var title: Text {
    Text("Where to focus", tableName: "Plan", comment: "Setting: the subjects to focus on")
  }

  private var names: String {
    let focused = plan.focusChoices.filter(\.focused).map(\.name)

    guard !focused.isEmpty else {
      return String(
        localized: "Not set", table: "Plan", comment: "The focus row while no subject comes first")
    }

    return focused.formatted(.list(type: .and, width: .narrow))
  }
}

struct PlanFocusArrival: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(PlanStore.self) private var store

  let goalId: String?

  var body: some View {
    FocusGoal(goalId: goalId) { goal in
      let plan = store.plan(goalId: goal.id)

      Group {
        if let read = plan.value, read.plan.ready {
          PlanFocusSheet(goal: goal, plan: read.plan, store: store)
        } else if case .failed(let error) = plan.state {
          PracticeLoadFailureView(error: error, reports: nil) { Task { await plan.refresh() } }
        } else if plan.state.hasContent {
          Color.clear.task { dismiss() }
        } else {
          ProgressView()
        }
      }
      .loads(plan, refreshable: false)
    }
  }
}

extension GoalPlan {
  /// The subjects a focus picks from: each kept area that isn't part of another.
  var focusChoices: [Area] {
    areas.filter { !$0.skipped && $0.partOf == nil }
  }
}

/// Main's `FocusSheet`: the Focus test that suggests the subjects, the subjects to pick and Save.
/// A saved change shows what it did, with Undo, until the learner closes it.
struct PlanFocusSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @State private var editor: PlanEditor
  @State private var picked: Set<String>?

  let goal: LearnerGoal
  let plan: GoalPlan
  /// False where the Focus test itself opened the sheet.
  var showsTest = true

  init(goal: LearnerGoal, plan: GoalPlan, store: PlanStore, showsTest: Bool = true) {
    self.goal = goal
    self.plan = plan
    self.showsTest = showsTest
    _editor = State(initialValue: PlanEditor(goalId: goal.id, store: store))
  }

  var body: some View {
    let subtitle =
      learner.summary.value?.activeGoalID == goal.id ? nil : Text(verbatim: goal.displayName)
    let choices = plan.focusChoices
    let focused = Set(choices.filter(\.focused).map(\.name))
    let selection = picked ?? focused
    let areas = choices.map(\.name).filter { selection.contains($0) }
    let applied: AppliedPlanChange? =
      if case .applied(let change, _) = editor.latest { change } else { nil }

    NavigationStack {
      ZoonkList {
        if case .applied(let change, let sentence) = editor.latest {
          appliedSection(change, sentence: sentence)
        } else {
          Section {
            if showsTest, let focusTest = plan.focusTest {
              testRow(focusTest)
            }

            ForEach(choices) { area in
              pick(area, selection: selection)
            }
          } header: {
            if subtitle == nil {
              Text(
                "The subjects you pick come first.", tableName: "Plan",
                comment:
                  "Under 'Where to focus', over the exam's subjects to pick from: the plan studies the picked ones before the others"
              )
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
              .textCase(nil)
            }
          }

          PlanEditorLatestSection(editor: editor)
        }
      }
      .disabled(editor.isSaving)
      .announcesStatus(PlanEditorLatestSection.announcement(of: editor.latest))
      .navigationTitle(
        Text("Where to focus", tableName: "Plan", comment: "Setting: the subjects to focus on")
      )
      .modifier(PlanSheetSubtitle(text: subtitle))
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
      .bottomBar {
        if let applied {
          if applied.canUndo {
            BusyButton(isBusy: editor.isSaving, action: { editor.run { await undo() } }) {
              Label {
                Text("Undo", tableName: "Plan", comment: "Undoes the latest plan change")
              } icon: {
                Image(systemName: "arrow.uturn.backward")
              }
            }
            .buttonStyle(.outline)
          }

          Button {
            dismiss()
          } label: {
            Text(
              LocalizedStringResource(
                "closeFocus", defaultValue: "Done", table: "Plan",
                comment: "[button] Closes the focus once its change is saved"))
          }
          .buttonStyle(.mainAction)
        } else {
          BusyButton(isBusy: editor.isSaving, action: { editor.run { await focus(on: areas) } }) {
            if selection.isEmpty, !focused.isEmpty {
              Text(
                "Remove focus", tableName: "Plan",
                comment: "Saves no subject to focus on, so the plan has no focus")
            } else {
              Text("Save", tableName: "Plan", comment: "Saves the subjects to focus on")
            }
          }
          .buttonStyle(.mainAction)
          .disabled(selection == focused || editor.changedNothing([.focusAreas(areas)]))
        }
      }
      .saveFailedAlert(
        isPresented: Binding(get: { editor.failed }, set: { editor.failed = $0 }))
    }
    .presentationDetents([.large])
    .onDisappear { editor.cancel() }
  }

  /// Main's `PlanChangeApplied`: what the change did and what it moved.
  private func appliedSection(_ change: AppliedPlanChange, sentence: String) -> some View {
    Section {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        Image(systemName: "scope")
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)

        VStack(alignment: .leading, spacing: 6) {
          Text(sentence)
            .typeStyle(.body.weight(.medium))

          PlanEffectDiff(effect: change.effect)

          if editor.undoRefused {
            UndoRefusedLine()
          }
        }
      }
    }
  }

  /// Back as it was, so the sheet has nothing left to show.
  private func undo() async {
    await editor.undo()

    if editor.latest == .undone {
      dismiss()
    }
  }

  private func testRow(_ focusTest: FocusTestSummary) -> some View {
    Button {
      dismiss()
      router.open(.focusTest(goalId: goal.id))
    } label: {
      ListRow(Text(FocusTestCopy.name), descriptionFacts: FocusTestCopy.planLine(focusTest)) {
        Image(systemName: "scope")
      }
      .disclosureChevron()
    }
    .buttonStyle(CardRowStyle())
    .cardRowInList()
  }

  private func pick(_ area: GoalPlan.Area, selection: Set<String>) -> some View {
    let isPicked = selection.contains(area.name)

    return ChoiceRow(picks: .several, isPicked: isPicked, isCard: true) {
      var next = selection
      if isPicked { next.remove(area.name) } else { next.insert(area.name) }
      picked = next
      editor.forgetUnsaved()
    } words: {
      areaWords(area, isPicked: isPicked)
    }
  }

  /// What the area holds, and once it's picked, the part of it the learner named.
  private func areaWords(_ area: GoalPlan.Area, isPicked: Bool) -> ChoiceWords {
    let parts = plan.areas.filter { !$0.skipped && $0.partOf == area.name }.map(\.name)

    return ChoiceWords(
      title: Text(verbatim: area.name),
      detail: parts.isEmpty
        ? nil : Text("Includes \(parts.formatted(.list(type: .and)))", tableName: "Plan"),
      note: isPicked ? area.focusPart.map { Text("Only \($0)", tableName: "Plan") } : nil)
  }

  private func focus(on areas: [String]) async {
    if await editor.focus(on: areas) {
      picked = nil
    }
  }
}

extension PlanEditor {
  /// Saves the subjects to focus on. True when the sheet's picks should start again from the plan:
  /// they saved, or the plan changed while the sheet was open (an exam's subjects renamed, say), so
  /// it refused names it no longer has and is read again. A pick that changed nothing stays, with
  /// main's words for why at the sheet's foot.
  func focus(on areas: [String]) async -> Bool {
    let saved = await change(
      [.focusAreas(areas)],
      unchanged: areas.isEmpty ? nil : { _ in Self.unchangedSentence(areas: areas) },
      refused: Self.refusedFocusSentence)

    if case .invalid = latest {
      return true
    }

    return saved
  }

  /// The plan already puts the chosen subjects as early as it can, so the focus moved nothing.
  private static func unchangedSentence(areas: [String]) -> String {
    let names = areas.formatted(.list(type: .and))

    return String(
      localized: "Nothing changed. Your plan already puts \(names) as early as it can.",
      table: "Plan",
      comment: "After saving a focus that moved nothing: the subjects the learner chose, as a list")
  }

  static var refusedFocusSentence: String {
    String(
      localized: "Your plan changed while this was open, so nothing was saved. Here it is now.",
      table: "Plan",
      comment:
        "Above Save in “Where to focus”, after the learner pressed it: their plan changed while the sheet was open (on another device, or its subjects were renamed), so nothing was saved and the list now shows what the plan holds."
    )
  }
}

private struct PlanSheetSubtitle: ViewModifier {
  let text: Text?

  func body(content: Content) -> some View {
    if let text {
      content.navigationSubtitle(text)
    } else {
      content
    }
  }
}
