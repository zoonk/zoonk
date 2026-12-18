import Foundation

/// Core's `ruleBoard` template: stepped facts decide whether a sentence of the lesson applies.
/// Choices are zero-based option indices.
public struct RuleBoardFields: Decodable, Hashable, Sendable {
  public struct Fact: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let initial: Int
    public let label: String
    public let options: [String]
  }

  public struct Condition: Decodable, Hashable, Sendable {
    public let fact: String
    public let oneOf: [Int]
  }

  public struct Rule: Decodable, Hashable, Sendable {
    public let basis: String
    public let limit: String
    public let name: String
    public let source: String
    public let when: [Condition]
  }

  public let facts: [Fact]
  public let rules: [Rule]

  public var startingValues: [String: Int] {
    Dictionary(facts.map { ($0.id, $0.initial) }, uniquingKeysWith: { first, _ in first })
  }

  /// Each rule whose every condition holds: one at most, since the board declines several.
  public func matchingRules(_ values: [String: Int]) -> [Rule] {
    rules.filter { rule in
      rule.when.allSatisfy { test in test.oneOf.contains { values[test.fact] == $0 } }
    }
  }
}

/// Core's `slots` template: one card per slot builds a sentence, graded by constraint: every pick
/// accepted and none excluded by another.
public struct SlotsFields: Decodable, Hashable, Sendable {
  public struct Card: Decodable, Hashable, Sendable, Identifiable {
    public let accepted: Bool
    public let citation: String?
    public let excludes: [String]?
    public let id: String
    public let text: String
    public let why: String
  }

  public struct Slot: Decodable, Hashable, Sendable {
    public let cards: [Card]
    public let initial: String?
    public let label: String

    public func picked(in ids: [String]) -> Card? {
      cards.first { ids.contains($0.id) }
    }
  }

  private static let maxCombinations = 4096

  public let lead: String
  public let slots: [Slot]

  /// Core's `splitSlotsLead`: the lead cut at its `___` blanks, one per slot in slot order. Nil when
  /// it has another count of them, so the picks follow the lead.
  public var leadParts: [String]? {
    let parts = lead.split(separator: /_{3,}/, omittingEmptySubsequences: false).map(String.init)
    return parts.count == slots.count + 1 ? parts : nil
  }

  public func accepts(_ ids: [String]) -> Bool {
    ids.count == slots.count
      && slots.allSatisfy { slot in
        let picked = slot.cards.filter { ids.contains($0.id) }

        guard picked.count == 1, let card = picked.first, card.accepted else {
          return false
        }

        return !(card.excludes ?? []).contains { ids.contains($0) }
      }
  }

  /// Every accepted completion, within core's combination budget.
  public var solutions: [[String]] {
    let choices = slots.map { $0.cards.filter(\.accepted).map(\.id) }
    let total = choices.reduce(1) { $0 * $1.count }

    guard total <= Self.maxCombinations else {
      return []
    }

    let rows = choices.reduce([[String]()]) { rows, options in
      rows.flatMap { row in options.map { row + [$0] } }
    }

    return rows.filter(accepts)
  }

  /// The accepted completion that keeps the most of the learner's picks.
  public func closest(to chosen: [String]) -> [String] {
    if accepts(chosen) {
      return chosen
    }

    var best: [String] = []
    var kept = -1

    for candidate in solutions {
      let same = candidate.filter(chosen.contains).count

      if same > kept {
        best = candidate
        kept = same
      }
    }

    return best
  }
}

/// Core's `shapes` drawing on a `formulaModel`: primitives in a 320 × 200 frame whose numbers are
/// expressions over the controls.
public struct ModelShapes: Decodable, Hashable, Sendable {
  public static let width = 320.0
  public static let height = 200.0

  public enum Tone: String, Decodable, Hashable, Sendable {
    case accent, background, ink, secondary
  }

  public struct When: Decodable, Hashable, Sendable {
    public let name: String
    public let values: [Double]
  }

  public struct Item: Decodable, Hashable, Sendable {
    public enum Kind: String, Decodable, Hashable, Sendable {
      case line, rectangle, ellipse, text
    }

    public let kind: Kind
    public let description: String?
    public let opacity: String?
    public let tone: Tone?
    /// A spectrum's line, in nanometres: drawn in the color of its wavelength.
    public let wavelength: Double?
    public let when: When?
    public let x: String
    public let y: String
    public let x2: String?
    public let y2: String?
    public let width: String?
    public let height: String?
    public let rx: String?
    public let ry: String?
    public let size: String?
    public let text: String?
  }

  public struct Drawn: Hashable, Sendable {
    public enum Shape: Hashable, Sendable {
      case line(x2: Double, y2: Double)
      case rectangle(width: Double, height: Double)
      case ellipse(rx: Double, ry: Double)
      case text(size: Double, text: String)
    }

    public let shape: Shape
    public let description: String?
    public let opacity: Double
    public let tone: Tone
    /// Set for a spectrum's line, in place of its tone.
    public let color: SpectralColor.RGB?
    public let x: Double
    public let y: Double
  }

  public let alt: String
  public let items: [Item]

  private static func inside(_ x: Double, _ y: Double) -> Bool {
    x >= 0 && x <= width && y >= 0 && y <= height
  }

  private static func draw(_ item: Item, _ values: [String: Double]) -> Drawn? {
    let number = { (source: String?) in
      source.flatMap { ActivityExpression.evaluate($0, variables: values) } ?? .nan
    }

    let x = number(item.x)
    let y = number(item.y)
    let opacity = number(item.opacity ?? "1")

    guard inside(x, y), opacity >= 0, opacity <= 1 else {
      return nil
    }

    let shape: Drawn.Shape

    switch item.kind {
    case .line:
      let (x2, y2) = (number(item.x2), number(item.y2))
      guard inside(x2, y2) else { return nil }
      shape = .line(x2: x2, y2: y2)
    case .rectangle:
      let (width, height) = (number(item.width), number(item.height))
      guard width > 0, height > 0, inside(x + width, y + height) else { return nil }
      shape = .rectangle(width: width, height: height)
    case .ellipse:
      let (rx, ry) = (number(item.rx), number(item.ry))
      guard rx > 0, ry > 0, inside(x - rx, y - ry), inside(x + rx, y + ry) else { return nil }
      shape = .ellipse(rx: rx, ry: ry)
    case .text:
      let size = number(item.size)
      guard size > 0, size <= y, let text = item.text else { return nil }
      shape = .text(size: size, text: text)
    }

    return Drawn(
      shape: shape, description: item.description, opacity: opacity, tone: item.tone ?? .accent,
      color: item.wavelength.map { SpectralColor.color(nm: $0) }, x: x, y: y)
  }

  /// What shows for these values, or nil when any visible primitive leaves the frame or nothing is
  /// visible: the model then draws nothing rather than a broken picture.
  public func draw(_ values: [String: Double]) -> [Drawn]? {
    let visible = items.filter { item in
      guard let when = item.when else { return true }
      return when.values.contains { values[when.name] == $0 }
    }

    var drawn: [Drawn] = []

    for item in visible {
      guard let shape = Self.draw(item, values) else { return nil }
      drawn.append(shape)
    }

    let shown = drawn.filter { $0.opacity > 0 }
    return shown.isEmpty ? nil : shown
  }
}
