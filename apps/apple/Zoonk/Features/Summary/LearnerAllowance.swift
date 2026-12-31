import Foundation

/// Main's `Allowance`: what a learner's plan lets them use, each kind with its caps.
struct LearnerAllowance: Decodable, Equatable, Sendable {
  struct Item: OmittableAPIContent, Equatable, Sendable {
    enum Kind: String, Decodable, Sendable {
      case assist, codeRun, conversation, explanation, goal, lessonStart, mindMap, outline
      case tutorMessage, upload
    }

    let kind: Kind
    let remaining: Int?
    let dailyLimit: Int?
    let rollingLimit: Int?
    let totalLimit: Int?
    let usedToday: Int
    let usedLast30Days: Int
    let usedTotal: Int
    let availableAt: Date?
  }

  /// `free`, `guest` or `plus`; a value this app doesn't know shows no allowance.
  let tier: String
  let items: [Item]

  /// A limit shows from this many left, before the learner runs out.
  static let showsFrom = 3

  /// Main's `findShownAllowance`: a free learner's allowance of one kind, once few enough are left
  /// to plan around, with the refusal once it's used up, and a guest's with `guests`.
  func shown(_ kind: Item.Kind, guests: Bool = false) -> (allowance: Allowance, limit: HelpLimit?)?
  {
    guard let tier = LearnerTier(rawValue: tier), tier == .free || (guests && tier == .guest),
      let item = items.first(where: { $0.kind == kind }), let remaining = item.remaining,
      remaining <= Self.showsFrom, let total = item.bindingTotal
    else {
      return nil
    }

    return (Allowance(left: remaining, total: total), item.reachedCap(tier: tier))
  }

  /// Main's `withSpent`: the allowance once `count` more of a kind are used, before the server's
  /// next read counts them.
  func spending(_ count: Int, of kind: Item.Kind) -> LearnerAllowance {
    guard count > 0 else {
      return self
    }

    return LearnerAllowance(
      tier: tier,
      items: items.map { item in
        guard item.kind == kind else {
          return item
        }

        return Item(
          kind: item.kind, remaining: item.remaining.map { max(0, $0 - count) },
          dailyLimit: item.dailyLimit, rollingLimit: item.rollingLimit,
          totalLimit: item.totalLimit, usedToday: item.usedToday + count,
          usedLast30Days: item.usedLast30Days + count, usedTotal: item.usedTotal + count,
          availableAt: item.availableAt)
      })
  }
}

extension LearnerAllowance.Item {
  /// The cap that runs out first: how many it gives.
  fileprivate var bindingTotal: Int? {
    [
      (dailyLimit, usedToday), (rollingLimit, usedLast30Days), (totalLimit, usedTotal),
    ]
    .compactMap { limit, used in limit.map { (left: max(0, $0 - used), total: $0) } }
    .min { $0.left < $1.left }?
    .total
  }

  /// Core's `getReachedCap`: the cap that holds a learner with none left, as a refusal.
  fileprivate func reachedCap(tier: LearnerTier) -> HelpLimit? {
    guard let remaining, remaining <= 0 else {
      return nil
    }

    if let totalLimit, usedTotal >= totalLimit {
      return .limitReached(period: .total, tier: tier)
    }

    if availableAt != nil || rollingLimit.map({ usedLast30Days >= $0 }) == true {
      return .usedUp(tier: tier, availableAt: availableAt)
    }

    return .limitReached(period: .day, tier: tier)
  }
}
