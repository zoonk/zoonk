public struct ChordCheck: Equatable, Sendable {
  /// Notes that sound and don't belong, strongest first.
  public let foreign: [Int]
  public let isRight: Bool
  /// Notes asked for that don't sound.
  public let missing: [Int]
  public let sounding: [Int]

  /// Checks the 12 notes' chances of sounding against the ones asked for. In time there's no second
  /// strum to fix a doubt, so one note may go unheard when nothing foreign sounds.
  init(asked: [Int], inTime: Bool = false, chances: [Double]) {
    missing = asked.filter {
      !chances.indices.contains($0) || chances[$0] < ChordLimits.missingBelow
    }
    foreign = chances.indices
      .filter { !asked.contains($0) && chances[$0] > ChordLimits.otherAbove }
      .sorted { chances[$0] > chances[$1] }
    sounding = chances.indices.filter { chances[$0] > ChordLimits.soundingAbove }
    let isHeard =
      inTime
      ? missing.count <= 1 && sounding.count(where: asked.contains) >= ChordLimits.minSounding
      : missing.isEmpty
    isRight = isHeard && foreign.isEmpty
  }
}
