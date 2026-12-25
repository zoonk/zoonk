import Foundation
import Testing
import ZoonkSchoolCore

/// Attendance taken on the wrong day changes a record nobody looks at again, and today's stays empty.
struct SchoolDaysTests {
  private let zones = ["lisbon": "Europe/Lisbon", "portland": "America/Los_Angeles"]

  @Test func aDayKeptLastNightOpensInTheMorningAndNeverTheOneBefore() throws {
    let night = try SchoolDays(at: Date("2026-12-23T23:30:00Z", strategy: .iso8601), zones: zones)
    #expect(night.isToday("2026-12-23", at: "lisbon"))
    #expect(night.isAhead("2026-12-24", at: "lisbon"))

    let morning = try SchoolDays(at: Date("2026-12-24T07:30:00Z", strategy: .iso8601), zones: zones)
    #expect(morning.today(at: "lisbon") == "2026-12-24")
    #expect(!morning.isToday("2026-12-23", at: "lisbon"))
    #expect(!morning.isAhead("2026-12-24", at: "lisbon"))
    // Another school's day hasn't turned yet.
    #expect(morning.isToday("2026-12-23", at: "portland"))
    #expect(morning != night)
  }
}
