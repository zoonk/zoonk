import SwiftUI

/// "Add back" on the Plan's skipped rows, owned by the Plan above its panes: one row saves at a
/// time, and how it ended belongs to the visit that asked.
@MainActor
@Observable
final class PlanAddBack {
  /// False once a save failed.
  let request = VisitRequest<Bool>()
  private(set) var key: String?

  /// A lesson brought back here was handled, so Today's Undo for the last skip is no longer offered.
  func run(_ key: String, goalId: String, store: PlanStore, today: TodayStore) {
    self.key = key
    request.run {
      switch await store.addBack(goalId: goalId, key: key) {
      case .done(true):
        today.forgetSkip()
        return nil
      case .obsolete: return nil
      case .done(false), .failed: return false
      }
    }
  }

  func isRunning(_ key: String) -> Bool { request.isRunning && self.key == key }
  func failed(_ key: String) -> Bool { request.outcome == false && self.key == key }
}

/// Main's `PlanSkipped`: the Plan's last row, what the learner skipped and what a test found they
/// know, each with Add back, which brings exactly that row back to its place on the path.
struct PlanSkippedSection: View {
  @Environment(PlanStore.self) private var store

  let context: PlanContext

  var body: some View {
    let skipped = context.plan.skipped

    if !skipped.rows.isEmpty {
      PageSection {
        DisclosureGroup(isExpanded: fold("skipped")) {
          ForEach(skipped.rows) { row in
            SkippedRowView(row: row, context: context, isOpen: fold("skipped:\(row.key)"))
          }
        } label: {
          ListRow(
            Text(
              LocalizedStringResource(
                "planSkippedFold", defaultValue: "Skipped", table: "Plan",
                comment:
                  "[skipped-fold] Title of the list of skipped lessons at the end of a learner's plan, beside how many lessons it holds."
              )
            )
            .foregroundStyle(.mutedForeground)
          ) {
            EmptyView()
          } trailing: {
            if skipped.lessons > 0 {
              Text(verbatim: planLessonCount(skipped.lessons))
            }
          }
        }
        // Its rows keep the row's edge, as main's fold.
        .disclosureGroupStyle(.foldOnRail)
      } header: {
        EmptyView()
      }
    }
  }

  private func fold(_ id: String) -> Binding<Bool> {
    Binding {
      store.pathFoldOpen(goalId: context.goal.id, fold: id)
    } set: {
      store.setPathFoldOpen(goalId: context.goal.id, fold: id, $0)
    }
  }
}

/// A row the learner can bring back, its Add back outside whatever its title opens. A group opens
/// to its lessons, each with its own Add back.
private struct SkippedRowView: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let row: GoalPlan.Skipped.Row
  let context: PlanContext
  @Binding var isOpen: Bool

  /// Main's group of skipped lessons is a list of its own under its row.
  @State private var nest = UUID()

  var body: some View {
    let hasItems = !row.items.isEmpty

    SkippedLine(key: row.key, context: context) {
      if hasItems {
        Button {
          withAnimation(reduceMotion ? nil : .default) { isOpen.toggle() }
        } label: {
          line(hasItems: true)
        }
        .tint(.primary)
        .accessibilityValue(
          isOpen
            ? Text("Expanded", tableName: "DesignSystem", comment: "VoiceOver: a fold that is open")
            : Text(
              "Collapsed", tableName: "DesignSystem", comment: "VoiceOver: a fold that is closed"))
      } else {
        line(hasItems: false)
      }
    }

    if hasItems, isOpen {
      ForEach(row.items) { item in
        SkippedLine(key: item.key, context: context) {
          Text(verbatim: item.title)
            .layoutPart(.label, text: Text(verbatim: item.title))
            .typeStyle(.rowTitle)
            .foregroundStyle(.mutedForeground)
            .padding(.leading, 20)
        }
      }
      .layoutNest(nest)
    }
  }

  /// Its name and its lessons, which end on one edge, where a group's chevron stands.
  private func line(hasItems: Bool) -> some View {
    HStack(spacing: 12) {
      title
        .frame(maxWidth: .infinity, alignment: .leading)

      if hasItems || row.lessons > 1 {
        Text(verbatim: planLessonCount(row.lessons))
          .layoutPart(.value)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }

      DisclosureChevron(foldIsOpen: isOpen, holdsRoom: !hasItems)
    }
    .contentShape(.rect)
  }

  private var title: some View {
    Text(verbatim: row.name)
      .layoutPart(.label, text: Text(verbatim: row.name))
      .typeStyle(.rowTitle)
      .foregroundStyle(.mutedForeground)
  }
}

private struct SkippedLine<Title: View>: View {
  @Environment(PlanStore.self) private var store
  @Environment(TodayStore.self) private var today

  let key: String
  let context: PlanContext
  @ViewBuilder let title: Title

  var body: some View {
    let adding = context.addBack

    HStack(spacing: 12) {
      title
        .frame(maxWidth: .infinity, alignment: .leading)

      VStack(alignment: .trailing, spacing: 4) {
        BusyButton(isBusy: adding.isRunning(key)) {
          adding.run(key, goalId: context.goal.id, store: store, today: today)
        } label: {
          Text(
            "Add back", tableName: "Plan",
            comment:
              "Brings a skipped lesson, chapter or subject back to its place on the learner's plan."
          )
        }
        .buttonStyle(.outline)
        .controlSize(.small)
        .disabled(adding.request.isRunning && !adding.isRunning(key))

        if adding.failed(key) {
          FailureLine(
            message: LocalizedStringResource(
              "That didn’t save. Try again.", table: "Today", comment: "A change couldn't be saved")
          )
          .typeStyle(.note)
        }
      }
      // What closes the row, after any chevron its title has.
      .layoutPart(.end, words: false)
    }
    .frame(minHeight: 44)
    .layoutRow(.listGroup)
  }
}
