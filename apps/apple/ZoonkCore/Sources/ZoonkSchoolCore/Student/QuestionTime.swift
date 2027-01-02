/// How long the question on the screen was looked at. What an app spends behind another isn't.
public struct QuestionTime {
  private let now: () -> ContinuousClock.Instant
  private var shownAt: ContinuousClock.Instant
  private var leftAt: ContinuousClock.Instant?

  public init(now: @escaping () -> ContinuousClock.Instant = { ContinuousClock.now }) {
    self.now = now
    shownAt = now()
  }

  public mutating func restart() {
    shownAt = now()
    if leftAt != nil { leftAt = shownAt }
  }

  public mutating func setActive(_ isActive: Bool) {
    if !isActive {
      leftAt = leftAt ?? now()
    } else if let leftAt {
      shownAt += leftAt.duration(to: now())
      self.leftAt = nil
    }
  }

  public var milliseconds: Int {
    Int(shownAt.duration(to: leftAt ?? now()) / .milliseconds(1))
  }
}
