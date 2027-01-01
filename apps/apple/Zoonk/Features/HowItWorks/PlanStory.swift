import Foundation
import Observation

/// Main's `useStory`: where the learner is in the story of their goal's plan. `OnboardingStore` keeps
/// it while the app runs, so leaving the screen and coming back finds its place.
@MainActor
@Observable
final class PlanStory {
  enum Ending: String {
    case skipped
    /// They reached its last moment.
    case told
  }

  enum Phase: Equatable {
    /// Until the learner presses something in it.
    case new
    case open
    case closed(Ending)
  }

  let beats: [PlanBeat]
  private(set) var phase = Phase.new
  private(set) var index = 0
  private(set) var isTurned = false

  @ObservationIgnored private let goalID: String
  @ObservationIgnored private let track: @MainActor (AnalyticsEvent.OnboardingStage) -> Void

  init(
    goalID: String, kind: LearnerGoal.Kind,
    track: @escaping @MainActor (AnalyticsEvent.OnboardingStage) -> Void = {
      UsageAnalytics.track(.onboardingProgressed($0, at: .now))
    }
  ) {
    self.goalID = goalID
    self.track = track
    beats = PlanBeat.all(of: kind)
  }

  var beat: PlanBeat { beats[index] }

  var isLast: Bool { index == beats.count - 1 }

  /// Read to its end: nothing of it is left to show.
  var isOver: Bool { isTurned && isLast }

  /// From its first moment, for a learner who asks how it works.
  func open() {
    phase = .open
    index = 0
    isTurned = false
  }

  /// Turns the moment, then opens the next one; the last one's ends the story.
  func press() {
    if !isTurned {
      phase = .open
      isTurned = true
    } else if isLast {
      close(.told)
    } else {
      index += 1
      isTurned = false
    }
  }

  func skip() {
    close(.skipped)
  }

  private func close(_ ending: Ending) {
    phase = .closed(ending)
    track(.howItWorksClosed(goalID: goalID, step: beat.rawValue, ending: ending))
  }
}
