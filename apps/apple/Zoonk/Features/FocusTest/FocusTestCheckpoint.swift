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
  @State private var answered: LearnView.PlanChange?
  @State private var deciding: PlanChangeDecision?
  @State private var proposalSave = VisitRequest<Bool>()
  private var decideFailed: Bool { proposalSave.outcome == false }
  /// An accept that found today's numbers differ: the proposal again, with them.
  @State private var repriced: LearnView.PlanChange?
  @State private var sheet: Sheet?
  @State private var sheetExit: SheetExit?

  var body: some View {
    Group {
      if let proposal = waitingProposal {
        proposalScreen(proposal)
      } else {
        result
      }
    }
    .presentsSheet(item: $sheet, onDismiss: leaveSheet, content: sheetContent)
    // The answer's buttons leave with it, so VoiceOver says what it did.
    .announcesStatus(saidDecision.map(Self.answerLine))
    .testTop(.open)
    .onDisappear {
      proposalSave.leave()
      deciding = nil
    }
  }

  /// Once the learner says no, as the next read will say it: the plan didn't take it.
  private var focus: FocusTest.Focus? {
    guard let focus = focusTest.checkpoint?.focus, decision == .declined || decision == .undone
    else {
      return focusTest.checkpoint?.focus
    }

    return FocusTest.Focus(
      currentSubjects: focus.currentSubjects, rows: focus.rows,
      state: focus.currentSubjects?.isEmpty == false ? .handPicked : .declined,
      proposal: focus.proposal)
  }

  /// "Your plan stays as it was" would deny the lessons it just skipped.
  private var saidDecision: PlanChangeDecision? {
    let skips = (focusTest.checkpoint?.lessonsSkipped ?? 0) > 0
    return decision == .declined && skips ? nil : decision
  }

  /// The focus the test proposes for a plan that's already there, until the learner answers it.
  private var waitingProposal: LearnView.PlanChange? {
    guard host == .plan, decision == nil, focus?.state == .proposed,
      let proposal = repriced ?? focus?.proposal, proposal.canApply
    else {
      return nil
    }

    return proposal
  }

  /// Main's `FocusProposal`: a question, so its answers are the screen's buttons.
  private func proposalScreen(_ proposal: LearnView.PlanChange) -> some View {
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
        PlanEffectDiff(effect: proposal.effect, repriced: repriced != nil)
      }

      FocusTestSaveFailure(failed: decideFailed)
    }
    .bottomBar {
      StepButtons(
        continueLabel: Text(FocusTestCopy.changePlan),
        skipLabel: Text(FocusTestCopy.notNow),
        onContinue: { decide(.applied, on: proposal) },
        onSkip: { decide(.declined, on: proposal) })
    }
    .onboardingColumn()
    .environment(\.isSavingAnswer, deciding != nil)
  }

  private var result: some View {
    let rows = focusTest.focusRows
    let lessonsSkipped = focusTest.checkpoint?.lessonsSkipped ?? 0
    return ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 4) {
          PageHeader(
            title(rows: rows.count, lessonsSkipped: lessonsSkipped),
            chip: Chip(Text(FocusTestCopy.name)),
            supporting: decision == nil ? earlierAnswersLine : nil
          )

          if let saidDecision {
            answerLead(saidDecision)
          }
        }
      }

      if !rows.isEmpty {
        focusList

        if lessonsSkipped > 0 {
          FocusFact(
            label: Text(
              "Your plan skips", tableName: "FocusTest",
              comment:
                "On the Focus test's result, a small label over how many lessons the plan skips, such as “193 lessons”."
            ),
            fact: Text(
              "\(lessonsSkipped) lessons", tableName: "FocusTest",
              comment: "Under “Your plan skips”: how many lessons the test's answers took out"))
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

  /// Why a test the learner asked for asked nothing.
  private var earlierAnswersLine: Text? {
    guard focusTest.checkpoint?.fromEarlierAnswers == true else {
      return nil
    }

    return Text(
      "We used your earlier answers, so you don’t need to take this test.",
      tableName: "FocusTest",
      comment:
        "Under the Focus test's result when the learner's answers for another exam left it nothing to ask"
    )
  }

  /// What the learner's answer to the proposal did, with a way to undo it while it can be.
  private func answerLead(_ decision: PlanChangeDecision) -> some View {
    FlowLayout(spacing: 12, rowSpacing: 8) {
      Text(Self.answerLine(decision))
        .typeStyle(.body)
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
  }

  @ViewBuilder
  private var focusList: some View {
    FocusSubjectRows(rows: focusTest.focusRows, subjects: focusTest.subjects)
    if decision != .applied, let names = focus?.currentSubjects, !names.isEmpty {
      FocusFact(
        label: Text("Your plan’s focus", tableName: "FocusTest"),
        fact: Text(verbatim: names.formatted(.list(type: .and))))
    }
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
    case .current, .proposed, .suggested, nil:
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
    case .proposed, .suggested, nil:
      nil
    }
  }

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
        comment: "[subject] Beside “Your plan's focus”: the plan gives no subject more time.")
    case .proposed, .suggested:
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

  @ViewBuilder
  private var planRows: some View {
    Section {
      if focus != nil, changeFocus != nil {
        ExamSheetRow(title: focusTitle, systemImage: "scope", tag: planFocusMark) {
          sheet = .focus
        }
      }

      if let offer = focusTest.offers.first {
        ExamSheetRow(
          title: Text(FocusTestCopy.name(of: .wholeCourse)), systemImage: "timer",
          trailing: Text(verbatim: TestCopy.about(minutes: offer.minutes))
        ) {
          sheet = .fullTest
        }
      }
    }
  }

  private var focusTitle: Text {
    focus?.currentSubjects?.isEmpty == false
      ? Text(
        "Change focus", tableName: "FocusTest",
        comment: "Opens the choice of the subjects the plan gives more time")
      : Text(
        "Your plan’s focus", tableName: "FocusTest",
        comment: "A row on the Focus test's result: the subjects the plan gives more time")
  }

  private enum Sheet: Identifiable {
    case focus
    case fullTest

    var id: Self { self }
  }

  @ViewBuilder
  private func sheetContent(_ sheet: Sheet) -> some View {
    switch sheet {
    case .focus:
      DetailsSheet(title: focusTitle) {
        Section {
          if let planLine {
            Text(planLine)
              .foregroundStyle(.mutedForeground)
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
          .listRowSeparator(.hidden)
        }
      }
    case .fullTest:
      DetailsSheet(title: Text(FocusTestCopy.name(of: .wholeCourse))) {
        Section {
          Text(FocusTestCopy.fullLine)
            .foregroundStyle(.mutedForeground)

          Button {
            leave(to: .fullTest)
          } label: {
            Text(TestCopy.start)
              .frame(maxWidth: .infinity)
          }
          .buttonStyle(.outline)
          .controlSize(.large)
          .disabled(pressed != nil)
        }
      }
    }
  }

  private enum SheetExit {
    case changeFocus
    case fullTest
  }

  private func leave(to exit: SheetExit) {
    sheetExit = exit
    sheet = nil
  }

  private func leaveSheet() {
    let exit = sheetExit
    sheetExit = nil

    switch exit {
    case .changeFocus:
      changeFocus?()
    case .fullTest:
      onContinueTest()
    case nil:
      break
    }
  }

  private func decide(_ status: PlanChangeDecision, on change: LearnView.PlanChange) {
    guard deciding == nil else {
      return
    }

    deciding = status
    proposalSave.run {
      switch await plans.decide(change, goalId: goalID, decision: status) {
      case .done(let saved?) where saved.status == "proposed":
        repriced = saved
      case .done(let saved?):
        answered = saved
        decision = status
      case .done(nil), .failed:
        return false
      case .obsolete:
        return nil
      }
      return true
    } then: { _ in
      deciding = nil
    }
  }
}

/// What the plan does, under its small label.
private struct FocusFact: View {
  let label: Text
  let fact: Text

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 4) {
        label
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)

        fact
          .typeStyle(.rowTitle)
      }
      .accessibilityElement(children: .combine)
    }
  }
}
