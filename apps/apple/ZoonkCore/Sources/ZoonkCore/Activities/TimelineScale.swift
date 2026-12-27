import Foundation

public struct TimelineFields: Decodable, Hashable, Sendable {
  public struct Anchor: Decodable, Hashable, Sendable {
    public let label: String
    public let year: Int
  }

  public struct Event: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let label: String
    public let year: Int
  }

  public let anchors: [Anchor]
  public let end: Int
  public let events: [Event]
  public let start: Int

  func accepts(_ guess: Int, for event: Event) -> Bool {
    guard guess != 0, guess >= start, guess <= end else { return false }
    let distance = TimelineScale.yearsBetween(guess, event.year)
    return distance <= TimelineScale.yearStep(start: start, end: end)
      && anchors.allSatisfy {
        (guess < $0.year) == (event.year < $0.year) && (guess > $0.year) == (event.year > $0.year)
      }
      && events.allSatisfy {
        $0.id == event.id || distance < TimelineScale.yearsBetween(guess, $0.year)
      }
  }

  public static func grade(_ content: ActivityStepContent, answer: ActivityAnswer) -> Bool {
    guard let fields = try? content.fields(as: TimelineFields.self),
      let placements = answer.timelinePlacements, placements.count == fields.events.count
    else { return false }
    return fields.events.allSatisfy { event in
      placements.first { $0.id == event.id }.map { fields.accepts($0.year, for: event) } == true
    }
  }

  public enum Way: Hashable, Sendable {
    case earlier, later
  }

  /// How far from its date an event may be put, as a part of the whole line.
  private static let closeShare = 0.05

  /// Which way to go from a guess that isn't close enough, nil when it is. On a phone a finger can't
  /// hit a year, so close is right as long as nothing else comes between.
  public func way(from guess: Int, to event: Event) -> Way? {
    let others = anchors.map(\.year) + events.filter { $0.id != event.id }.map(\.year)
    let isBetween = others.contains { $0 > min(guess, event.year) && $0 < max(guess, event.year) }
    let room = Double(TimelineScale.yearsBetween(start, end)) * Self.closeShare
    let isClose = Double(TimelineScale.yearsBetween(guess, event.year)) <= room

    if (isClose && !isBetween) || accepts(guess, for: event) { return nil }
    return guess < event.year ? .later : .earlier
  }
}

extension ActivityAnswer {
  public static func timeline(_ placements: [TimelineScale.Placement]) -> ActivityAnswer {
    ActivityAnswer(
      value: .object([
        "kind": .string("timeline"),
        "placements": .array(
          placements.map {
            .object(["id": .string($0.id), "year": .number(Double($0.year))])
          }),
      ]))
  }

  public var timelinePlacements: [TimelineScale.Placement]? {
    guard kind == "timeline" else { return nil }
    return try? value["placements"]?.decode(as: [TimelineScale.Placement].self)
  }
}

/// Mirrors main's `timeline-scale`. Years are whole numbers with negative ones BCE, and there was no
/// year 0.
public enum TimelineScale {
  public struct Placement: Codable, Hashable, Sendable {
    public let id: String
    public var year: Int

    public init(id: String, year: Int) {
      self.id = id
      self.year = year
    }
  }

  public static func index(_ year: Int) -> Int { year > 0 ? year - 1 : year }
  public static func year(_ index: Int) -> Int { index >= 0 ? index + 1 : index }

  /// Positions a year can take: about a hundred along the axis, in round steps.
  private static let steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]

  public static func yearStep(start: Int, end: Int) -> Int {
    let rough = Double(yearsBetween(start, end)) / 100
    return steps.first { Double($0) >= rough } ?? Int(rough.rounded(.up))
  }

  public static func snapYear(_ position: Double, start: Int, end: Int) -> Int {
    let step = Double(yearStep(start: start, end: end))
    let from = Double(index(start))
    if position >= Double(index(end)) { return end }
    return year(
      Int(
        min(
          max(from + ((position - from) / step + 0.5).rounded(.down) * step, from),
          Double(index(end)))))
  }

  /// Years between two dates, with no year 0 between 1 BCE and 1 CE.
  public static func yearsBetween(_ first: Int, _ second: Int) -> Int {
    abs(index(second) - index(first))
  }

  /// Where labels go beside a line, each as near its own place as the ones before it allow.
  public static func spread(_ positions: [Double], gap: Double, top: Double, bottom: Double)
    -> [Double]
  {
    let order = positions.indices.sorted { positions[$0] < positions[$1] }
    var placed = positions
    var limit = top
    for index in order {
      placed[index] = max(positions[index], limit)
      limit = placed[index] + gap
    }
    limit = bottom
    for index in order.reversed() {
      placed[index] = min(placed[index], limit)
      limit = placed[index] - gap
    }
    return placed
  }

  public static func roundedGap(_ gap: Int) -> Int {
    let size = abs(gap)
    // Two significant digits, as JavaScript's `Number(value.toPrecision(2))`.
    return size < 100 ? size : Double(String(format: "%.1e", Double(size))).map { Int($0) } ?? size
  }

  /// Round year ticks along the axis (main's `yearTicks`). There was no year 0, so the turn of the
  /// era is labeled with its first year, 1 CE.
  public static func ticks(start: Int, end: Int) -> [Int] {
    guard end > start else {
      return []
    }

    return ChartsAxis.ticks(Double(start)...Double(end), count: 5)
      .filter { $0 == $0.rounded() }
      .map { $0 == 0 ? 1 : Int($0) }
      .filter { $0 >= start && $0 <= end }
      .reduce(into: []) { ticks, tick in if ticks.last != tick { ticks.append(tick) } }
  }

  public enum Era {
    case bce, ce, none
  }

  public static func era(of year: Int, start: Int) -> (era: Era, year: Int) {
    if year < 0 {
      return (.bce, -year)
    }

    return (start < 0 ? .ce : .none, year)
  }
}
