import XCTest

@testable import Zoonk

@MainActor
final class SoundHapticTests: XCTestCase {
  func testLeavingTheDuelCancelsItsDelayedImpact() async throws {
    var impacts = 0
    let tail = try XCTUnwrap(
      Sounds.scheduleHaptics(SoundCue.shatter.haptics) { _ in impacts += 1 })

    XCTAssertEqual(impacts, 1)
    tail.cancel()
    await tail.value

    XCTAssertEqual(impacts, 1)
  }
}
