import SwiftUI

extension Components.Schemas.TeachingChange.FormsPayloadPayload {
  /// Main's `useFormName`: what the change makes the lessons lead with.
  var name: LocalizedStringResource? {
    switch self {
    case .diagram, .explorable:
      LocalizedStringResource(
        "Diagrams", table: "Tutor", comment: "Title of a change that has lessons lead with diagrams"
      )
    case .table: LocalizedStringResource("Tables", table: "Tutor")
    case .chart: LocalizedStringResource("Charts", table: "Tutor")
    case .timeline: LocalizedStringResource("Timelines", table: "Tutor")
    case .workedSteps: LocalizedStringResource("Worked steps", table: "Tutor")
    case .code:
      LocalizedStringResource(
        "Code", table: "Tutor", comment: "Title of a change that has lessons lead with code")
    case .scene:
      LocalizedStringResource(
        "Pictures", table: "Tutor", comment: "Title of a change that has lessons lead with scenes")
    case .unrecognized: nil
    }
  }
}

/// Holds the drawing's final size while it's drawn and checked, so nothing moves when it lands.
struct TutorFigureFrame: View {
  let figure: TutorFigure
  @State private var work = ActivityWork()

  var body: some View {
    switch figure.status {
    case .failed, .unrecognized:
      EmptyView()
    case .drawing, .ready:
      if figure.status == .ready, let content = figure.content {
        ExploredActivityView(explore: content)
          .environment(work)
      } else {
        drawing
      }
    }
  }

  private var drawing: some View {
    VStack(alignment: .leading, spacing: 12) {
      block.frame(height: 16).containerRelativeFrame(.horizontal) { width, _ in width / 3 }
      block.frame(height: 72).containerRelativeFrame(.horizontal) { width, _ in width / 2 }
      block.aspectRatio(8 / 5, contentMode: .fit)
      block.frame(height: 160)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(16)
    .background(Color.muted.opacity(0.4), in: .rect(cornerRadius: Radius.xl, style: .continuous))
    .accessibilityElement()
    .accessibilityLabel(Text("Drawing it…", tableName: "Tutor"))
  }

  private var block: some View {
    RoundedRectangle(cornerRadius: Radius.xl, style: .continuous).fill(Color.muted)
  }
}

/// A drawing the answer carries on its own, with no change to apply.
struct TutorFigureView: View {
  let figure: TutorFigure

  var body: some View {
    if figure.status != .failed {
      TutorFigureFrame(figure: figure)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text("Drawing", tableName: "Tutor"))
    }
  }
}

/// Main's `TutorTeachingCard`: a change to how the goal's lessons teach. Apply, labeled with what it
/// reaches, comes right under the title, so a phone reaches it without scrolling past the drawing
/// of this screen in the new form, which follows as its preview. Apply shows once the drawing
/// passed its checks, and again after Undo. A plan change it applies sits inside it, with no
/// buttons of its own.
struct TutorTeachingCard: View {
  @Environment(\.tutorPrimaryAction) private var primaryAction

  let change: Components.Schemas.TeachingChange
  let figure: TutorFigure?
  let plan: Components.Schemas.PlanChange?
  let lessonId: String?
  let decisions: TutorPlanDecisions
  let decide: @MainActor (TeachingChangeDecision) async -> MutationResult<Bool>

  @AccessibilityFocusState private var isResultFocused: Bool

  private var request: VisitRequest<TutorPlanDecisions.Outcome>? { decisions[change.id] }

  var body: some View {
    GroupBox {
      VStack(alignment: .leading, spacing: 16) {
        Text(title)
          .typeStyle(.body.weight(.semibold))
          .accessibilityAddTraits(.isHeader)
          .accessibilityValue(Text(statusLine ?? ""))
          .accessibilityFocused($isResultFocused)

        if let plan, change.reach.contains(.plan) {
          TutorPlanChangeCard(
            change: plan, lessonId: lessonId, decisions: decisions, isEmbedded: true
          ) { _ in .done(()) }
        }

        actions

        if let statusLine {
          Text(statusLine)
            .accessibilityHidden(true)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }

        if request?.outcome == .failed {
          FailureLine(
            message: LocalizedStringResource("That didn’t save. Try again.", table: "Tutor")
          )
          .typeStyle(.note)
        }

        if let figure, change.reach.contains(.screen) {
          TutorFigureFrame(figure: figure)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .contain)
    .onChange(of: request?.outcome) { _, outcome in
      if outcome == .applied { isResultFocused = true }
    }
  }

  private var title: String {
    change.forms.first?.name.map { String(localized: $0) } ?? change.text
  }

  /// Apply says what it reaches, so the scope needs no words of its own.
  private var applyLabel: LocalizedStringResource {
    let here = change.reach.contains(.screen)
    let plan = change.reach.contains(.plan)

    return switch (here, plan) {
    case (true, true):
      LocalizedStringResource("Apply here, to next lessons and your plan", table: "Tutor")
    case (true, false):
      LocalizedStringResource("Apply here and to next lessons", table: "Tutor")
    case (false, true):
      LocalizedStringResource("Apply to next lessons and your plan", table: "Tutor")
    case (false, false):
      LocalizedStringResource("Apply to next lessons", table: "Tutor")
    }
  }

  @ViewBuilder
  private var actions: some View {
    let isSaving = request?.isRunning == true

    switch change.status {
    case .proposed where change.canApply, .undone where change.canApply:
      BusyButton(isBusy: isSaving, icon: .check) {
        answer(.applied)
      } label: {
        Text(applyLabel)
      }
      .buttonStyle(primaryAction?.changeStyle ?? .mainAction)
      .buttonSizing(.flexible)
    case .applied where request?.outcome == .refused:
      UndoRefusedLine()
    case .applied:
      BusyButton(isBusy: isSaving, icon: .undo) {
        answer(.undone)
      } label: {
        Text("Undo", tableName: "Tutor")
      }
      .buttonStyle(.outline)
    case .proposed, .undone, .unrecognized:
      EmptyView()
    }
  }

  private var statusLine: String? {
    change.status == .undone
      ? String(localized: "Undone. Your lessons stay as they were.", table: "Tutor") : nil
  }

  private func answer(_ decision: TeachingChangeDecision) {
    decisions.teach(id: change.id) { await decide(decision) }
  }
}
