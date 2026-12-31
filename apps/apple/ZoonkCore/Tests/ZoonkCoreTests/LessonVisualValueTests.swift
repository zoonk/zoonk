import Foundation
import XCTest

@testable import ZoonkCore

final class LessonVisualValueTests: XCTestCase {
  func testKeepsChartDecimalsAndSmallValuesDistinct() {
    let en = Locale(identifier: "en_US")
    let pt = Locale(identifier: "pt_BR")

    XCTAssertEqual(LessonVisualValue.format(85.79, unit: "%", locale: en), "85.79%")
    XCTAssertEqual(LessonVisualValue.format(85.79, unit: "%", locale: pt), "85,79%")
    XCTAssertEqual(LessonVisualValue.format(1_234.56, locale: en), "1,234.56")
    XCTAssertEqual(LessonVisualValue.format(1_234.56, grouping: false, locale: en), "1234.56")
    XCTAssertEqual(LessonVisualValue.format(85.7, locale: en), "85.7")
    XCTAssertEqual(LessonVisualValue.typed(99.999, unit: "%", locale: en), "99.999%")
    XCTAssertEqual(LessonVisualValue.typed(99.999, unit: "%", locale: pt), "99,999%")
    XCTAssertEqual(LessonVisualValue.typed(12.5, unit: "$", locale: en), "$12.50")
    XCTAssertEqual(LessonVisualValue.typed(1_200, unit: "$", locale: en), "$1,200")
    XCTAssertEqual(LessonVisualValue.format(85, locale: en), "85")
    XCTAssertEqual(LessonVisualValue.format(0.125, locale: en), "0.125")
    XCTAssertEqual(LessonVisualValue.format(0.001, locale: en), "0.001")
    XCTAssertEqual(LessonVisualValue.format(0.002, locale: en), "0.002")
    XCTAssertEqual(LessonVisualValue.format(0.0015, locale: pt), "0,0015")
    XCTAssertEqual(LessonVisualValue.format(0.0015, unit: "$", locale: en), "$0.0015")
    XCTAssertEqual(LessonVisualValue.format(12.5, unit: "$", locale: en), "$12.5")
  }
}
