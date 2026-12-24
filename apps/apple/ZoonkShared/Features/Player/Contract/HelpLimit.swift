import SwiftUI

/// Mirrors main's `HelpLimit`.
enum HelpLimit: Hashable, Sendable {
  /// A monthly cap is `usedUp`, never a period.
  enum Period: String, Sendable {
    case day
    case total
  }

  /// What ran out, which the gate's title names; without one it's the small help (speech, a
  /// writing check).
  enum Kind {
    case lessons
    case messages
    case explanations
    case quickExplanations
    case mindMaps
    case previews
    case goals
    case uploads
    case questions
    case callTime
    case runs
  }

  /// A short break, over at `until`: the server's wait, counted from when this device received it.
  case slowDown(until: Date)
  /// The day's cap, or what a guest gets for good.
  case limitReached(period: Period, tier: LearnerTier)
  /// A monthly cap: each use comes back 30 days after it was made, and `availableAt` is when the
  /// next one does.
  case usedUp(tier: LearnerTier, availableAt: Date?)
  case signUpRequired

  /// A reached limit as the server names it.
  static func reached(period: String?, tier: LearnerTier, availableAt: Date?) -> HelpLimit {
    switch period {
    case "rolling30Days": .usedUp(tier: tier, availableAt: availableAt)
    case "total": .limitReached(period: .total, tier: tier)
    default: .limitReached(period: .day, tier: tier)
    }
  }

  var tier: LearnerTier? {
    switch self {
    case .limitReached(_, let tier), .usedUp(let tier, _): tier
    case .slowDown, .signUpRequired: nil
    }
  }

  var needsAccount: Bool {
    self == .signUpRequired || tier == .guest
  }

  var offersSubscription: Bool {
    tier == .free
  }

  /// It passes on its own, so the learner tries again from the same screen.
  var isShortBreak: Bool {
    if case .slowDown = self {
      return true
    }

    return false
  }

  var isMonthly: Bool {
    if case .usedUp = self {
      return true
    }

    return false
  }

  /// When a monthly cap's next use comes back.
  var availableAt: Date? {
    if case .usedUp(_, let availableAt) = self {
      return availableAt
    }

    return nil
  }

  /// Main's opening day `"open"`: the instant has passed, so only the server can say whether the
  /// learner is still at the limit. Only their tap asks again.
  func isOpen(at now: Date) -> Bool {
    availableAt.map { $0 <= now } ?? false
  }

  /// When a short break is over.
  var breakEnd: Date? {
    if case .slowDown(let until) = self {
      return until
    }

    return nil
  }

  var hasWayOn: Bool {
    needsAccount || offersSubscription
  }

  /// The way to try is on the screen: a short break passes, and a cap's day has come. The server
  /// decides again.
  func letsTry(at now: Date) -> Bool {
    isShortBreak || isOpen(at: now)
  }
}

enum LearnerTier: String, Decodable, Equatable, Sendable {
  case free
  case guest
  case plus
}

extension LessonRunRefusal {
  /// The refusal as the limit every limit notice reads; a lesson that failed or is gone has none.
  var limit: HelpLimit? {
    switch self {
    case .slowDown(let until):
      .slowDown(until: until)
    case .limitReached(let tier, .last30Days(let availableAt, _)):
      .usedUp(tier: tier.learnerTier, availableAt: availableAt)
    case .limitReached(let tier, let period):
      .limitReached(period: period.helpPeriod, tier: tier.learnerTier)
    case .failed, .notFound:
      nil
    }
  }
}

extension LessonRunRefusal.Tier {
  fileprivate var learnerTier: LearnerTier {
    switch self {
    case .guest: .guest
    case .free: .free
    case .plus: .plus
    }
  }
}

extension LessonRunRefusal.Period {
  /// `last30Days` is read as `usedUp` before it gets here.
  fileprivate var helpPeriod: HelpLimit.Period {
    switch self {
    case .day, .last30Days: .day
    case .total: .total
    }
  }
}
