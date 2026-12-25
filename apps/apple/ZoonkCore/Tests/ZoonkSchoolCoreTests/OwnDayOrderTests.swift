import Testing
import ZoonkSchoolCore

struct OwnDayOrderTests {
  private func order(
    top: String? = nil, next: [String] = ["lesson", "after"], hasMissed: Bool = true,
    isInClass: Bool = false
  ) -> OwnDayOrder<String> {
    OwnDayOrder(
      top: top, next: next, due: ["essay"], hasMissed: hasMissed, isInClass: isInClass,
      isTest: { $0 == "test" })
  }

  @Test func someoneWhoWasAwayStartsThereAndTheClassesLessonWaitsItsTurn() {
    let day = order()
    #expect(day.isAwayFirst)
    #expect(day.now == nil)
    #expect(day.due == ["lesson", "essay"])
    #expect(day.nextLessons == ["after"])
  }

  @Test func whatClosesOrIsOnNowComesBeforeCatchingUp() {
    #expect(order(top: "test").now == "test")
    #expect(order(isInClass: true).now == "lesson")
    #expect(order(top: "game", isInClass: true).nextLessons == ["lesson", "after"])
    #expect(order(hasMissed: false).due == ["essay"])
  }
}
