import Foundation
import Testing
import ZoonkSchoolCore

/// An app left open overnight never says of a child what was true yesterday.
@Suite struct DayTurnedTests {
  /// 9 PM in New York, 11 PM in São Paulo.
  private let evening = Date(timeIntervalSince1970: 1_798_164_000)

  @Test func aDayIsOverAtItsOwnSchoolsMidnight() {
    let later = evening.addingTimeInterval(2 * 60 * 60)

    #expect(dayTurned(since: evening, now: later, in: ["America/Sao_Paulo"]))
    #expect(!dayTurned(since: evening, now: later, in: ["America/New_York"]))
    #expect(dayTurned(since: evening, now: later, in: ["America/New_York", "America/Sao_Paulo"]))
  }

  @Test func theSameHourAnotherDayIsAnotherDay() {
    let tomorrow = evening.addingTimeInterval(24 * 60 * 60)
    #expect(dayTurned(since: evening, now: tomorrow, in: ["America/New_York"]))
  }
}
