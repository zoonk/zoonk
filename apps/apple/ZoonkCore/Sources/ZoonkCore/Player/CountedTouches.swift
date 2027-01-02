/// Things a child counts with a finger: the first one touched is one and the next is two, whatever
/// order they go in.
public struct CountedTouches: Equatable, Sendable {
  private var order: [Int] = []
  /// Stays after the count starts over: a child who has touched one knows how.
  public private(set) var hasBegun = false

  public init() {}

  /// Nil until it's touched.
  public func number(of thing: Int) -> Int? {
    order.firstIndex(of: thing).map { $0 + 1 }
  }

  /// The number to say. One touched before says its own again.
  public mutating func touch(_ thing: Int) -> Int {
    hasBegun = true
    if let number = number(of: thing) { return number }
    order.append(thing)
    return order.count
  }

  public mutating func startOver() {
    order = []
  }
}
