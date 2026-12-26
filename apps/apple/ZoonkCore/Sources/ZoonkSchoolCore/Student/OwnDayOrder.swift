/// What a student's Today puts first, as the web's `StudentDay` decides it.
public struct OwnDayOrder<Item> {
  /// The one thing to do now. Nil when it waits under what they missed, or there's nothing.
  public let now: Item?
  /// Someone who was away starts with what the class did meanwhile.
  public let isAwayFirst: Bool
  public let due: [Item]
  public let nextLessons: [Item]

  /// `top` is what the class has open. `hasMissed` says something from a day away is left to do: what
  /// was only on the board waits under today's. A test that's open closes, so it comes before catching up.
  public init(
    top: Item?, next: [Item], due: [Item], hasMissed: Bool, isInClass: Bool, isTest: (Item) -> Bool
  ) {
    let first = top ?? next.first
    isAwayFirst = hasMissed && !isInClass && !(first.map(isTest) ?? false)
    now = isAwayFirst ? nil : first
    self.due = isAwayFirst ? [first].compactMap(\.self) + due : due
    nextLessons = top == nil ? Array(next.dropFirst()) : next
  }
}
