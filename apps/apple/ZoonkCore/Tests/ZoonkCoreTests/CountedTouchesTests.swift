import Testing

@testable import ZoonkCore

struct CountedTouchesTests {
  @Test func numbersGoUpInTheOrderThingsAreTouchedAndASecondTouchRepeatsItsOwn() {
    var touches = CountedTouches()

    #expect([2, 0, 2, 1, 0].map { touches.touch($0) } == [1, 2, 1, 3, 2])
  }
}
