import SwiftUI

/// A whole onboarding mission the learner's press just finished, with the mission that follows.
struct MissionMoment: Hashable, Sendable {
  let mission: OnboardingMissions.MissionKey
  let next: OnboardingMissions.MissionKey?
  let nextSteps: Int
  /// Mission steps, for the ring's arcs.
  let steps: Int
}

extension OnboardingMissions {
  /// The moment for each mission this write finished, in order. Reads and retries name none. What
  /// follows is the mission Today's row goes on with, so the two never name different ones.
  var moments: [MissionMoment] {
    let next = current

    return finished.compactMap { key in
      guard let mission = missions.first(where: { $0.key == key }) else { return nil }
      return MissionMoment(
        mission: key, next: next?.key, nextSteps: next?.total ?? 0, steps: max(mission.total, 1))
    }
  }
}

extension AppRouter {
  /// Main's: a write that finished a mission plays its moment once, right after the press, over
  /// where the press went. Continue closes it. Never on a read.
  func celebrate(_ missions: OnboardingMissions?) {
    celebrate(missions?.moments ?? [])
  }

  fileprivate func celebrate(_ moments: [MissionMoment]) {
    guard !moments.isEmpty else { return }
    open(.missionDone(moments))
  }
}

/// Main's `MissionDone`: on a lesson end's stage, the mission's ring closed in violet with the
/// buddy inside it, the mission's name, "Mission done" and the next mission as one row. Arriving,
/// the ring's last arc fills and the buddy cheers; Reduce Motion shows it closed and still.
struct MissionMomentStage: View {
  let moment: MissionMoment
  let arrives: Bool

  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var closed = false
  @State private var cue: ActCue<BuddyAct>?
  @ScaledMetric(relativeTo: .largeTitle) private var ring = 200.0

  private var plays: Bool { arrives && !reduceMotion }

  var body: some View {
    Stage(
      title: Text(moment.mission.name),
      detail: Text(
        "Mission done", tableName: "Session",
        comment: "Under the name of the mission the task just finished.")
    ) {
      MissionsRing(
        done: closed || !plays ? moment.steps : moment.steps - 1, total: moment.steps,
        lineWidth: 7, gap: .degrees(9)
      ) {
        BuddyCharacter(
          look: learner.summary.value?.buddy ?? BuddyLook(), expression: .happy, cue: cue
        )
        .padding(ring * 0.08)
      }
      .frame(width: min(ring, 240), height: min(ring, 240))
      .accessibilityHidden(true)
    } readouts: {
      if let next = moment.next {
        NextMissionRow(mission: next, steps: moment.nextSteps)
          .padding(.top, 8)
      }
    }
    .task {
      guard plays, !closed else { return }
      try? await Task.sleep(for: .seconds(0.15))
      withAnimation(.easeOut(duration: 0.45)) { closed = true }
      try? await Task.sleep(for: .seconds(0.45))
      cue = ActCue(id: 1, act: .cheer)
    }
  }
}

/// After an act with no end story, the moment as a one-screen story over where the press went:
/// it plays the `mission` sound and its two taps once, and Continue closes it, after the next one
/// when the write finished more than one.
struct MissionDoneScreen: View {
  let moments: [MissionMoment]

  @Environment(AppRouter.self) private var router
  @State private var index = 0

  var body: some View {
    NavigationStack {
      MissionDonePage(moment: moments[index]) {
        if index + 1 < moments.count {
          index += 1
        } else {
          router.dismissTask()
        }
      }
      .id(index)
      .closesTask()
    }
  }
}

private struct MissionDonePage: View {
  let moment: MissionMoment
  let onContinue: () -> Void

  @Environment(SettingsStore.self) private var settings
  @State private var played = false

  var body: some View {
    PracticeTaskLayout(isResult: true, centersContent: true) {
      MissionMomentStage(moment: moment, arrives: !played)
    } actions: {
      PracticeActionRow {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Continue", table: "Session",
            comment: "Leaves a finished mission's screen for where the learner was going"),
          action: onContinue)
      }
    }
    .onAppear {
      guard !played else { return }
      Sounds.shared.play(.mission, silent: settings.preferences.value?.soundsEnabled == false)
    }
    .task { played = true }
  }
}

/// The mission that follows, as one row: a small open ring around the buddy's face, its name and
/// how many steps it has.
private struct NextMissionRow: View {
  let mission: OnboardingMissions.MissionKey
  let steps: Int

  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .body) private var face = 32.0

  var body: some View {
    HStack(spacing: 12) {
      MissionsRing(done: 0, total: max(steps, 1), lineWidth: 2) {
        BuddyCharacter(
          look: learner.summary.value?.buddy ?? BuddyLook(), expression: .happy, crop: .face)
      }
      .frame(width: face, height: face)
      .accessibilityHidden(true)

      AccessibilityStack(spacing: 12, stackedSpacing: 4) {
        Text(
          "Next: \(String(localized: mission.name))", tableName: "Session",
          comment: "The mission after the one just finished, such as Next: Study tools"
        )
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))
        .frame(maxWidth: .infinity, alignment: .leading)

        Text(
          "\(steps) steps", tableName: "Session",
          comment: "How many steps the next mission has"
        )
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
      }
    }
    .padding(16)
    .frame(maxWidth: isStacked ? .infinity : 360)
    .panel()
    .accessibilityElement(children: .combine)
  }
}

/// Writes that answer with the learner's onboarding missions and lead nowhere of their own, such
/// as saving a lesson or changing the plan, hand the missions here; the window plays the moment of
/// each mission they finished. A test hands them over as its result closes. Writes that navigate
/// call `celebrate` themselves, after it.
@MainActor
@Observable
final class MissionMomentInbox {
  private(set) var heard: [MissionMoment] = []

  nonisolated init() {}

  func hear(_ missions: OnboardingMissions?) {
    heard += missions?.moments ?? []
  }

  func take() -> [MissionMoment] {
    defer { heard = [] }
    return heard
  }
}

extension View {
  /// The window plays the moments its writes hand the inbox.
  func playsMissionMoments() -> some View {
    modifier(MissionMomentPlayer())
  }
}

private struct MissionMomentPlayer: ViewModifier {
  @Environment(AppRouter.self) private var router
  @Environment(MissionMomentInbox.self) private var inbox

  /// A sheet open in the window, such as Settings or Adjust plan, closes first: the learner may still
  /// be using it.
  func body(content: Content) -> some View {
    content.onChange(of: !inbox.heard.isEmpty && !router.hasSheet) { _, plays in
      if plays {
        router.celebrate(inbox.take())
      }
    }
  }
}
