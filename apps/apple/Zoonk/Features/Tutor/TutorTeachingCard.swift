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

/// Main's `TutorTeachingCard`: a change to how the goal's lessons teach. It leads with this screen
/// drawn in the new form, marks what it reaches, and changes nothing until Apply, which shows only
/// once the drawing passed its checks. A plan change it applies sits inside it, with no buttons of
/// its own.
struct TutorTeachingCard: View {
  @Environment(\.tutorPrimaryAction) private var primaryAction

  let change: Components.Schemas.TeachingChange
  let figure: TutorFigure?
  let plan: Components.Schemas.PlanChange?
  let lessonId: String?
  let decisions: TutorPlanDecisions
  let decide: @MainActor (TeachingChangeDecision) async -> MutationResult<Void>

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

        if let figure, change.reach.contains(.screen) {
          TutorFigureFrame(figure: figure)
        }

        reach

        if let plan, change.reach.contains(.plan) {
          TutorPlanChangeCard(
            change: plan, lessonId: lessonId, decisions: decisions, isEmbedded: true
          ) { _ in .done(()) }
        }

        if let statusLine {
          Text(statusLine)
            .accessibilityHidden(true)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }

        actions

        if request?.outcome == .failed {
          FailureLine(
            message: LocalizedStringResource("That didn’t save. Try again.", table: "Tutor")
          )
          .typeStyle(.note)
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

  private var reach: some View {
    FlowLayout(spacing: 20, rowSpacing: 4) {
      ForEach(change.reach, id: \.self) { part in
        switch part {
        case .screen:
          Label {
            Text("This screen", tableName: "Tutor")
          } icon: {
            Image(systemName: "iphone")
          }
        case .lessons:
          Label {
            Text("Next lessons", tableName: "Tutor")
          } icon: {
            Image(systemName: "square.3.layers.3d")
          }
        case .plan:
          Label {
            Text("Plan", tableName: "Tutor", comment: "A change card's mark: it changes the plan")
          } icon: {
            Image(systemName: "point.topleft.down.to.point.bottomright.curvepath")
          }
        case .unrecognized:
          EmptyView()
        }
      }
    }
    .typeStyle(.note)
    .foregroundStyle(.mutedForeground)
  }

  @ViewBuilder
  private var actions: some View {
    let isSaving = request?.isRunning == true

    switch change.status {
    case .proposed where change.canApply:
      BusyButton(isBusy: isSaving, icon: .check) {
        answer(.applied)
      } label: {
        Text("Apply", tableName: "Tutor", comment: "Applies a change the buddy proposed")
      }
      .buttonStyle(primaryAction?.changeStyle ?? .mainAction)
      .buttonSizing(.flexible)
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
