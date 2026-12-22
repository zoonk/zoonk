import Foundation

public struct StringReading: Equatable, Sendable {
  /// Below zero is flat, above is sharp.
  public let cents: Int
  public let isInTune: Bool
  public let stringIndex: Int

  /// Which string a steady pitch belongs to, and how far off it is. Nil without strings.
  public init?(midi: Double, strings: [Int]) {
    let distances = strings.map { midi - Double($0) }

    guard let nearest = distances.indices.min(by: { abs(distances[$0]) < abs(distances[$1]) })
    else {
      return nil
    }

    cents = Int((distances[nearest] * Pitches.cents).roundedHalfUp)
    isInTune = abs(cents) <= TunerLimits.inTuneCents
    stringIndex = nearest
  }
}
