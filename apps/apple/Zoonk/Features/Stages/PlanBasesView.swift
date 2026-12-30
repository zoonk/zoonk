import SwiftUI

/// Main's prerequisites sheet: how much of what the topics build on to study. The recommended
/// option is marked as soon as the sheet has it; studied prerequisites stay studied.
struct PlanBasesView: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(PlanStore.self) private var store
  @State private var choices: [String: BaseChoice]
  @State private var preview: PlanPreviewState = .checking
  @State private var previewAttempt = 0
  @State private var saving: Task<Void, Never>?

  let editor: PlanEditor
  let goal: LearnerGoal
  let plan: GoalPlan
  let bases: GoalPlan.Bases

  /// A preview answers for its choices against the plan it was asked on, as main's does.
  private struct PreviewKey: Equatable {
    let attempt: Int
    let choices: [String]
    let plan: GoalPlan
  }

  init(editor: PlanEditor, goal: LearnerGoal, plan: GoalPlan, bases: GoalPlan.Bases) {
    self.editor = editor
    self.goal = goal
    self.plan = plan
    self.bases = bases
    _choices = State(
      initialValue: Dictionary(uniqueKeysWithValues: bases.items.map { ($0.skillId, $0.choice) }))
  }

  var body: some View {
    let open = bases.items.filter { !$0.choices.isEmpty }
    let changed = open.filter { choices[$0.skillId] != $0.choice }

    ZoonkList {
      Section {
        Picker(
          selection: Binding(
            get: { sharedChoice(open) },
            set: { choice in
              guard let choice else {
                return
              }

              for item in open {
                choices[item.skillId] = item.applying(choice)
              }
            })
        ) {
          if sharedChoice(open) == nil {
            Text("Mixed", tableName: "Plan", comment: "Prerequisites with different choices")
              .tag(BaseChoice?.none)
          }

          ForEach(bases.options, id: \.self) { choice in
            option(choice, lessons: bases.remainingLessons(for: choice))
              .tag(BaseChoice?.some(choice))
          }
        } label: {
          Text(
            "All prerequisites", tableName: "Plan",
            comment: "Picks one choice for every prerequisite")
        }
        .disabled(editor.isSaving)
      } header: {
        Text("What your topics build on. Choose how much to study.", tableName: "Plan")
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .textCase(nil)
      }

      Section {
        ForEach(bases.items) { item in
          if item.choices.isEmpty {
            LabeledContent {
              Text(
                "Studied", tableName: "Plan",
                comment: "[prerequisite-status] A prerequisite already studied")
            } label: {
              Text(item.name)
            }
          } else {
            Picker(
              selection: Binding(
                get: { choices[item.skillId] ?? item.choice },
                set: { choices[item.skillId] = $0 })
            ) {
              if !item.choices.contains(item.choice) {
                Text(
                  "Studied", tableName: "Plan",
                  comment: "[prerequisite-status] A prerequisite already studied"
                )
                .tag(item.choice)
              }
              ForEach(item.choices, id: \.self) { choice in
                option(choice, lessons: item.remainingLessons(choice)).tag(choice)
              }
            } label: {
              Text(item.name)
            }
            .disabled(editor.isSaving)
          }
        }
      }

      if !changed.isEmpty {
        Section {
          switch preview {
          case .checking:
            Label {
              Text(
                "Checking what changes…", tableName: "Plan", comment: "A change's preview loading")
            } icon: {
              ProgressView()
            }
          case .failed:
            Text(
              "We couldn’t check what changes.", tableName: "Plan",
              comment: "A change's preview failed to load")

            Button {
              previewAttempt += 1
            } label: {
              Text("Try again", tableName: "Plan", comment: "Asks again after it failed")
            }
          case .unchanged:
            Text(
              "Your plan stays as it is.", tableName: "Plan", comment: "A preview with no change")
          case .changes(let previewed):
            PlanEffectDiff(effect: previewed.effect)
          }

          if let refusal = editor.refusal {
            Text(refusal)
          }
        }
      }
    }
    .bottomBar {
      if !changed.isEmpty {
        BusyButton(isBusy: editor.isSaving) {
          saving = Task { await save(changed) }
        } label: {
          Text("Save", tableName: "Plan", comment: "Saves the prerequisites' choices")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .disabled(!preview.canSave && !editor.isSaving)
      }
    }
    .navigationTitle(
      Text("Prerequisites", tableName: "Plan", comment: "Title of the prerequisites")
    )
    .toolbarTitleDisplayMode(.inline)
    .loads(store.basesAdvice(goalId: goal.id), refreshable: false, retriesAFailure: true)
    .saveFailedAlert(
      isPresented: Binding(get: { editor.failed }, set: { editor.failed = $0 })
    )
    .announcesStatus(editor.refusal)
    .onChange(of: choices, initial: true) { editor.forgetUnsaved() }
    .onDisappear { saving?.cancel() }
    .task(
      id: PreviewKey(
        attempt: previewAttempt,
        choices: changed.map { "\($0.skillId):\(choices[$0.skillId]?.rawValue ?? "")" },
        plan: plan)
    ) {
      await check(changed)
    }
  }

  /// An option's name and the lessons it holds, the recommended one marked.
  private func option(_ choice: BaseChoice, lessons: Int) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      choice == .skip && lessons == 0
        ? planBaseChoiceName(choice)
        : Text(
          "\(planBaseChoiceName(choice))\u{00A0}· \(planLessonCount(lessons))", tableName: "Plan",
          comment:
            "A prerequisite option and the lessons it holds, like \"Every lesson · 12 lessons\"")

      if choice == recommended {
        Text("Recommended", tableName: "Plan", comment: "Marks the recommended prerequisite option")
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
  }

  private func sharedChoice(_ open: [GoalPlan.Bases.Item]) -> BaseChoice? {
    bases.options.first { option in
      open.allSatisfy { choices[$0.skillId] == $0.applying(option) }
    }
  }

  private var recommended: BaseChoice? {
    Self.recommended(store.basesAdvice(goalId: goal.id))
  }

  /// No recommendation shows when it can't be read for the current plan: the options stand without
  /// it.
  static func recommended(_ advice: Resource<PlanBasesAdvice>) -> BaseChoice? {
    advice.freshValue?.recommended
  }

  private func check(_ changed: [GoalPlan.Bases.Item]) async {
    preview = .checking

    guard !changed.isEmpty else {
      return
    }

    let goalId = goal.id
    let edits = [edit(changed)]
    let answer = await store.ask { api, token in
      try await api.preview(token: token, goalId: goalId, edits: edits)
    }

    switch answer {
    case .done(let previewed): preview = PlanPreviewState(previewed)
    case .failed: preview = .failed
    case .obsolete: break
    }
  }

  private func save(_ changed: [GoalPlan.Bases.Item]) async {
    let saved = await editor.change(
      [edit(changed)],
      sentence: planBaseChoicesStatement(changed.map { choices[$0.skillId] ?? $0.choice }))

    if saved {
      dismiss()
    }
  }

  private func edit(_ changed: [GoalPlan.Bases.Item]) -> PlanEdit {
    .baseChoices(
      changed.map { .init(choice: choices[$0.skillId] ?? $0.choice, skillId: $0.skillId) })
  }
}

func planBaseChoiceName(_ choice: BaseChoice) -> Text {
  switch choice {
  case .deep:
    Text("Every lesson", tableName: "Plan", comment: "Prerequisite option: all its lessons")
  case .essential:
    Text(
      "First lessons only", tableName: "Plan",
      comment: "Prerequisite option: the first third of its lessons")
  case .quick:
    Text(
      "One short lesson each", tableName: "Plan", comment: "Prerequisite option: one short lesson")
  case .skip: Text("Skip", tableName: "Plan", comment: "Prerequisite option: leave it out")
  }
}

/// "12 lessons".
func planLessonCount(_ count: Int) -> String {
  String(
    localized: "\(count) lessons", table: "Plan", locale: .appLanguage,
    comment: "How many lessons something holds")
}

extension GoalPlan.Bases.Item {
  func applying(_ proposed: BaseChoice) -> BaseChoice {
    choices.contains(proposed) ? proposed : choice
  }

  func remainingLessons(_ selection: BaseChoice) -> Int {
    guard studied else { return lessons.count(selection) }
    return selection == .deep ? max(0, lessons.deep - lessons.essential) : 0
  }
}

extension GoalPlan.Bases {
  var options: [BaseChoice] {
    [BaseChoice.deep, .essential, .quick, .skip].filter { option in
      items.contains { $0.choices.contains(option) }
    }
  }

  func remainingLessons(for option: BaseChoice? = nil) -> Int {
    items.reduce(0) { total, item in
      total + item.remainingLessons(option.map(item.applying) ?? item.choice)
    }
  }
}
