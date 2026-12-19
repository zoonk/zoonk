import Foundation

public struct BoardFields: PracticeTool {
  public static let template = "board"
  public struct Card: Decodable, Sendable {
    public let label: String
    let work: Int
  }
  public struct Columns: Decodable, Sendable {
    public let waiting, active, done: String
  }
  public struct Limits: Decodable, Sendable {
    public let high, low: Int
    func accepts(_ cap: Double) -> Bool { cap == Double(high) || cap == Double(low) }
  }
  let capacity: Int
  public let cards: [Card]
  public let columns: Columns
  public let days: Int
  public let limits: Limits
  public var explores: Bool { true }

  public struct Run: Sendable {
    public let day, limit: Int
    public let previous: Int?
    public let progress: [Double]
    public var done: [Int] { progress.indices.filter { progress[$0] == 1 } }

    var answer: ActivityAnswer {
      var inputs = ["day": Double(day), "limit": Double(limit)]
      inputs["previous"] = previous.map(Double.init)
      return .controls(inputs)
    }
  }

  public func play(limit: Int, day: Int, previous: Int? = nil) -> Run {
    // Sixty ticks divide evenly among any one to six active cards, as in core.
    let sizes = cards.map { $0.work * 60 }
    var remaining = sizes
    for _ in 0..<day {
      let active = remaining.indices.filter { remaining[$0] > 0 }.prefix(limit)
      for index in active {
        remaining[index] = max(0, remaining[index] - capacity * 60 / active.count)
      }
    }
    return Run(
      day: day, limit: limit, previous: previous,
      progress: sizes.indices.map {
        Double(sizes[$0] - remaining[$0]) / Double(sizes[$0])
      })
  }

  public func read(_ answer: ActivityAnswer?) -> Run? {
    guard let answer else { return play(limit: limits.high, day: 0) }
    guard let values = answer.positions, let day = values["day"], day.rounded() == day,
      day >= 0, day <= Double(days), let limit = values["limit"], limits.accepts(limit),
      values.keys.allSatisfy({ ["day", "limit", "previous"].contains($0) })
    else { return nil }
    if let previous = values["previous"], !limits.accepts(previous) || previous == limit {
      return nil
    }
    return play(limit: Int(limit), day: Int(day), previous: values["previous"].map(Int.init))
  }

  public func complete(_ answer: ActivityAnswer) -> Bool { read(answer)?.day == days }

  public func distance(_ answer: ActivityAnswer?) -> Double {
    let run = read(answer)
    return Double(days * (run?.previous == nil ? 2 : 1) - (run?.day ?? 0))
  }

  public func advance(_ answer: ActivityAnswer?) -> ActivityAnswer? {
    guard let run = read(answer), run.day < days else { return nil }
    return play(limit: run.limit, day: run.day + 1, previous: run.previous).answer
  }

  public func changeLimit(_ run: Run) -> ActivityAnswer? {
    if run.day == 0, let previous = run.previous { return play(limit: previous, day: days).answer }
    guard run.day == 0 || (run.day == days && run.previous == nil) else { return nil }
    return otherLimit(run)
  }

  public func retry(_ answer: ActivityAnswer) -> ActivityAnswer? {
    read(answer).map(otherLimit)
  }

  private func otherLimit(_ run: Run) -> ActivityAnswer {
    play(
      limit: run.limit == limits.high ? limits.low : limits.high, day: 0,
      previous: run.day == days ? run.limit : nil
    ).answer
  }
}
