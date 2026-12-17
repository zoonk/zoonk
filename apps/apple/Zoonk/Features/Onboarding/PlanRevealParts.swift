import SwiftUI

/// "Your plan is ready" with the goal's name under it, which Today leaves out: the name is already
/// in its switcher. While its first lessons are chosen it says so.
struct RevealHeading: View {
  let goalName: String
  var preparing = false

  @Environment(\.revealStart) private var todayStart

  var body: some View {
    StepHeader(
      title: preparing
        ? Text(
          "Choosing your first lessons", tableName: "Onboarding",
          comment: "The plan's first screen while its first lessons are being chosen")
        : Text(.planReady),
      description: todayStart == nil ? Text(verbatim: goalName) : nil,
      linesUpWithSteps: false)
  }
}

/// Main's `getFirstSet`: the plan's first block and the stop Start opens; nil while its lessons are
/// being chosen.
struct RevealFirstSet: Equatable {
  let next: StudyNext
  let stop: GoalStop

  init?(_ next: GoalNext?) {
    guard case .study(let study) = next,
      let stop = study.block.stops.first(where: { $0.key == study.nextKey })
    else {
      return nil
    }

    self.next = study
    self.stop = stop
  }
}

/// Main's `FirstSetRows`: the block's lessons, the one Start opens as the highlighted tile, which
/// does what the bar's Start does. "Start here" before any of them is done, "Up next" after.
struct RevealFirstSetSection: View {
  let first: RevealFirstSet
  let isBusy: Bool
  let start: () -> Void

  var body: some View {
    let isUntouched = first.next.block.stops.first?.key == first.stop.key

    Section {
      ForEach(first.next.block.stops) { stop in
        if stop.key == first.stop.key {
          Button(action: start) {
            StopTile(stop: stop, isBusy: isBusy, showsSummary: false)
              .contentShape(.rect)
          }
          .tint(.primary)
          .disabled(isBusy)
          .accessibilityBusy(isBusy)
          .listRowSeparator(.hidden)
        } else {
          StopRow(stop: stop)
        }
      }
    } header: {
      SectionTitle(
        isUntouched
          ? Text(
            "Start here", tableName: "Onboarding",
            comment:
              "Over the first few lessons of a plan that was just made, the first one highlighted.")
          : Text("Up next", tableName: "Onboarding", comment: "Over the plan's next lessons"))
    }
  }
}

/// Main's `RevealPathRow`: the rest of the plan behind one row, by its stages, opening the path.
struct RevealPathRow: View {
  let plan: GoalPlan
  let open: () -> Void

  var body: some View {
    if !plan.stages.isEmpty {
      Section {
        Button(action: open) {
          ListRow(Text("Your path", tableName: "Plan", comment: "Opens the plan's phases")) {
            Image(systemName: "map")
          } trailing: {
            Text(
              "\(plan.stages.count) stages", tableName: "Plan",
              comment: "How many numbered parts a learning plan holds, each about ten lessons long")
          }
          .disclosureChevron()
          .contentShape(.rect)
        }
        .tint(.primary)
      }
    }
  }
}

/// How the reveal's action ended when it didn't open the step.
enum RevealStartFailure {
  case save
  case open
}

extension EnvironmentValues {
  /// Today keeps the reveal's start above its states: ending the reveal swaps Today's reveal for
  /// Today before the step opens.
  @Entry var revealStart: VisitRequest<RevealStartFailure>?
}

/// The reveal's action: it opens the first set's next stop the way Today's does, so the learner
/// comes back from it to Today; with none to open, Today. Either way the reveal ends first: until
/// that's saved, Today brings the learner back to it, so a failed save stays there to try again.
@MainActor
struct RevealStarter {
  let router: AppRouter
  let markRevealed: () async throws -> Void
  /// The stop opens over Today, which reads what's next.
  let readToday: () async -> Void
  let open: () async -> MutationResult<StudyDestination>

  func start(opens: Bool) async -> RevealStartFailure? {
    let shown = router.shown

    do {
      try await markRevealed()
    } catch is CancellationError {
      return nil
    } catch {
      return .save
    }

    await readToday()

    // A learner who left the reveal while it saved isn't taken anywhere.
    guard !Task.isCancelled, router.shown == shown else {
      return nil
    }

    guard opens else {
      router.showRoot(of: .today)
      return nil
    }

    switch await open() {
    case .done(let destination) where !Task.isCancelled && router.shown == shown:
      router.showRoot(of: .today)
      router.openStudy(destination)
    case .failed:
      return .open
    case .done, .obsolete:
      break
    }

    return nil
  }
}
