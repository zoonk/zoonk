import Foundation
import XCTest

@testable import Zoonk

final class LessonVisualValueTests: XCTestCase {
  func testUsesUpToTwoDecimalPlacesAtAnyMagnitude() {
    let en = Locale(identifier: "en_US")
    let pt = Locale(identifier: "pt_BR")

    XCTAssertEqual(LessonVisualValue.format(85.79, unit: "%", locale: en), "85.79%")
    XCTAssertEqual(LessonVisualValue.format(85.79, unit: "%", locale: pt), "85,79%")
    XCTAssertEqual(LessonVisualValue.format(1_234.56, locale: en), "1,234.56")
    XCTAssertEqual(LessonVisualValue.format(1_234.56, grouping: false, locale: en), "1234.56")
    XCTAssertEqual(LessonVisualValue.format(85.7, locale: en), "85.7")
    XCTAssertEqual(LessonVisualValue.format(85, locale: en), "85")
    XCTAssertEqual(LessonVisualValue.format(0.125, locale: en), "0.13")
    XCTAssertEqual(LessonVisualValue.format(0.001, locale: en), "0")
  }
}
