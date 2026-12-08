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
    ForEach(plan.examChoices) { choice in
      PlanExamChoiceSection(editor: editor, choice: choice)
        .id(AdjustPlanSheet.Section.choice(choice.group))
    }

    PlanFocusSection(editor: editor, goal: goal, plan: plan)
      .id(AdjustPlanSheet.Section.focus)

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

    if let written = plan.writtenPractice {
      PlanWrittenPracticeSection(editor: editor, written: written)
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

private struct PlanExamChoiceSection: View {
  let editor: PlanEditor
  let choice: GoalPlan.ExamChoice

  @State private var draft: [String]?

  var body: some View {
    if choice.take > 1 {
      several
    } else {
      one
    }
  }

  private var one: some View {
    Section {
      Picker(
        selection: Binding(
          get: { choice.subjects.first ?? "" },
          set: { subject in
            guard !subject.isEmpty, subject != choice.subjects.first else {
              return
            }

            editor.run { await editor.chooseExamOptions([subject], in: choice.group) }
          })
      ) {
        if choice.subjects.isEmpty {
          Text("Choose", tableName: "Plan", comment: "An exam choice not made yet").tag("")
        }

        ForEach(choice.options, id: \.self) { option in
          Text(option.shortName ?? option.name).tag(option.name)
        }
      } label: {
        Text(choice.group)
      }
      .layoutCellControl("picker")
    } header: {
      SectionTitle(Text.examChoiceQuestion(group: choice.group, take: choice.take))
    }
  }

  private var several: some View {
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
      SectionTitle(Text.examChoiceQuestion(group: choice.group, take: choice.take))
    }
    .onChange(of: choice.subjects) { draft = nil }
  }
}

/// Only when the learner's time doesn't cover everything in depth.
private struct PlanFocusSection: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router
  @State private var picked: Set<String>?

  let editor: PlanEditor
  let goal: LearnerGoal
  let plan: GoalPlan

  var body: some View {
    let choices = plan.areas.filter { !$0.skipped && $0.partOf == nil }
    let canChoose =
      plan.feasibility?.deadline != nil && !(plan.feasibility?.fits ?? true) && choices.count > 1

    if canChoose {
      let focused = Set(choices.filter(\.focused).map(\.name))
      let selection = picked ?? focused

      Section {
        if let focusTest = plan.focusTest {
          Button {
            dismiss()
            router.open(.focusTest(goalId: goal.id))
          } label: {
            ListRow(
              Text(FocusTestCopy.name),
              descriptionFacts: FocusTestCopy.planLine(focusTest)
            ) {
              Image(systemName: "scope")
            }
            .disclosureChevron()
          }
          .buttonStyle(CardRowStyle())
          .cardRowInList()

          // Main's 20pt under the Focus test and 12pt over the first subject's card.
          Text(
            "Or choose them yourself", tableName: "Plan",
            comment: "Above the subjects to focus on, under the Focus test that suggests them"
          )
          .typeStyle(.note.weight(.medium))
          .foregroundStyle(.mutedForeground)
          .listRowInsets(.top, 16)
          .listRowInsets(.bottom, 8)
          .listRowSeparator(.hidden)
          .layoutSectionText()
        }

        picks(choices, focused: focused, selection: selection)
      } header: {
        title
      } footer: {
        footer
      }
    }
  }

  private var title: some View {
    SectionTitle(
      Text("Where to focus", tableName: "Plan", comment: "Section of the subjects to focus on"))
  }

  private var footer: some View {
    SectionFooter {
      Text(
        "The subjects you pick get more of your time.", tableName: "Plan",
        comment: "What focusing on subjects does")
    }
  }

  @ViewBuilder
  private func picks(_ choices: [GoalPlan.Area], focused: Set<String>, selection: Set<String>)
    -> some View
  {
    ForEach(choices) { area in
      let isPicked = selection.contains(area.name)

      ChoiceRow(picks: .several, isPicked: isPicked, isCard: true) {
        var next = selection
        if isPicked { next.remove(area.name) } else { next.insert(area.name) }
        picked = next
        editor.forgetUnchanged()
      } words: {
        areaWords(area, isPicked: isPicked)
      }
    }

    let areas = choices.map(\.name).filter { selection.contains($0) }

    if let remedy = remedy(for: areas) {
      Button {
        editor.run { await focus(on: areas, with: remedy) }
      } label: {
        Text(verbatim: Self.remedyLabel(remedy, today: plan.today))
      }
      .layoutCellControl("button")
    } else {
      Button {
        editor.run { await focus(on: areas) }
      } label: {
        if selection.isEmpty, !focused.isEmpty {
          Text(
            "Remove focus", tableName: "Plan",
            comment: "Saves no subject to focus on, so the plan has no focus")
        } else {
          Text("Save", tableName: "Plan", comment: "Saves the subjects to focus on")
        }
      }
      .disabled(selection == focused || editor.changedNothing([.focusAreas(areas)]))
      .layoutCellControl("button")
    }
  }

  /// The time or date that fits more of the focus the learner just tried, while it's still the pick.
  private func remedy(for areas: [String]) -> FocusRemedy? {
    guard !areas.isEmpty, case .unchanged(_, let edits, let remedy?) = editor.latest,
      edits == [.focusAreas(areas)]
    else {
      return nil
    }

    return remedy
  }

  private static func remedyLabel(_ remedy: FocusRemedy, today: String) -> String {
    switch remedy {
    case .minutes(let minutes):
      String(
        localized: "Study \(planDurationText(minutes: Double(minutes))) a day", table: "Plan")
    case .date(let date):
      String(
        localized: "Move end date to \(PlanDate.format(date, .sentence, today: today))",
        table: "Plan")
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

  /// A pick that changed nothing stays, with main's words for why at the editor's foot, and the
  /// time or date that would fit more of it as the one action.
  private func focus(on areas: [String], with remedy: FocusRemedy? = nil) async {
    let saved = await editor.change(
      [.focusAreas(areas)] + (remedy.map { [$0.edit] } ?? []),
      unchanged: areas.isEmpty
        ? nil
        : { Self.unchangedSentence($0, remedy: $1, areas: areas) })

    if saved {
      picked = nil
    }
  }

  /// The button names the time or the date, so the sentence says only which one it takes.
  private static func unchangedSentence(
    _ reason: UnchangedReason, remedy: FocusRemedy?, areas: [String]
  ) -> String {
    let names = areas.formatted(.list(type: .and))

    return switch (reason, remedy) {
    case (.alreadyIn, _):
      String(
        localized: "Nothing changed. All \(names) lessons are already in your plan.", table: "Plan")
    case (.cantMove, .date):
      String(
        localized: "Nothing changed. To fit more of \(names), move your end date.", table: "Plan")
    case (.cantMove, .minutes), (.cantMove, .none):
      String(
        localized: "Nothing changed. To fit more of \(names), study longer each day.", table: "Plan"
      )
    }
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

private struct PlanWrittenPracticeSection: View {
  let editor: PlanEditor
  let written: GoalPlan.WrittenPractice

  var body: some View {
    Section {
      Picker(
        selection: Binding(
          get: { written.cadence },
          set: { cadence in
            guard cadence != written.cadence else {
              return
            }

            editor.run {
              await editor.change([.writtenCadence(cadence)], sentence: sentence(cadence))
            }
          })
      ) {
        Text("Every week", tableName: "Plan", comment: "Written practice cadence").tag("weekly")
        Text("Every other week", tableName: "Plan", comment: "Written practice cadence")
          .tag("biweekly")
        Text("Only the final weeks", tableName: "Plan", comment: "Written practice cadence")
          .tag("finalWeeks")
      } label: {
        Text(
          "When to practice \(written.parts.formatted(.list(type: .and)))", tableName: "Plan",
          comment: "Setting: when the exam's written parts are practiced")
      }
      .layoutCellControl("picker")
    } footer: {
      SectionFooter {
        Text(footer)
      }
    }
  }

  private var footer: String {
    switch written.cadence {
    case "biweekly":
      String(
        localized: "The same practice in alternate weeks: less spread out, more at a time.",
        table: "Plan", comment: "What practicing every other week does")
    case "finalWeeks":
      String(
        localized: "Less spaced practice, concentrated in the final weeks before the exam.",
        table: "Plan", comment: "What practicing in the final weeks does")
    default:
      String(
        localized: "Recommended: a little every week, which improves writing the most.",
        table: "Plan", comment: "What practicing every week does")
    }
  }

  private func sentence(_ cadence: String) -> String {
    switch cadence {
    case "biweekly":
      String(
        localized: "Writing practice every other week from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    case "finalWeeks":
      String(
        localized: "Writing practice only in the final weeks from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    default:
      String(
        localized: "Writing practice every week from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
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
