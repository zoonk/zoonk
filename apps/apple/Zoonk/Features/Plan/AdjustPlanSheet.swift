import SwiftUI

/// Each change re-plans from today and saves at once: fewer minutes or a closed day apply right
/// away, this week included.
struct AdjustPlanSheet: View {
  enum Section: Hashable, Identifiable {
    /// Whom the lessons are written for.
    case audience
    /// One of the exam's choices, by its group.
    case choice(String)
    case date
    case days
    /// Studying everything, which asks as soon as the sheet opens.
    case everything
    case focus
    /// A language plan's activities.
    case practice
    case time
    case top

    var id: Self { self }
  }

  @Environment(\.dismiss) private var dismiss
  @Environment(\.legibilityWeight) private var legibility
  @Environment(LearnerSummaryStore.self) private var learner
  @State private var editor: PlanEditor
  @State private var audience = PlanAudienceVisit()
  @State private var picker: GoalPicker?
  @State private var scriptSave = VisitRequest<Bool>()
  /// The alphabet being saved; nil while none is.
  @State private var savingScript: ReadingScript?
  /// The weekend switch answers at once, while the plan it changed is read again; until it's
  /// touched, it shows whether the plan's weekend has its own time.
  @State private var weekendChoice: Bool?
  @State private var aimEnds: [String: PlanForecast] = [:]
  @State private var focusEnds: [String: PlanForecast] = [:]

  let goal: LearnerGoal
  let plan: GoalPlan
  let section: Section

  init(goal: LearnerGoal, plan: GoalPlan, section: Section, store: PlanStore) {
    self.goal = goal
    self.plan = plan
    self.section = section
    _editor = State(
      initialValue: PlanEditor(
        goalId: goal.id, store: store, dateKind: GoalDateKind(isExam: goal.kind == .exam)))
  }

  var body: some View {
    NavigationStack {
      ScrollViewReader { proxy in
        ZoonkList {
          if let languageAim = plan.languageAim, !languageAim.choices.isEmpty {
            aimSection(languageAim)
              .readsAimEnds(
                $aimEnds, aims: languageAim.previewedAims, key: plan
              ) { [editor] aim in
                await editor.preview([.aim(aim)])?.forecast
              }
          }

          if let focus = plan.languageFocus {
            focusSection(focus)
              .readsAimEnds(
                $focusEnds, aims: LanguageFocus.allCases.map(\.rawValue), key: plan
              ) { [editor] choice in
                guard let focus = LanguageFocus(rawValue: choice) else {
                  return nil
                }

                return await editor.preview([.languageFocus(focus)])?.forecast
              }
          }

          // Main's `PlanSchedule`: the time a day, the week, then the date and the weekend's time.
          PlanTimeSection(editor: editor, goal: goal, plan: plan, weekendOn: weekendOn)
            .id(Section.time)

          daysSection
            .id(Section.days)

          PlanDateSection(editor: editor, goal: goal, plan: plan)
            .id(Section.date)

          weekendSection

          if goal.kind != .exam, plan.schedule.targetDate != nil {
            PlanRemoveDateSection(editor: editor, plan: plan, asks: section == .everything)
              .id(Section.everything)
          }

          if goal.kind == .exam, plan.feasibility?.deadline != nil {
            PlanFullCourseSection(editor: editor, plan: plan, asks: section == .everything)
              .id(Section.everything)
          }

          AdjustPlanSections(editor: editor, goal: goal, plan: plan, audience: audience) {
            AdjustPlanLanguageSections(
              goal: goal, open: { picker = $0 }, savingScript: savingScript, pickScript: saveScript)
          }

          // At the foot, as main's: over the settings, every save pushed them down under the finger.
          PlanEditorLatestSection(editor: editor, plan: plan, dateKind: dateKind)
        }
        .disabled(editor.isSaving)
        .announcesStatus(
          PlanEditorLatestSection.announcement(of: editor.latest, plan: plan, dateKind: dateKind)
        )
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
    let detail = aimChoiceDetail(end: aimEnds[choice.aim])

    return ChoiceRow(isPicked: isPicked) {
      guard !isPicked else {
        return
      }

      editor.run { await editor.change([.aim(choice.aim)]) }
    } words: {
      ChoiceWords(
        title: Text(aimName: name, style: ChoiceWords.titleStyle, legibility: legibility),
        detail: detail.map { Text($0) })
    }
  }

  /// Main's `PlanLanguageFocus`: what a language plan practices most, each choice dated only when
  /// the two dates differ. Only a tap applies one.
  private func focusSection(_ focus: LanguageFocus) -> some View {
    let ends = LanguageFocus.ends(focusEnds)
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
            detail: choice.detail(callsRequirePlus: callsRequirePlus, end: ends[choice]).map {
              Text($0)
            })
        }
      }
    } header: {
      SectionTitle(Text(LanguageFocus.title))
    }
  }

  private var daysSection: some View {
    let weekdayMinutes = plan.schedule.weekdayMinutes
    let studyCount = weekdayMinutes.filter { $0 > 0 }.count

    let studies = { (weekday: Int) in
      weekdayMinutes.indices.contains(weekday) && weekdayMinutes[weekday] > 0
    }

    return SwiftUI.Section {
      WeekdayToggles(
        isOn: studies,
        onToggle: { weekday, on in
          let minutes = on ? plan.schedule.shape.minutes(for: weekday) : 0

          editor.run {
            await editor.change([.weekdayMinutes(minutes, weekdays: [weekday])])
          }
        },
        // A plan needs at least one study day.
        isEnabled: { !(studies($0) && studyCount == 1) })
    }
  }

  private var weekendOn: Bool {
    weekendChoice ?? (plan.schedule.shape.weekend != nil)
  }

  /// Main's `WeekendTime`: the switch shows once the week has a weekend day and a weekday; off,
  /// the weekend takes the weekdays' time.
  private var weekendSection: some View {
    let shape = plan.schedule.shape
    let missing = GoalPlan.WeekendMissingDays.of(plan.schedule.weekdayMinutes)
    let on = weekendOn && missing == nil
    let current = on ? shape.weekend ?? shape.weekdays : shape.weekdays

    return SwiftUI.Section {
      if missing == nil {
        SettingToggle(
          isOn: Binding(
            get: { on },
            set: { on in
              weekendChoice = on

              if !on, shape.weekend != nil {
                editor.run { await setWeekend(shape.weekdays) }
              }
            }),
          title: Text(
            "Different time on weekends", tableName: "Plan",
            comment: "Setting: Saturday and Sunday get their own study time"),
          systemImage: "sofa"
        )
        .layoutCellControl("switch")

        if on {
          // A row title, as the switch's above it.
          Picker(
            selection: Binding(
              get: { current },
              set: { minutes in
                guard minutes != current else {
                  return
                }

                editor.run { await setWeekend(minutes) }
              })
          ) {
            ForEach(ScheduleTime.dailyTimes(plan.schedule.dailyTimes, with: current), id: \.self) {
              minutes in
              Text(planDurationText(minutes: Double(minutes)))
                .tag(minutes)
            }
          } label: {
            Text("Weekend time", tableName: "Plan")
              .typeStyle(.rowTitle)
          }
          .layoutCellControl("picker")
        }
      }
    }
    .tint(.success)
  }

  private func setWeekend(_ minutes: Int) async {
    await editor.change([.weekdayMinutes(minutes, weekdays: plan.schedule.shape.weekendDays)])
  }

  private var dateKind: GoalDateKind { GoalDateKind(isExam: goal.kind == .exam) }

}

/// Main's editor note: what the change did, its consequence and "All changes", how it applies,
/// and Undo while the change is the plan's latest.
struct PlanEditorLatestSection: View {
  let editor: PlanEditor
  let plan: GoalPlan
  let dateKind: GoalDateKind

  var body: some View {
    if let latest = editor.latest {
      Section {
        if case .applied(let change, let sentence) = latest {
          VStack(alignment: .leading, spacing: 6) {
            Text(sentence)
              .typeStyle(.body.weight(.semibold))

            PlanEffectDiff(
              effect: change.effect, today: plan.today,
              options: PlanChangeOptions(
                byDate: plan.schedule.targetDate != nil, dateKind: dateKind))

            if let applied = PlanChangeWords.appliedLine(
              todaySession: change.todaySession,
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

  static func announcement(of latest: PlanEditor.Latest?, plan: GoalPlan, dateKind: GoalDateKind)
    -> String?
  {
    guard case .applied(let change, let sentence) = latest else {
      return latest.flatMap(line)
    }

    let consequence = PlanChangeEffect.consequence(
      change.effect,
      PlanChangeOptions(byDate: plan.schedule.targetDate != nil, dateKind: dateKind),
      today: plan.today)

    return [
      sentence, consequence?.text,
      PlanChangeWords.appliedLine(
        todaySession: change.todaySession, switchesAudience: change.effect?.audience != nil),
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
    case .unchanged(let sentence, _, _):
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
