import Foundation

/// Goes string by string, and follows the learner to another when they pluck one that's near its
/// note.
public struct PlayTuning: Hashable, Sendable {
  private static let hold = 0.2
  /// Cheap pegs move in jumps, so a string that takes long gets twice the room.
  private static let patience = 10.0
  /// Only a string this close to its own note is taken for it, so a slack one isn't mistaken for
  /// the one below.
  private static let ownCents = 50

  /// Below zero is flat. Nil until something sounds.
  public private(set) var cents: Int?
  public private(set) var current = 0
  public private(set) var toleranceCents: Double
  public private(set) var tuned: [Bool]

  private let inTuneCents: Double
  private let strings: [Int]
  private var heldSince: Double?
  private var since: Double

  init(strings: [Int], inTuneCents: Double, now: Double) {
    self.strings = strings
    self.inTuneCents = inTuneCents
    toleranceCents = inTuneCents
    tuned = strings.map { _ in false }
    since = now
  }

  public var isInTune: Bool { cents.map { Double(abs($0)) <= toleranceCents } ?? false }
  var isDone: Bool { tuned.allSatisfy(\.self) }

  private mutating func move(to string: Int, at now: Double) {
    since = now
    heldSince = nil
    cents = nil
    current = string
    toleranceCents = inTuneCents
  }

  /// Takes the steady pitch the listener reads, nil while nothing holds.
  mutating func read(_ midi: Double?, at now: Double) {
    guard let midi else {
      heldSince = nil
      return
    }

    if let nearest = StringReading(midi: midi, strings: strings),
      abs(nearest.cents) <= Self.ownCents
    {
      // One already tuned rings on while the hand moves to the next.
      if tuned[nearest.stringIndex] { return }
      if nearest.stringIndex != current { move(to: nearest.stringIndex, at: now) }
    }

    let distance = midi - Double(strings[current])
    let cents = Int(((distance - 12 * (distance / 12).rounded()) * 100).rounded())
    self.cents = cents
    toleranceCents = now - since > Self.patience ? inTuneCents * 2 : inTuneCents

    guard isInTune else {
      heldSince = nil
      return
    }

    let held = heldSince ?? now
    heldSince = held

    if now - held >= Self.hold {
      tuned[current] = true
      move(to: tuned.firstIndex(of: false) ?? current, at: now)
    }
  }
}
