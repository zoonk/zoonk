import XCTest

@testable import Zoonk

final class UnderstoodRowsTests: XCTestCase {
  private let today = "2026-10-28"

  func testExamSubjectsAreShownUnlessTheGoalNamesThemAll() throws {
    func rows(_ name: String) throws -> [UnderstoodRow] {
      let goal = try understoodGoal(draft: [
        "kind": "exam", "language": "ko", "prompt": "수능 국어 수학 1등급 받고 싶어요",
        "title": "수능", "displayName": name,
        "details": ["examSubjects": ["국어", "수학"], "targetScore": "1등급"],
      ])
      return UnderstoodRows.rows(for: goal, today: today, locale: Locale(identifier: "ko"))
    }

    let subjects = try XCTUnwrap(rows("수능").dropFirst().first)
    XCTAssertEqual(subjects.id, "examSubjects")
    XCTAssertTrue(subjects.value.contains("국어") && subjects.value.contains("수학"))
    XCTAssertFalse(try rows("수능 국어 수학").contains { $0.id == "examSubjects" })
  }

  func testAMonthTheLearnerNamedStaysOverTheNoticesDayInAnotherMonth() throws {
    let goal = try understoodGoal(
      draft: [
        "kind": "exam", "language": "en", "prompt": "pass the bar in March 2027",
        "title": "Pass the bar", "displayName": "Bar exam",
        "details": ["examMonth": 3, "examYear": 2027],
      ],
      examDates: [examDay("2027-04-10")])

    let date = try XCTUnwrap(
      UnderstoodRows.rows(for: goal, today: today).first { $0.id == "targetDate" })

    XCTAssertEqual(date.editValue, "2027-03-01", "The plan counts down to the month's start")
    XCTAssertEqual(date.suggestedDate, "2027-04-10")
    XCTAssertNotNil(date.note)
  }

  func testAnOwnDateOffTheNoticesDaysOffersTheNoticesDay() throws {
    let goal = try understoodGoal(
      draft: [
        "kind": "exam", "language": "en", "prompt": "pass the ENEM", "title": "Pass the ENEM",
        "displayName": "ENEM",
        "targetDate": "2026-11-20",
      ],
      examDates: [examDay("2026-11-08"), examDay("2026-11-15")])

    let date = try XCTUnwrap(
      UnderstoodRows.rows(for: goal, today: today).first { $0.id == "targetDate" })

    XCTAssertEqual(date.editValue, "2026-11-20")
    XCTAssertEqual(date.suggestedDate, "2026-11-08")
    XCTAssertEqual(date.source?.name, "gov.br")
  }

  func testTheOfficialDatesDaysLeftCountFromTheDraftsDayNotTheDevices() throws {
    let goal = try understoodGoal(
      draft: [
        "kind": "exam", "language": "en", "prompt": "pass the ENEM", "title": "Pass the ENEM",
        "displayName": "ENEM", "targetDate": "2026-11-08",
      ],
      examDates: [examDay("2026-11-08")])

    let draftsDay = GoalDate.today(
      now: try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-10-28T23:30:00Z")),
      timeZone: "Pacific/Kiritimati")

    let date = try XCTUnwrap(
      UnderstoodRows.rows(for: goal, today: draftsDay).first { $0.id == "targetDate" })

    XCTAssertEqual(date.note, "10 days left", "Kiritimati is already on October 29")
  }

  func testAnAlphabetTheLearnerNamedGetsItsOwnRow() throws {
    let english = Locale(identifier: "en_US")

    let goal = try understoodGoal(
      draft: [
        "kind": "language", "language": "en", "prompt": "Serbian in Latin letters",
        "title": "Learn Serbian", "displayName": "Talk with my family", "targetLanguage": "sr",
        "readingScript": "Latn",
      ],
      scriptChoices: [
        ["code": "Cyrl", "name": "Cyrillic", "sample": "Здраво"],
        ["code": "Latn", "name": "Latin", "sample": "Zdravo"],
      ])

    let rows = UnderstoodRows.rows(for: goal, today: today, locale: english)
    let script = try XCTUnwrap(rows.first { $0.id == "readingScript" })

    XCTAssertEqual(rows.first { $0.id == "targetLanguage" }?.value, "Serbian")
    XCTAssertEqual(script.value, "Latin")
    XCTAssertEqual(script.field, .readingScript)
    XCTAssertEqual(script.scripts?.language, "sr")
    XCTAssertEqual(script.scripts?.current.rawValue, "Latn")

    let unnamed = try understoodGoal(draft: [
      "kind": "language", "language": "en", "prompt": "learn Serbian", "title": "Learn Serbian",
      "displayName": "Talk with my family", "targetLanguage": "sr",
    ])

    XCTAssertNil(
      UnderstoodRows.rows(for: unnamed, today: today, locale: english).first {
        $0.id == "readingScript"
      })
  }

  private func examDay(_ date: String) -> [String: Any] {
    [
      "date": date, "estimated": false, "label": "", "registrationClosed": false, "sitting": 0,
      "source": ["title": NSNull(), "url": "https://www.gov.br/inep/enem"],
    ]
  }

  private func understoodGoal(
    draft: [String: Any],
    examDates: [[String: Any]] = [],
    contentCountry: [String: Any]? = nil,
    scriptChoices: [[String: Any]] = []
  ) throws -> Components.Schemas.PathUnderstoodGoal {
    try decode([
      "contentCountry": contentCountry ?? NSNull(), "cutoff": NSNull(), "draft": draft,
      "examDates": examDates, "instrumentChoices": [], "regionChoices": [],
      "scriptChoices": scriptChoices, "subjectIsDiscipline": false, "suggested": [],
    ])
  }

  private func decode<Value: Decodable>(_ json: [String: Any]) throws -> Value {
    try JSONDecoder().decode(Value.self, from: JSONSerialization.data(withJSONObject: json))
  }
}
