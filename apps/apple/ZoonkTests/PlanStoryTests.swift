import Testing

@testable import Zoonk

/// Main's `use-story.ts`: where a learner is in the story of how their plan works. A wrong place
/// traps them in it, or hides it for good from one who only skipped it.
@MainActor
struct PlanStoryTests {
  private final class Log {
    var stages: [AnalyticsEvent.OnboardingStage] = []
  }

  private let log = Log()

  private func story(_ kind: LearnerGoal.Kind) -> PlanStory {
    PlanStory(goalID: "goal", kind: kind) { [log] in log.stages.append($0) }
  }

  @Test func opensOneBeatAPressUntilItIsTold() {
    let story = story(.explain)
    var seen: [PlanBeat] = []

    while story.phase == .new || story.phase == .open {
      seen.append(story.beat)
      story.press()
    }

    #expect(seen == PlanBeat.all(of: .explain))
    #expect(story.phase == .closed(.told))
    #expect(log.stages == [.howItWorksClosed(goalID: "goal", step: "plus", ending: .told)])
  }

  @Test func aSkippedStoryOpensAgainFromItsFirstBeat() {
    let story = story(.language)
    story.press()
    story.skip()

    #expect(story.phase == .closed(.skipped))
    #expect(log.stages == [.howItWorksClosed(goalID: "goal", step: "speak", ending: .skipped)])

    story.open()

    #expect(story.phase == .open)
    #expect(story.beat == .situations)
  }
}
