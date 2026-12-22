import Foundation
import XCTest

@testable import ZoonkCore

final class SpokenTimeTests: XCTestCase {
  func testCountsEachStretchOnceItsWordsComeBack() {
    var time = SpokenTime()
    time.hearStretch(from: 1, to: 3)
    time.wordsCameBack()
    XCTAssertEqual(time.total, 2)

    time.hearStretch(from: 8, to: 9.5)
    time.wordsCameBack()
    XCTAssertEqual(time.total, 3.5)
  }

  func testCountsNothingForARoomThatOnlyMadeNoise() {
    var time = SpokenTime()
    time.hearStretch(from: 1, to: 60)
    XCTAssertEqual(time.total, 0)
  }
}

extension SpokenTime {
  fileprivate mutating func hearStretch(from: TimeInterval, to: TimeInterval) {
    hear(voiced: true, speaking: true, at: Date(timeIntervalSinceReferenceDate: from))
    hear(voiced: true, speaking: true, at: Date(timeIntervalSinceReferenceDate: to))
    hear(voiced: false, speaking: false, at: Date(timeIntervalSinceReferenceDate: to + 1))
  }
}
