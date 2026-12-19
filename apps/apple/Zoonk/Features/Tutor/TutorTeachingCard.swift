import SwiftUI

struct TutorTeachingCard: View {
  @Environment(\.tutorPrimaryAction) private var primaryAction

  let change: Components.Schemas.TeachingChange
  let figure: Components.Schemas.TutorFigure?
  let decisions: TutorPlanDecisions
  let decide: @MainActor (TeachingDecision) async -> Bool

  @AccessibilityFocusState private var isResultFocused: Bool

  private var request: VisitRequest<TutorPlanDecisions.Outcome>? { decisions[change.id] }

  var body: some View {
    GroupBox {
      VStack(alignment: .leading, spacing: 16) {
        Group {
          if let title = figure?.form.title {
            Text(title)
          } else {
            Text(verbatim: change.text)
          }
        }
        .typeStyle(.note.weight(.semibold))
        .accessibilityAddTraits(.isHeader)
        .accessibilityFocused($isResultFocused)

        if figure != nil { Text(verbatim: change.text).typeStyle(.note) }

        if change.status == .applied {
          BusyButton(isBusy: request?.isRunning == true, icon: .undo) {
            answer(.undone)
          } label: {
            Text("Undo", tableName: "Tutor")
          }
          .buttonStyle(.outline)
          .controlSize(.small)
        } else if change.canApply,
          figure == nil || figure?.status == .failed
            || (figure?.status == .ready && figure?.content != nil)
        {
          BusyButton(isBusy: request?.isRunning == true) {
            answer(.applied)
          } label: {
            Text(
              "Prefer for explanations", tableName: "Tutor",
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

        if let figure, figure.status != .failed {
          switch figure.status {
          case .failed, .unrecognized:
            Text("Something went wrong. Try again.", tableName: "Tutor")
              .typeStyle(.note)
          case .drawing, .ready:
            if figure.status == .ready, let content = figure.content?.value1 {
              LessonFigureView(content: content)
                .environment(decisions.preview(for: figure.id))
            } else {
              drawing
            }
          }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .contain)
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
      block.frame(height: 72).scaleEffect(x: 0.5, anchor: .leading)
      block.aspectRatio(8 / 5, contentMode: .fit)
      block.frame(height: 160)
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

extension Components.Schemas.TutorFigure.FormPayload {
  fileprivate var title: LocalizedStringResource? {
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
