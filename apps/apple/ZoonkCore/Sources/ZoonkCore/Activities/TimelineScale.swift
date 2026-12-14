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

  /// The events earliest first: the order an order check expects.
  public var expected: ActivityExpectedAnswer {
    .order(chronological)
  }

  private var chronological: [String] {
    events.sorted { $0.year < $1.year }.map(\.id)
  }

  public struct TrackEvent: Identifiable {
    public let event: Event
    public let guess: Int
    /// Nil until checked, and when the answer has no order to grade.
    public let isRight: Bool?

    public var id: String { event.id }
    /// An event the learner never placed (or placed on its year) has no guess to compare.
    public var showsGuess: Bool { guess != event.year }
  }

  /// A checked timeline opened again has only its answer, which keeps the order and not the years,
  /// so a checked event without a placement sits on its real year and is graded from the answer.
  public func trackEvents(
    placements: [TimelineScale.Placement], answer: ActivityAnswer?, isChecked: Bool
  ) -> [TrackEvent] {
    let order = answer?.kind == "order" ? answer?.ids : nil

    return events.compactMap { event in
      guard
        let guess = placements.first(where: { $0.id == event.id })?.year
          ?? (isChecked ? event.year : nil)
      else {
        return nil
      }

      return TrackEvent(
        event: event, guess: guess,
        isRight: isChecked
          ? order.map { $0.firstIndex(of: event.id) == chronological.firstIndex(of: event.id) }
          : nil)
    }
  }
}

/// Mirrors main's `timeline-scale`. Years are whole numbers with negative ones BCE, and there was no
/// year 0.
public enum TimelineScale {
  public struct Placement: Hashable, Sendable {
    public let id: String
    public var year: Int

    public init(id: String, year: Int) {
      self.id = id
      self.year = year
    }
  }

  /// A held order answer placed back on the line: each event at the real year of the place the
  /// learner gave it, so the board shows the order they answered.
  public static func restoredPlacements(_ fields: TimelineFields, answer: ActivityAnswer?)
    -> [Placement]
  {
    guard answer?.kind == "order", let ids = answer?.ids, ids.count == fields.events.count else {
      return []
    }

    let years = fields.events.map(\.year).sorted()
    return zip(ids, years).map { Placement(id: $0, year: $1) }
  }

  /// Positions a year can take: about a hundred along the axis, in round steps.
  private static let steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]

  public static func yearStep(start: Int, end: Int) -> Int {
    let rough = Double(end - start) / 100
    return steps.first { Double($0) >= rough } ?? steps.last ?? 1
  }

  /// Snaps a year to the step, measured from the start so both ends stay reachable.
  public static func snapYear(_ year: Double, start: Int, end: Int) -> Int {
    let step = Double(yearStep(start: start, end: end))
    // Halves round up, as JavaScript's Math.round.
    let snapped = Double(start) + ((year - Double(start)) / step + 0.5).rounded(.down) * step
    return Int(min(max(snapped, Double(start)), Double(end)))
  }

  /// The order the learner's placements put the events in: earliest first, ties in the order they
  /// were placed. This is the answer the check grades.
  public static func placedOrder(_ placements: [Placement]) -> [String] {
    placements.enumerated()
      .sorted {
        $0.element.year != $1.element.year
          ? $0.element.year < $1.element.year : $0.offset < $1.offset
      }
      .map(\.element.id)
  }

  /// Years between two dates, with no year 0 between 1 BCE and 1 CE.
  public static func yearsBetween(_ first: Int, _ second: Int) -> Int {
    let (from, to) = first < second ? (first, second) : (second, first)
    return to - from - (from < 0 && to > 0 ? 1 : 0)
  }

  public static func roundedGap(_ gap: Int) -> Int {
    let size = abs(gap)
    return size < 100 ? size : Int(FactChange.twoDigits(Double(size)))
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
