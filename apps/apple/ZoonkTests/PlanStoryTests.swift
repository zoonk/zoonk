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

  @Test func turnsEachMomentThenOpensTheNextUntilItIsTold() {
    let story = story(.exam)
    var seen: [String] = []

    while story.phase == .new || story.phase == .open {
      seen.append("\(story.beat.rawValue)\(story.isTurned ? " turned" : "")")
      story.press()
    }

    #expect(
      seen == [
        "order", "order turned", "do", "do turned", "returns", "returns turned", "place",
        "place turned",
      ])
    #expect(story.phase == .closed(.told))
    #expect(log.stages == [.howItWorksClosed(goalID: "goal", step: "place", ending: .told)])
  }

  @Test func aSkippedStoryOpensAgainFromItsFirstMoment() {
    let story = story(.language)
    story.press()
    story.press()
    story.skip()

    #expect(story.phase == .closed(.skipped))
    #expect(log.stages == [.howItWorksClosed(goalID: "goal", step: "speak", ending: .skipped)])

    story.open()

    #expect(story.phase == .open)
    #expect(story.beat == .situations)
    #expect(!story.isTurned)
  }
}
