import Foundation

/// The letter on each edge of a card, clockwise from the top. The one that's up is the answer.
public enum CardAnswer: Int, CaseIterable, Codable, Hashable, Sendable {
  case a, b, c, d
}

public struct SeenCard: Sendable {
  public let number: Int
  /// Nil while the card is on its way from one side to the next.
  public let answer: CardAnswer?
  /// Clockwise around the mark in the picture, from the top left as it's held.
  public let corners: [PaperPoint]
  /// From 0 to 1: how far this reading is from any other card or side.
  public let sureness: Double

  public init(number: Int, answer: CardAnswer?, corners: [PaperPoint], sureness: Double) {
    self.number = number
    self.answer = answer
    self.corners = corners
    self.sureness = sureness
  }
}

private let cardBook = PatternBook(cardPatterns)

/// 35 degrees, so the ten around a corner answer nothing.
private let maxTilt = 35.0 / 90

/// Every card in one camera frame. The frame's top must be the room's top.
public func readCards(_ frame: GrayImage) -> [SeenCard] {
  findMarks(cardBook, frame).map { mark in
    let turns = turn(of: mark.corners)
    let nearest = roundUp(turns)
    let up = (nearest + 4) % 4

    return SeenCard(
      number: mark.index + 1,
      answer: abs(turns - Double(nearest)) <= maxTilt ? CardAnswer(rawValue: (4 - up) % 4) : nil,
      corners: (0..<4).map { mark.corners[($0 + 4 - up) % 4] }, sureness: mark.sureness)
  }
}

/// How far the card is turned clockwise from A, in quarter turns from -2 to 2.
private func turn(of corners: [PaperPoint]) -> Double {
  let x = corners[0].x + corners[1].x - corners[3].x - corners[2].x
  let y = corners[0].y + corners[1].y - corners[3].y - corners[2].y
  return atan2(x, -y) / (.pi / 2)
}

/// One card over a camera's frames.
public struct TrackedCard: Sendable {
  fileprivate struct Sighting {
    let answer: CardAnswer
    let at: TimeInterval
  }

  public let number: Int
  /// Nil until it's steady. It stays through a turn or a hidden card, until another is steady.
  public let answer: CardAnswer?
  fileprivate let sightings: [Sighting]
}

private let window: TimeInterval = 1.5
private let steadySightings = 3

/// Adds one frame, at a time in seconds, to what's known. An answer counts after three frames agree
/// and none in the last second and a half says otherwise, so a card on its way past B never answers B.
public func trackCards(_ tracked: [TrackedCard], _ cards: [SeenCard], at: TimeInterval)
  -> [TrackedCard]
{
  var numbers: [Int] = []
  for number in tracked.map(\.number) + cards.map(\.number) where !numbers.contains(number) {
    numbers.append(number)
  }

  return numbers.map { number in
    let before = tracked.first { $0.number == number }
    // Two cards with one number and different answers say nothing.
    let answers = Set(cards.filter { $0.number == number }.map(\.answer))
    let seen = answers.count == 1 ? answers.first.flatMap(\.self) : nil
    let recent = (before?.sightings ?? []).filter { at - $0.at <= window + 1e-6 }
    let sightings = recent + (seen.map { [TrackedCard.Sighting(answer: $0, at: at)] } ?? [])
    let all = Set(sightings.map(\.answer))
    let steady = sightings.count >= steadySightings && all.count == 1 ? all.first : nil
    return TrackedCard(number: number, answer: steady ?? before?.answer, sightings: sightings)
  }
}
