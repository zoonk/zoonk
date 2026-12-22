public struct ChordCheck: Equatable, Sendable {
  /// Notes that sound and don't belong, strongest first.
  public let foreign: [Int]
  public let isRight: Bool
  /// Notes asked for that don't sound.
  public let missing: [Int]
  public let sounding: [Int]

  /// Checks the 12 notes' chances of sounding against the ones asked for.
  init(asked: [Int], chances: [Double]) {
    missing = asked.filter {
      !chances.indices.contains($0) || chances[$0] < ChordLimits.missingBelow
    }
    foreign = chances.indices
      .filter { !asked.contains($0) && chances[$0] > ChordLimits.otherAbove }
      .sorted { chances[$0] > chances[$1] }
    isRight = missing.isEmpty && foreign.isEmpty
    sounding = chances.indices.filter { chances[$0] > ChordLimits.soundingAbove }
  }
}
