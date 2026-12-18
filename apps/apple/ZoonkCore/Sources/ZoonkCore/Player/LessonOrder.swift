import Foundation

/// Core's `LessonOrder`: `tryFirst` puts each decision before the explanation linked to it,
/// `explainFirst` puts the explanation first.
public enum LessonOrderValue: String, Codable, Hashable, Sendable {
  case tryFirst, explainFirst

  public var other: LessonOrderValue {
    self == .tryFirst ? .explainFirst : .tryFirst
  }
}

/// The order this lesson plays in: the goal's, until the learner switches it from the menu. What
/// the completion reports comes from it: an early switch counts toward the goal's order only when
/// kept to the end.
public struct LessonOrderState: Hashable, Sendable {
  public var current: LessonOrderValue
  /// Set once the learner switched before any screen was answered, to the order they picked.
  public var early: LessonOrderValue?
  /// The quick check took over the lesson, so its order says nothing about the learner's.
  public var forced = false
  public let goal: LessonOrderValue
  /// Switched after a screen was answered, so no early switch was kept.
  public var late = false
  /// Whether a decision has screens linked to it, the only lessons the order changes.
  public let linked: Bool
  /// The app changed the goal's order: the first screen it moves says so, until switched.
  public var noticeOwed: Bool

  /// What the completion reports: nil (left out) for a lesson the order can't move or the quick
  /// check took over; `.some(nil)` when nothing early was kept; else the early switch kept.
  public var override: LessonOrderValue?? {
    guard linked, !forced else {
      return nil
    }

    let kept = !late && early == current && current != goal
    return .some(kept ? current : nil)
  }
}

enum LessonQueueOrder {
  /// Each decision in `ids` with the linked screens that explain it, keyed by the decision's id.
  static func linkedGroups(_ ids: [String], steps: [String: LessonStep]) -> [String: [String]] {
    var byPosition: [Int: String] = [:]

    for id in ids {
      if let step = steps[id], byPosition[step.position] == nil {
        byPosition[step.position] = id
      }
    }

    var groups: [String: [String]] = [:]
    var seen: Set<String> = []

    for id in ids where seen.insert(id).inserted {
      guard let position = steps[id]?.explainedPosition, let decision = byPosition[position],
        decision != id
      else {
        continue
      }

      groups[decision, default: []].append(id)
    }

    return groups
  }

  /// Plays each decision's linked explanations right before it (Explain first) or right after it
  /// (Try it myself). Screens without a link, and links whose decision isn't in `ids`, stay where
  /// they are.
  static func arrange(_ ids: [String], order: LessonOrderValue, steps: [String: LessonStep])
    -> [String]
  {
    let groups = linkedGroups(ids, steps: steps)
    let linked = Set(groups.values.joined())
    var placed: Set<String> = []

    return ids.flatMap { id -> [String] in
      if linked.contains(id) {
        return []
      }

      guard let group = groups[id], placed.insert(id).inserted else {
        return [id]
      }

      return order == .explainFirst ? group + [id] : [id] + group
    }
  }

  /// Every decision with linked screens, and those screens: what the order moves.
  static func linkedStepIds(_ ids: [String], steps: [String: LessonStep]) -> Set<String> {
    let groups = linkedGroups(ids, steps: steps)
    return Set(groups.keys).union(groups.values.joined())
  }
}

extension LessonStep {
  /// The position of the acting screen an explanation or worked example explains.
  var explainedPosition: Int? {
    switch content {
    case .explanation(let content): content.explains
    case .workedExample(let content): content.explains
    default: nil
    }
  }
}
