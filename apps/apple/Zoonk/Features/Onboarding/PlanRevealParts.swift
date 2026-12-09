import SwiftUI

enum RevealPlacement {
  case setup
  case today
}

/// "Your plan is ready", with the goal's name under it in setup: on Today the goal's name is the
/// page's already. While its first lessons are chosen it says so.
struct RevealHeading: View {
  let goalName: String
  let placement: RevealPlacement
  var preparing = false

  var goalLine: String? {
    placement == .setup ? goalName : nil
  }

  var body: some View {
    StepHeader(
      title: preparing
        ? Text(
          "Choosing your first lessons", tableName: "Onboarding",
          comment: "The plan's first screen while its first lessons are being chosen")
        : Text(.planReady),
      description: goalLine.map { Text(verbatim: $0) },
      linesUpWithSteps: false)
  }
}

/// Main's `getFirstSet`: the plan's first set and the stop Start opens; nil while its lessons are
/// being chosen.
struct RevealFirstSet: Equatable {
  let next: NextSet
  let stop: GoalStop

  init?(_ next: GoalNext?) {
    guard case .set(let set) = next,
      let stop = set.set.stops.first(where: { $0.key == set.nextKey })
    else {
      return nil
    }

    self.next = set
    self.stop = stop
  }
}

/// Main's `FirstSetRows`: the set's lessons, the one Start opens as the highlighted tile, which
/// does what the bar's Start does. "Start here" before any of them is done, "Up next" after.
struct RevealFirstSetSection: View {
  let first: RevealFirstSet
  let isBusy: Bool
  let start: () -> Void

  var body: some View {
    let isUntouched = first.next.set.stops.first?.key == first.stop.key

    Section {
      ForEach(first.next.set.stops) { stop in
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

/// Main's `RevealPathRow`: what the rest of the plan holds behind one row, by its subjects or its
/// chapters, opening the path.
struct RevealPathRow: View {
  let context: PlanContext
  let syllabus: Resource<GoalSyllabus>
  let open: () -> Void

  var body: some View {
    if let count {
      Section {
        Button(action: open) {
          ListRow(Text("Your path", tableName: "Plan", comment: "Opens the plan's phases")) {
            Image(systemName: "map")
          } trailing: {
            Text(verbatim: count)
          }
          .disclosureChevron()
          .contentShape(.rect)
        }
        .tint(.primary)
      }
    }
  }

  /// "6 chapters", or an exam's "5 subjects".
  private var count: String? {
    if let syllabus = syllabus.value, syllabus.hasSubjectPages {
      return String(
        localized: "\(syllabus.subjects.count) subjects", table: "Plan", locale: .appLanguage,
        comment: "How many subjects a plan's path holds")
    }

    let chapters = context.plan.phases.reduce(0) { total, phase in
      total + phase.chapters.filter { !$0.isWritingAhead && !$0.title.isEmpty }.count
    }

    return chapters > 0
      ? String(
        localized: "\(chapters) chapters", table: "Plan", locale: .appLanguage,
        comment: "How many chapters a subject has")
      : nil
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
