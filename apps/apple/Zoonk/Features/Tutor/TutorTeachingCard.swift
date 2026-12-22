import SwiftUI

struct TutorTeachingCard: View {
  @Environment(\.activityRenderers) private var renderers
  @Environment(\.tutorPrimaryAction) private var primaryAction

  let change: Components.Schemas.TeachingChange
  let figure: Components.Schemas.TutorFigure?
  let decisions: TutorPlanDecisions
  let decide: @MainActor (TeachingDecision) async -> Bool

  @AccessibilityFocusState private var isResultFocused: Bool

  private var ready: ActivityExploreContent? {
    guard figure?.status == .ready, let content = figure?.content?.value1,
      renderers.drawing(content) != nil
    else { return nil }
    return content
  }

  private var request: VisitRequest<TutorPlanDecisions.Outcome>? { decisions[change.id] }

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      if let figure, figure.status == .drawing || figure.status == .ready {
        if let content = ready {
          LessonFigureView(content: content)
            .environment(decisions.preview(for: figure.id))
            .frame(minHeight: change.form == .table ? 184 : nil, alignment: .top)
        } else if figure.status == .ready, figure.content != nil {
          Text(
            "Update the app to see this", tableName: "DesignSystem",
            comment:
              "Sentence telling the learner what to do, as the title in place of a page the installed version of the app can't show. The button under it opens the app's store page."
          )
          .typeStyle(.body)
        } else {
          drawing
        }
      }

      if change.status == .applied {
        BusyButton(isBusy: request?.isRunning == true, icon: .undo) {
          answer(.undone)
        } label: {
          Text("Undo", tableName: "Tutor")
        }
        .buttonStyle(.outline)
        .controlSize(.small)
      } else if figure?.status == .drawing {
        block.frame(height: 44).accessibilityHidden(true)
      } else if change.canApply,
        figure == nil || figure?.status == .failed
          || ready != nil
      {
        BusyButton(isBusy: request?.isRunning == true) {
          answer(.applied)
        } label: {
          Text(
            "Use in my lessons", tableName: "Tutor",
            comment: "Keeps this drawing on this lesson screen and the request for the goal.")
        }
        .buttonStyle(primaryAction?.changeStyle ?? .mainAction)
        .buttonSizing(.flexible)
      }

      if request?.outcome == .failed {
        FailureLine(
          message: LocalizedStringResource("That didn’t save. Try again.", table: "Tutor")
        )
        .typeStyle(.note)
      }

      if change.status == .undone {
        Text(
          "Undone.", tableName: "Tutor",
          comment: "The learner undid a change to how a lesson is shown."
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(change.form.title.map { Text($0) } ?? Text(verbatim: ""))
    .accessibilityValue(
      Text("I couldn’t draw this example.", tableName: "Tutor"),
      isEnabled: figure?.status == .failed
    )
    .accessibilityFocused($isResultFocused)
    .onChange(of: request?.outcome) { _, outcome in
      if outcome == .applied { isResultFocused = true }
    }
  }

  private func answer(_ status: TeachingDecision) {
    decisions.apply(turnID: change.id) { await decide(status) }
  }

  private var drawing: some View {
    VStack(alignment: .leading, spacing: 12) {
      block.frame(height: 16).scaleEffect(x: 1 / 3, anchor: .leading)
      if change.form == .table || change.form == .workedSteps {
        if change.form == .table {
          block.frame(height: 24)
          block.frame(height: 24).scaleEffect(x: 2 / 3, anchor: .leading)
        }
        block.frame(height: 20)
        block.frame(height: 20).scaleEffect(x: 2 / 3, anchor: .leading)
      } else {
        block.frame(height: 72).scaleEffect(x: 0.5, anchor: .leading)
        block.aspectRatio(8 / 5, contentMode: .fit)
        block.frame(height: 160)
      }
    }
    .padding(16)
    .background(Color.muted.opacity(0.4), in: .rect(cornerRadius: Radius.xl, style: .continuous))
    .accessibilityElement()
    .accessibilityLabel(
      Text(
        "Drawing it…", tableName: "Tutor",
        comment: "The buddy is drawing a requested view of a lesson."))
  }

  private var block: some View {
    RoundedRectangle(cornerRadius: Radius.xl, style: .continuous).fill(Color.muted)
  }
}

extension Components.Schemas.TeachingChange.FormPayload {
  var title: LocalizedStringResource? {
    switch self {
    case .diagram, .explorable:
      LocalizedStringResource("Diagrams", table: "Tutor", comment: "Title of a requested diagram.")
    case .table:
      LocalizedStringResource("Tables", table: "Tutor", comment: "Title of a requested table.")
    case .chart:
      LocalizedStringResource("Charts", table: "Tutor", comment: "Title of a requested chart.")
    case .timeline:
      LocalizedStringResource(
        "Timelines", table: "Tutor", comment: "Title of a requested timeline.")
    case .workedSteps:
      LocalizedStringResource("Worked steps", table: "Tutor", comment: "Title of a worked example.")
    case .code:
      LocalizedStringResource(
        "Code", table: "Tutor", comment: "Title of a program the learner can run.")
    case .unrecognized: nil
    }
  }
}
