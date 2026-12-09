import SwiftUI

/// Holds only what adjusts the plan: how lessons feel is said to the buddy, who proposes the change.
struct AdjustPlanSections<Language: View>: View {
  let editor: PlanEditor
  let goal: LearnerGoal
  let plan: GoalPlan
  let audience: PlanAudienceVisit
  /// The goal's own settings, after the prerequisites as main's editor has them.
  @ViewBuilder let language: Language

  var body: some View {
    // Main's `ExamChoiceSections`: a choice of several keeps its options in sight.
    ForEach(plan.examChoices.filter { $0.take > 1 }) { choice in
      PlanExamChoiceSection(editor: editor, choice: choice)
        .id(AdjustPlanSheet.Section.choice(choice.group))
    }

    if let bases = plan.bases, !bases.items.isEmpty {
      PlanBasesSection(editor: editor, goal: goal, plan: plan, bases: bases)
    }

    PlanAudienceSection(goal: goal, visit: audience)
      .id(AdjustPlanSheet.Section.audience)

    language

    if goal.kind == .language {
      PlanActivitiesSection(editor: editor, plan: plan)
        .id(AdjustPlanSheet.Section.practice)
    }

    if !plan.tools.isEmpty {
      PlanToolsSection(editor: editor, goal: goal, tools: plan.tools)
    }
  }
}

private struct PlanBasesSection: View {
  @State private var isChanging = false

  let editor: PlanEditor
  let goal: LearnerGoal
  let plan: GoalPlan
  let bases: GoalPlan.Bases

  var body: some View {
    let summary = Text(planBasesSummary(bases))

    Section {
      VStack(alignment: .leading, spacing: 8) {
        summary
          .layoutPart(.label, text: summary)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)

        Button {
          isChanging = true
        } label: {
          Text(
            "Change", tableName: "Plan", comment: "Opens the plan's prerequisites to change them")
        }
        .buttonStyle(.outline)
        .controlSize(.small)
      }
      .layoutRow(.listGroup)
    } header: {
      SectionTitle(
        Text("Prerequisites", tableName: "Plan", comment: "Section of the plan's prerequisites"))
    }
    .sheet(isPresented: $isChanging) {
      NavigationStack {
        PlanBasesView(editor: editor, goal: goal, plan: plan, bases: bases)
          .sheetClose { isChanging = false }
      }
      .zoonkSheet()
    }
  }
}

/// A choice of several, with its options in sight and its own Save.
private struct PlanExamChoiceSection: View {
  let editor: PlanEditor
  let choice: GoalPlan.ExamChoice

  @State private var draft: [String]?

  var body: some View {
    let picked = draft ?? choice.subjects
    let picks = ExamOptionPicks(
      options: choice.options.map(\.name), take: choice.take, names: picked)

    return Section {
      // Main's quiet line over the options, not a second header line.
      ExamPickLimit(take: choice.take)
        .listRowSeparator(.hidden)
        .layoutSectionText()

      ExamOptionChecks(
        options: choice.options, take: choice.take,
        picked: Binding(get: { picked }, set: { draft = $0 }))

      Button {
        editor.run {
          if await editor.chooseExamOptions(picks.names, in: choice.group) {
            draft = nil
          }
        }
      } label: {
        Text("Save", tableName: "Plan", comment: "Saves the options picked for an exam's choice")
      }
      .disabled(!picks.canSave(over: choice.subjects))
    } header: {
      SectionTitle(Text(verbatim: choice.group))
    }
    .onChange(of: choice.subjects) { draft = nil }
  }
}

private struct PlanActivitiesSection: View {
  let editor: PlanEditor
  let plan: GoalPlan

  var body: some View {
    let skipped = Set(plan.steering.skippedActivities)

    Section {
      FlowLayout(spacing: 8) {
        ForEach(planActivities, id: \.self) { activity in
          let isOn = !skipped.contains(activity)

          ToggleChip(Text(planActivityName(activity)), isOn: isOn) {
            editor.run {
              await editor.change([
                isOn ? .skipActivities([activity]) : .restoreActivities([activity])
              ])
            }
          }
        }
      }
      .layoutCellControl("chips")
    } header: {
      SectionTitle(
        Text(
          "What you practice", tableName: "Plan", comment: "Section of a language plan's activities"
        ))
    }
  }
}

/// Main's `PlanTools`: the tools the plan uses now, those only later phases use folded under one
/// line that names them, and the way to do it all with examples.
private struct PlanToolsSection: View {
  @State private var choosing: GoalPlan.Tool?
  @State private var showsLater = false

  let editor: PlanEditor
  let goal: LearnerGoal
  let tools: [GoalPlan.Tool]

  var body: some View {
    let now = tools.filter { !$0.later }
    let later = tools.filter(\.later)

    Section {
      ForEach(now) { tool in
        PlanToolRow(tool: tool) { choosing = tool }
      }

      if !later.isEmpty {
        let names = later.map { ToolName($0.name).tool }.joined(separator: ", ")
        let fold = Text("\(later.count) more tools later: \(names)", tableName: "Plan")

        QuietFoldButton(label: fold, isOpen: $showsLater)
          .layoutSectionText(fold)

        if showsLater {
          ForEach(later) { tool in
            PlanToolRow(tool: tool) { choosing = tool }
          }
          .layoutNest()
        }
      }

      PlanNoToolsPath(editor: editor, goalId: goal.id, tools: tools)
    } header: {
      SectionTitle(Text("You'll use", tableName: "Plan", comment: "Section of the plan's tools"))
    }
    .sheet(item: $choosing) { tool in
      PlanToolChoiceSheet(editor: editor, goal: goal, tool: tool)
        .zoonkSheet()
    }
  }
}

/// "Spreadsheet (Google Sheets or Excel)": the tool, then its usual choices.
private struct ToolName {
  let tool: String
  let choices: String?

  init(_ name: String) {
    if let match = name.wholeMatch(of: /(?<tool>.+?)\s*\((?<choices>[^()]+)\)/) {
      tool = String(match.output.tool)
      choices = String(match.output.choices)
    } else {
      tool = name
      choices = nil
    }
  }
}

/// Main's `ToolRow`: the tool's mark, its name over its usual choices and how the plan uses it, and
/// Choose, or Change once it's answered, at its end.
private struct PlanToolRow: View {
  let tool: GoalPlan.Tool
  let choose: () -> Void

  var body: some View {
    let name = ToolName(tool.name)
    let title = Text(verbatim: name.tool)

    // On the name's line once the choices make it three lines, as main's.
    RowLayout(
      alignment: name.choices == nil ? .center : .firstTextBaseline, valuePart: .declared
    ) {
      RowSymbol(Self.symbol(tool.name))
        .foregroundStyle(.mutedForeground)
    } words: {
      title
        .layoutPart(.label, text: title)
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))

      if let choices = name.choices {
        Text(verbatim: choices)
          .layoutPart(.note)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }

      status
        .layoutPart(.note)
    } value: {
      if tool.choice == nil {
        chooseButton(
          Text("Choose", tableName: "Plan", comment: "Opens how the learner will use a tool")
        )
        .buttonStyle(.outline)
        .layoutPart(.end, words: false)
      } else {
        // A bare button's words end the row, so they're read by their capitals, as a value's are.
        let change = Text(
          "Change", tableName: "Plan", comment: "Opens how the learner will use a tool")
        chooseButton(change.layoutPart(.value, text: change))
          .buttonStyle(.ghost.onEdge(.trailing))
      }
    }
  }

  private func chooseButton(_ label: some View) -> some View {
    Button(action: choose) {
      label
    }
    .controlSize(.large)
    .accessibilityLabel(
      tool.choice == nil
        ? Text(
          "Choose how you'll use \(tool.name)", tableName: "Plan", comment: "Hint on a tool row")
        : Text(
          "Change how you'll use \(tool.name)", tableName: "Plan", comment: "Hint on a tool row"))
  }

  @ViewBuilder private var status: some View {
    switch tool.choice {
    case "have":
      Text(
        "You have it", tableName: "Plan",
        comment: "Status of a tool the course uses, like a program, that the learner already has"
      )
      .typeStyle(.meta)
      .foregroundStyle(Color.successText)
    case "setup":
      Group {
        if let system = tool.system {
          Text(
            "Setup lesson for \(planSystemName(system))", tableName: "Plan",
            comment: "A setup lesson comes first for this device")
        } else {
          Text("Setup lesson first", tableName: "Plan", comment: "A setup lesson comes first")
        }
      }
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
    case "none":
      Text("Examples only", tableName: "Plan", comment: "A tool learned with examples")
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)
    default:
      Group {
        if tool.essential {
          Text("Needed to practice", tableName: "Plan", comment: "An essential tool")
        } else {
          Text("Optional", tableName: "Plan", comment: "[plan-label] An optional tool")
        }
      }
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
    }
  }

  /// Main's `ToolIcon`, matched on the tool's name in the goal's language.
  static func symbol(_ name: String) -> String {
    if name.contains(/calculat|calculad|rechner/.ignoresCase()) {
      "plus.forwardslash.minus"
    } else if name.contains(/sheet|excel|planilha|hoja|tabell|tableur/.ignoresCase()) {
      "tablecells"
    } else if name.contains(/terminal|shell|comand|command|konsole/.ignoresCase()) {
      "apple.terminal"
    } else if name.contains(/python|code|código|javascript|sql|editor|\bR\b/.ignoresCase()) {
      "chevron.left.forwardslash.chevron.right"
    } else {
      "wrench.adjustable"
    }
  }
}

/// Main's `NoToolsPath`: one tap moves every tool to examples; once none is used, it says so.
private struct PlanNoToolsPath: View {
  @State private var isChoosing = false
  @AccessibilityFocusState private var isNoteFocused: Bool

  let editor: PlanEditor
  let goalId: String
  let tools: [GoalPlan.Tool]

  var body: some View {
    if tools.allSatisfy({ $0.choice == ToolChoice.none.rawValue }) {
      Text(
        "You won't practice on your own device. Lessons use examples and simulations instead.",
        tableName: "Plan"
      )
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
      .layoutSectionText()
      .accessibilityFocused($isNoteFocused)
      .onAppear { isNoteFocused = true }
    } else {
      BusyButton(isBusy: isChoosing) {
        editor.run {
          isChoosing = true
          await chooseExamples()
          isChoosing = false
        }
      } label: {
        Text(
          "No tools? You can do it all with examples.", tableName: "Plan",
          comment:
            "A link that switches the plan to learning from examples, without installing tools."
        )
        .underline()
        .multilineTextAlignment(.leading)
      }
      .typeStyle(.body)
      .buttonStyle(.borderless)
      .tint(Color(.foreground))
      .layoutCellControl("link")
    }
  }

  private func chooseExamples() async {
    let goalId = goalId
    let names = tools.map(\.name)

    await editor.apply(
      sentence: String(
        localized:
          "You won't use \(names.formatted(.list(type: .and))): you'll learn with examples.",
        table: "Plan")
    ) { api, token in
      try await api.chooseTools(
        token: token, goalId: goalId, tools: names, choice: .none, system: nil
      ) {}
    }
  }
}

/// What a tool's Save sends, as main's sheet: nothing until the learner picks, and a setup lesson
/// only with the device they picked.
struct ToolAnswer: Equatable {
  let choice: ToolChoice
  let system: String?

  init?(choice: ToolChoice?, system: String?) {
    guard let choice, choice != .setup || system != nil else {
      return nil
    }

    self.choice = choice
    self.system = choice == .setup ? system : nil
  }
}

private struct PlanToolChoiceSheet: View {
  @Environment(\.dismiss) private var dismiss
  @State private var choice: ToolChoice?
  @State private var system: String?
  @State private var isWriting = false
  @State private var saving = VisitRequest<Bool>()

  private var failed: Bool { saving.outcome == true }

  let editor: PlanEditor
  let goal: LearnerGoal
  let tool: GoalPlan.Tool

  init(editor: PlanEditor, goal: LearnerGoal, tool: GoalPlan.Tool) {
    self.editor = editor
    self.goal = goal
    self.tool = tool
    _choice = State(initialValue: tool.choice.flatMap(ToolChoice.init(rawValue:)))
    _system = State(initialValue: tool.system)
  }

  var body: some View {
    NavigationStack {
      ZoonkList {
        if isWriting {
          WritingWait(
            title: Text(
              "Adding a setup lesson", tableName: "Plan",
              comment: "A tool's setup lesson is being written"),
            hint: Text(
              "Your plan updates as soon as it's ready.", tableName: "Plan",
              comment: "The plan takes the setup lesson by itself once it's written"))
        } else {
          choices

          if failed {
            FailureLine(
              message: LocalizedStringResource(
                "That didn't save. Try again.", table: "Plan",
                comment: "The tool choice didn't save; Save tries again"))
          }
        }
      }
      .navigationTitle(
        Text("Do you have it?", tableName: "Plan")
      )
      .toolbarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button(role: .cancel) {
            dismiss()
          } label: {
            Text("Cancel", tableName: "Plan", comment: "Cancels a change")
          }
        }

        ToolbarItem(placement: .confirmationAction) {
          BusyButton(isBusy: editor.isSaving, role: .confirm, icon: .check) {
            guard let answer else {
              return
            }

            saving.run {
              // Saved even when the sheet closed first; then there's nothing left to close.
              let saved = await save(answer)
              guard !Task.isCancelled else { return nil }
              if saved { dismiss() }
              return !saved
            }
          } label: {
            Text("Save", tableName: "Plan", comment: "Saves the tool choice")
          }
          .disabled(answer == nil)
        }
      }
    }
    .presentationDetents([.medium, .large])
    .onDisappear { saving.leave() }
  }

  private var answer: ToolAnswer? {
    ToolAnswer(choice: choice, system: system)
  }

  @ViewBuilder
  private var choices: some View {
    Section {
      option(
        .have, Text("I have it", tableName: "Plan"),
        Text("You'll practice on your own device.", tableName: "Plan"))
      option(
        .setup, Text("I'll set it up", tableName: "Plan"),
        Text("A short lesson shows how, right before you need it.", tableName: "Plan"))
      option(
        .none, Text("I won't use it", tableName: "Plan"),
        Text("You'll practice with examples instead.", tableName: "Plan"))
    }

    if choice == .setup {
      Section {
        FlowLayout(spacing: 8) {
          ForEach(["windows", "macos", "linux", "chromebook", "phone"], id: \.self) { system in
            ToggleChip(Text(planSystemName(system)), isOn: self.system == system) {
              self.system = system
            }
          }
        }
      } header: {
        SectionTitle(
          Text("Your device", tableName: "Plan", comment: "The device a setup lesson is for"))
      }
    }
  }

  private func option(_ value: ToolChoice, _ title: Text, _ detail: Text) -> some View {
    ChoiceRow(title, detail: detail, isPicked: choice == value) {
      choice = value
    }
  }

  /// False when it didn't save: the sheet stays with the learner's choice for Save to try again.
  private func save(_ answer: ToolAnswer) async -> Bool {
    let goalId = goal.id
    let tools = [tool.name]
    let names = tool.name

    let sentence =
      switch answer.choice {
      case .setup:
        String(
          localized:
            "A lesson to set up \(names) on \(planSystemName(answer.system ?? "")) comes before you need it.",
          table: "Plan", comment: "Says a setup lesson comes first")
      case .have:
        String(
          localized: "You have \(names), so there's nothing to set up.", table: "Plan",
          comment: "Says the learner has the tool")
      case .none:
        String(localized: "You won't use \(names): you'll learn with examples.", table: "Plan")
      }

    await editor.apply(sentence: sentence) { api, token in
      try await api.chooseTools(
        token: token, goalId: goalId, tools: tools, choice: answer.choice, system: answer.system
      ) {
        isWriting = true
      }
    }

    isWriting = false

    guard editor.failed else {
      return true
    }

    editor.failed = false
    return false
  }
}

func planSystemName(_ system: String) -> String {
  switch system {
  case "windows": String(localized: "Windows", table: "Plan", comment: "A device's system")
  case "macos": String(localized: "macOS", table: "Plan", comment: "A device's system")
  case "linux": String(localized: "Linux", table: "Plan", comment: "A device's system")
  case "chromebook": String(localized: "Chromebook", table: "Plan", comment: "A device's system")
  default: String(localized: "Phone only", table: "Plan", comment: "A device's system")
  }
}
