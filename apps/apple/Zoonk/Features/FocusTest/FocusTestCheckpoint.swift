import SwiftUI

/// Main's `FocusTestCheckpoint`: where to focus, the most needed subject first. On a plan that's
/// already there it first asks before changing the plan. The result shows each subject's answers,
/// and on a plan the plan's focus and more questions open what the learner can change.
struct FocusTestCheckpoint: View {
  let focusTest: FocusTest
  let host: FocusTestHost
  let goalID: String
  var changeFocus: (() -> Void)?
  let pressed: FocusTestPress?
  let failed: Bool
  let onDone: () -> Void
  let onContinueTest: () -> Void

  @Environment(PlanStore.self) private var plans
  /// How the learner answered the proposal on this visit.
  @State private var decision: PlanChangeDecision?
  /// The change as the answer left it, which says whether it can still be undone.
  @State private var answered: TodayView.PlanChange?
  @State private var deciding: PlanChangeDecision?
  @State private var decideFailed = false
  /// An accept that found today's numbers differ: the proposal again, with them.
  @State private var repriced: TodayView.PlanChange?
  /// What the sessions switch last saved on this visit.
  @State private var savedQuestions: FocusTestSessionQuestions?
  @State private var isSwitching = false
  @State private var switchFailed = false
  @State private var showsFocus = false
  @State private var showsQuestions = false
  @State private var sheetExit: SheetExit?

  var body: some View {
    Group {
      if let proposal = waitingProposal {
        proposalScreen(proposal)
      } else {
        result
      }
    }
    // The answer's buttons leave with it, so VoiceOver says what it did.
    .announcesStatus(decision.map(Self.answerLine))
    .testTop(.open)
  }

  private var focus: FocusTest.Focus? { focusTest.checkpoint?.focus }

  /// The focus the test proposes for a plan that's already there, until the learner answers it.
  private var waitingProposal: TodayView.PlanChange? {
    guard host == .plan, decision == nil, focus?.state == .proposed,
      let proposal = repriced ?? focus?.proposal, proposal.canApply
    else {
      return nil
    }

    return proposal
  }

  // MARK: - Proposal

  /// Main's `FocusProposal`: a question, so its answers are the screen's buttons.
  private func proposalScreen(_ proposal: TodayView.PlanChange) -> some View {
    ZoonkList {
      StepHeader(
        subject: String(localized: FocusTestCopy.name),
        title: Text(
          "Give these subjects more time?", tableName: "FocusTest",
          comment: "Title of the focus the Focus test proposes for a plan already there"),
        description: Text(
          "Picked from your answers and how much your exam asks about each.",
          tableName: "FocusTest",
          comment:
            "How the Focus test picked the subjects listed below it: from the learner's answers to its questions and how many of the exam's questions each subject has."
        ))

      focusList

      Section {
        PlanEffectDiff(
          effect: proposal.effect, today: PlanDate.today(), repriced: repriced != nil
        )
        .listRowBackground(Color.clear)
      }

      FocusTestSaveFailure(failed: decideFailed)
    }
    .bottomBar {
      StepButtons(
        continueLabel: Text(FocusTestCopy.updatePlan),
        skipLabel: Text(FocusTestCopy.notNow),
        onContinue: { decide(.applied, on: proposal) },
        onSkip: { decide(.declined, on: proposal) })
    }
    .onboardingColumn()
    .environment(\.isSavingAnswer, deciding != nil)
  }

  // MARK: - Result

  private var result: some View {
    let rows = focusTest.focusRows
    let lessonsSkipped = focusTest.checkpoint?.lessonsSkipped ?? 0
    return ZoonkList {
      Section {
        PageHeader(
          title(rows: rows.count, lessonsSkipped: lessonsSkipped),
          chip: Chip(Text(FocusTestCopy.name))
        )
        .listRowBackground(Color.clear)

        if let decision {
          answerLead(decision)
        }
      }

      if !rows.isEmpty {
        FocusSubjectRows(rows: rows, subjects: focusTest.subjects)

        if lessonsSkipped > 0 {
          Section {
            Text(
              "Your plan also skips \(lessonsSkipped) lessons you already know.",
              tableName: "FocusTest",
              comment: "Under the Focus test's suggested subjects, when its answers skip lessons"
            )
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
            .listRowBackground(Color.clear)
          }
        }
      }

      FocusOtherSubjects(focusKeys: rows.map(\.subject.key), subjects: focusTest.subjects)

      if host == .plan {
        planRows
      }

      FocusTestSaveFailure(failed: failed || decideFailed)
    }
    .bottomBar {
      StepButtons(
        continueLabel: host == .onboarding
          ? Text(FocusTestCopy.continueLabel)
          : Text(
            "Done", tableName: "FocusTest",
            comment: "[button] Leaves the Focus test's result for the plan"),
        onContinue: onDone)
    }
    .onboardingColumn()
    .environment(\.isSavingAnswer, pressed != nil)
  }

  /// What the learner's answer to the proposal did, with a way to undo it while it can be.
  private func answerLead(_ decision: PlanChangeDecision) -> some View {
    FlowLayout(spacing: 12, rowSpacing: 8) {
      Text(Self.answerLine(decision))
        .typeStyle(.reading)
        .foregroundStyle(.mutedForeground)

      if decision == .applied, let answered, answered.canUndo {
        BusyButton(isBusy: deciding == .undone, icon: .undo) {
          decide(.undone, on: answered)
        } label: {
          Text(
            "Undo", tableName: "FocusTest",
            comment: "Undoes the focus the learner just applied from the Focus test")
        }
        .buttonStyle(.outline)
        .controlSize(.small)
        .disabled(deciding != nil)
      }
    }
    .listRowBackground(Color.clear)
    .listRowSeparator(.hidden)
  }

  /// The subjects to give more time, as the proposal asks about them.
  private var focusList: some View {
    FocusSubjectRows(rows: focusTest.focusRows, subjects: focusTest.subjects)
  }

  /// The result is the headline: the subjects to focus on, or where the plan starts.
  private func title(rows: Int, lessonsSkipped: Int) -> LocalizedStringResource {
    guard rows > 0 else {
      return lessonsSkipped > 0
        ? LocalizedStringResource(
          "Your plan skips \(lessonsSkipped) lessons you already know", table: "FocusTest",
          comment: "Title of the Focus test's result with no subjects to focus on")
        : LocalizedStringResource(
          "Your plan starts from the basics", table: "FocusTest",
          comment:
            "Title of the Focus test's result with no subjects to focus on and nothing to skip")
    }

    switch focus?.state {
    case .handPicked, .declined:
      return LocalizedStringResource(
        "The test suggests these \(rows) subjects", table: "FocusTest",
        comment:
          "Title of the Focus test's result when the plan doesn't follow it: the learner chose their own focus or said Not now"
      )
    case .current, .ifTimeShort, .proposed, .suggested, nil:
      return LocalizedStringResource(
        "Focus on these \(rows) subjects", table: "FocusTest",
        comment: "Title of the Focus test's result: the subjects to give more time")
    }
  }

  /// What the plan does with the subjects; nothing when it's only a suggestion so far.
  private var planLine: String? {
    switch focus?.state {
    case .current:
      String(
        localized: "Your plan gives these subjects more time.", table: "FocusTest",
        comment: "Under the Focus test's result when the plan already follows it")
    case .handPicked:
      String(
        localized: "Your plan keeps the focus you chose.", table: "FocusTest",
        comment: "Under the Focus test's result beside a focus the learner chose")
    case .declined:
      String(
        localized: "Your plan stays as it is.", table: "FocusTest",
        comment: "Under the Focus test's result after the learner said Not now to it, or undid it")
    case .ifTimeShort, .proposed, .suggested, nil:
      nil
    }
  }

  /// Beside "Your plan's focus": what the plan's focus is now.
  private var planFocusMark: Text? {
    guard let focus else {
      return nil
    }

    switch focus.state {
    case .current:
      return focus.rows.count == 1
        ? Text(
          "This subject", tableName: "FocusTest",
          comment: "Beside “Your plan's focus”: the plan gives its one subject more time")
        : Text(
          "These \(focus.rows.count)", tableName: "FocusTest",
          comment: "Beside “Your plan's focus”: the plan gives these subjects more time")
    case .handPicked:
      return Text(
        "Your choice", tableName: "FocusTest",
        comment: "Beside “Your plan's focus”: the focus is one the learner picked.")
    case .declined:
      return Text(
        "None", tableName: "FocusTest",
        comment: "Beside “Your plan's focus”: the plan gives no subject more time.")
    case .ifTimeShort, .proposed, .suggested:
      return nil
    }
  }

  private static func answerLine(_ decision: PlanChangeDecision) -> String {
    switch decision {
    case .applied:
      String(
        localized: "Your plan now gives these subjects more time.", table: "FocusTest",
        comment: "After applying the focus the Focus test proposed")
    case .declined, .seen:
      String(
        localized: "Your plan stays as it was.", table: "FocusTest",
        comment: "After declining the focus the Focus test proposed")
    case .undone:
      String(
        localized: "Undone. Your plan is back as it was.", table: "FocusTest",
        comment: "After undoing the focus the Focus test proposed")
    }
  }

  /// On a plan: the plan's focus and more questions, each opening what the learner can change.
  @ViewBuilder
  private var planRows: some View {
    let questions = savedQuestions ?? focusTest.sessionQuestions
    let sitsNow = focusTest.offer != nil
    let offered = focusTest.offer?.questions ?? 0

    Section {
      if let focus, focus.state != .ifTimeShort, changeFocus != nil {
        ExamSheetRow(
          title: Text(
            "Your plan's focus", tableName: "FocusTest",
            comment: "A row on the Focus test's result: the subjects the plan gives more time"),
          systemImage: "target",
          tag: planFocusMark,
          isOpen: $showsFocus,
          onDismiss: leaveSheet
        ) {
          Section {
            if let planLine {
              Text(planLine)
                .foregroundStyle(.mutedForeground)
                .listRowBackground(Color.clear)
            }

            Button {
              leave(to: .changeFocus)
            } label: {
              Text(
                "Change focus", tableName: "FocusTest",
                comment: "Opens the choice of the subjects the plan gives more time"
              )
              .frame(maxWidth: .infinity)
            }
            .buttonStyle(.outline)
            .controlSize(.large)
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
          }
        }
      }

      // Sessions have nothing left to ask once it's off.
      if questions != .off || sitsNow {
        ExamSheetRow(
          title: Text(
            "More questions", tableName: "FocusTest",
            comment: "A row on the Focus test's result: more of the test's questions"),
          systemImage: "text.badge.plus",
          trailing: sitsNow && offered > 0 ? Text(verbatim: "\(offered)") : nil,
          isOpen: $showsQuestions,
          onDismiss: leaveSheet
        ) {
          Section {
            if questions != .off {
              SettingToggle(
                isOn: Binding(
                  get: { (savedQuestions ?? focusTest.sessionQuestions) != .paused },
                  set: {
                    setQuestions(
                      $0 ? .on : .paused, from: savedQuestions ?? focusTest.sessionQuestions)
                  }),
                title: Text(
                  "Ask a few more questions as I study", tableName: "FocusTest",
                  comment:
                    "Switch on the Focus test's result: \"a few more\" are test questions, asked while the learner studies their lessons"
                ),
                description: Text(
                  "During your first week", tableName: "FocusTest",
                  comment: "Under the switch for the Focus test's questions in sessions")
              )
              .disabled(isSwitching)
            }

            if switchFailed {
              FailureLine(
                message: LocalizedStringResource(
                  "That didn't save. Try again.", table: "FocusTest",
                  comment: "A Focus test switch couldn't be saved"))
            }
          }

          if sitsNow {
            Section {
              Button {
                leave(to: .moreQuestions)
              } label: {
                Text(
                  "Answer more questions", tableName: "FocusTest",
                  comment: "Opens another Focus test sitting from its result on the plan"
                )
                .frame(maxWidth: .infinity)
              }
              .buttonStyle(.outline)
              .controlSize(.large)
              .disabled(pressed != nil)
              .listRowBackground(Color.clear)
            }
          }
        }
      }
    }
  }

  /// What a sheet's button leads to, once the sheet is down.
  private enum SheetExit {
    case changeFocus
    case moreQuestions
  }

  private func leave(to exit: SheetExit) {
    sheetExit = exit
    showsFocus = false
    showsQuestions = false
  }

  private func leaveSheet() {
    let exit = sheetExit
    sheetExit = nil

    switch exit {
    case .changeFocus:
      changeFocus?()
    case .moreQuestions:
      onContinueTest()
    case nil:
      break
    }
  }

  // MARK: - Saves

  private func decide(_ status: PlanChangeDecision, on change: TodayView.PlanChange) {
    guard deciding == nil else {
      return
    }

    deciding = status
    decideFailed = false

    Task {
      defer { deciding = nil }

      switch await plans.decide(change, goalId: goalID, decision: status) {
      case .done(let saved?) where saved.status == "proposed":
        repriced = saved
      case .done(let saved?):
        answered = saved
        decision = status
      case .done(nil), .failed:
        decideFailed = true
      case .obsolete:
        break
      }
    }
  }

  private func setQuestions(
    _ next: FocusTestSessionQuestions, from shown: FocusTestSessionQuestions
  ) {
    guard !isSwitching else {
      return
    }

    isSwitching = true
    switchFailed = false
    savedQuestions = next

    Task {
      defer { isSwitching = false }

      switch await plans.updateFocusTest(
        goalId: goalID, FocusTestControls(sessionQuestions: next))
      {
      case .done(let saved):
        savedQuestions = saved.sessionQuestions
      case .failed:
        savedQuestions = shown
        switchFailed = true
      case .obsolete:
        break
      }
    }
  }
}
