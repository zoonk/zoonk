import XCTest

@testable import Zoonk

final class LessonChartFormatTests: XCTestCase {
  func testBarsGoSidewaysWhenNamesFitButValuesNeedMoreRoom() throws {
    let json: [String: Any?] = [
      "chart": "bar", "title": "Title", "categoryLabel": "Group", "valueLabel": "Value",
      "unit": "%", "axisStart": nil, "source": nil,
      "categories": ["Norte", "Nordeste", "Sudeste", "Sul", "Centro-Oeste"],
      "series": [["name": "Series", "values": [91.84, 85.79, 96.08, 96.55, 94.94]]],
    ]
    let chart = try JSONDecoder().decode(
      LessonChart.self,
      from: JSONSerialization.data(withJSONObject: json.mapValues { $0 ?? NSNull() }))
    let format = LessonChartFormat(chart: chart) { _, text in Double(text.count) * 8 }

    XCTAssertFalse(format.barsFitUpright(65))
    XCTAssertFalse(format.barsFitUpright(80))
    XCTAssertTrue(format.barsFitUpright(100))
  }
}
