import Foundation

public typealias VerdictCount = (right: Int, total: Int)

public struct MatchPairsFields: Decodable, Hashable, Sendable {
  public struct Pair: Decodable, Hashable, Sendable {
    public let id: String
    public let left: String
    public let right: String
    public let why: String?
  }

  public let pairs: [Pair]
}

public struct MatchCard: Hashable, Sendable, Identifiable {
  public let id: String
  public let text: String
  public let why: String?
}

/// Mirrors main's `match-pairs-columns` and `match-pairs-progress`.
public enum MatchPairs {
  /// Core keeps the earliest of a board's misses up to this many.
  public static let maxMisses = 32

  public enum Side: String, Sendable {
    case left, right
  }

  public struct Progress: Hashable, Sendable {
    public var misses: [ActivityExpectedAnswer.Link] = []
    public var matched: [String] = []

    public init(misses: [ActivityExpectedAnswer.Link] = [], matched: [String] = []) {
      self.misses = misses
      self.matched = matched
    }
  }

  private static let maxAttempts = 32

  public static func cards(_ fields: MatchPairsFields, side: Side) -> [MatchCard] {
    fields.pairs.map {
      MatchCard(id: $0.id, text: side == .left ? $0.left : $0.right, why: $0.why)
    }
  }

  /// Both columns in a shuffled order that's the same on every load and on the web, with no pair
  /// side by side, since a lined-up pair gives its answer away.
  public static func columns(_ fields: MatchPairsFields) -> (left: [MatchCard], right: [MatchCard])
  {
    let seed = fields.pairs.map(\.id).joined(separator: " ")
    let left = SeededShuffle.shuffled(cards(fields, side: .left), seed: "left \(seed)")
    let rightCards = cards(fields, side: .right)

    let right =
      (0..<maxAttempts).lazy
      .map { SeededShuffle.shuffled(rightCards, seed: "right \($0) \(seed)") }
      .first { !hasAlignedPair(left, $0) }
      ?? (left.dropFirst() + left.prefix(1)).compactMap { card in
        rightCards.first { $0.id == card.id }
      }

    return (left, right)
  }

  private static func hasAlignedPair(_ left: [MatchCard], _ right: [MatchCard]) -> Bool {
    zip(left, right).contains { $0.id == $1.id }
  }

  public static func recordTry(_ progress: Progress, left: MatchCard, right: MatchCard) -> Progress
  {
    var next = progress

    if left.id == right.id {
      next.matched.append(left.id)
    } else if next.misses.count < maxMisses {
      next.misses.append(.init(from: left.id, to: right.id))
    }

    return next
  }

  private static func solution(_ ids: [String]) -> ActivityAnswer {
    .assignment(Dictionary(ids.map { ($0, $0) }, uniquingKeysWith: { first, _ in first }))
  }

  public static func answer(pairIds: [String], progress: Progress) -> ActivityAnswer? {
    guard pairIds.allSatisfy(progress.matched.contains) else {
      return nil
    }

    if progress.misses.isEmpty { return solution(pairIds) }
    return .links(progress.misses + pairIds.map { .init(from: $0, to: $0) })
  }

  public static func progress(from answer: ActivityAnswer?) -> Progress {
    if answer?.kind == "links", let links = answer?.links {
      return Progress(
        misses: links.filter { $0.from != $0.to },
        matched: links.filter { $0.from == $0.to }.map(\.from))
    }
    guard answer?.kind == "assignment", let pairs = answer?.pairs else {
      return Progress()
    }

    return Progress(
      misses: pairs.compactMap { from, to in from == to ? nil : .init(from: from, to: to) },
      matched: Array(pairs.keys))
  }

  public static func firstTryCount(_ content: ActivityStepContent, answer: ActivityAnswer)
    -> VerdictCount?
  {
    guard let fields = try? content.fields(as: MatchPairsFields.self) else { return nil }
    let first: [String: String]
    if answer.kind == "links", let links = answer.links {
      first = Dictionary(links.map { ($0.from, $0.to) }, uniquingKeysWith: { first, _ in first })
    } else if answer.kind == "assignment", let pairs = answer.pairs {
      first = pairs
    } else {
      return nil
    }

    let ids = Set(fields.pairs.map(\.id))
    let right = ids.count { first[$0] == $0 }
    return ids.count > 1 && right < ids.count ? (right, ids.count) : nil
  }

  public static func grade(_ content: ActivityStepContent, answer: ActivityAnswer) -> Bool {
    guard let fields = try? content.fields(as: MatchPairsFields.self) else { return false }
    let pairIds = fields.pairs.map(\.id)
    if answer.kind == "assignment" { return answer == solution(pairIds) }

    var ids = Set(pairIds)
    guard answer.kind == "links", let links = answer.links, answer == .links(links),
      let miss = links.first, miss.from != miss.to, ids.contains(miss.from), ids.contains(miss.to),
      LessonGrading.correctedMatch(total: ids.count, mistakes: links.count - ids.count)
    else { return false }

    return links.dropFirst().allSatisfy { $0.from == $0.to && ids.remove($0.from) != nil }
  }
}
