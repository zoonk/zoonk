import SwiftUI

/// "Your plan is ready" with the goal's name under it, which Today and Plan leave out: the name is
/// already in their switcher. While its first lessons are chosen it says so. Under a page's own title
/// (`isTitled`) it heads a section.
struct RevealHeading: View {
  let goalName: String
  var preparing = false
  var isTitled = false

  @Environment(\.revealStart) private var hostedStart

  var body: some View {
    if isTitled {
      title
        .typeStyle(.section)
        .accessibilityAddTraits(.isHeader)
    } else {
      StepHeader(
        title: title,
        description: hostedStart == nil ? Text(verbatim: goalName) : nil,
        linesUpWithSteps: false)
    }
  }

  private var title: Text {
    preparing
      ? Text(
        "Choosing your first lessons", tableName: "Onboarding",
        comment: "The plan's first screen while its first lessons are being chosen")
      : Text(.planReady)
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

extension GoalNext {
  /// Main's `keepShownStops`: the stops the reveal showed first, with each one's latest state. A
  /// block that gains stops while the learner looks keeps the ones they saw, so nothing moves under
  /// them. Start follows the latest next stop, so a lesson finished elsewhere meanwhile is never the
  /// one it opens; with none of the shown stops left to start, the reveal continues to Today.
  static func keepingShown(_ shown: GoalNext?, read: GoalNext?) -> GoalNext? {
    guard case .study(let was)? = shown else { return read }

    guard case .study(let now)? = read, now.block.stops.first?.key == was.block.stops.first?.key
    else { return shown }

    let latest = Dictionary(now.block.stops.map { ($0.key, $0) }) { first, _ in first }

    let block = StudyBlock(
      kind: was.block.kind, stops: was.block.stops.map { latest[$0.key] ?? $0 },
      subject: was.block.subject, title: was.block.title)

    return .study(
      StudyNext(
        block: block, datedMock: was.datedMock, mistakes: was.mistakes, exam: was.exam,
        following: was.following,
        nextKey: now.nextKey, returning: was.returning, review: was.review, stage: was.stage))
  }
}

/// Main's `FirstSetRows`: the block's lessons, the one Start opens as the highlighted tile, which
/// does what the bar's Start does. "Start here" before any of them is done, "Up next" after. The
/// line over it already shows the ones done, such as a lesson 1 finished before the plan.
struct RevealFirstSetSection: View {
  let first: RevealFirstSet
  let isBusy: Bool
  let start: () -> Void

  var body: some View {
    let isUntouched = first.next.block.stops.first?.key == first.stop.key

    Section {
      ForEach(first.next.block.stops.filter { $0.status != .done && $0.status != .known }) { stop in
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
  /// Today and Plan keep the reveal's start above their states: ending the reveal swaps it for the
  /// tab's own page before the step opens.
  @Entry var revealStart: VisitRequest<RevealStartFailure>?
}

extension VisitRequest<RevealStartFailure> {
  /// The reveal stays while its start ends it and opens the step, and to say the step didn't open.
  var keepsReveal: Bool { isRunning || outcome == .open }
}

extension View {
  /// A tab that shows a ready plan's reveal: its start belongs to this visit and to the shown goal.
  func hostsRevealStart() -> some View {
    modifier(RevealStartHost())
  }
}

private struct RevealStartHost: ViewModifier {
  @Environment(LearnerSummaryStore.self) private var learner
  @State private var revealStart = VisitRequest<RevealStartFailure>()

  func body(content: Content) -> some View {
    content
      .environment(\.revealStart, revealStart)
      .onVisitEnd { revealStart.leave() }
      .onChange(of: learner.summary.value?.shownGoal?.id) { revealStart.leave() }
  }
}

/// The reveal's action: it opens the first set's next stop the way Today's does, so the learner
/// comes back from it to Today; with none to open, Today. Either way the reveal ends first: until
/// that's saved, Today brings the learner back to it, so a failed save stays there to try again.
@MainActor
struct RevealStarter {
  let router: AppRouter
  /// Counts "See your plan" done; the missions it finished play their moment once Start lands.
  let markRevealed: () async throws -> OnboardingMissions?
  /// The stop opens over Today, which reads what's next.
  let readToday: () async -> Void
  let open: () async -> MutationResult<StudyDestination>

  func start(opens: Bool) async -> RevealStartFailure? {
    let shown = router.shown
    let missions: OnboardingMissions?

    do {
      missions = try await markRevealed()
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
      router.celebrate(missions)
      return nil
    }

    switch await open() {
    case .done(let destination) where !Task.isCancelled && router.shown == shown:
      router.showRoot(of: .today)
      router.openStudy(destination)
      router.celebrate(missions)
    case .failed:
      return .open
    case .done, .obsolete:
      break
    }

    return nil
  }
}
