import Synchronization

/// Hands sound from the audio thread to one reader. Writing never waits, locks or allocates, which
/// the audio thread can't afford, and there's room for a phone that falls seconds behind.
final class SampleQueue: @unchecked Sendable {
  private static let capacity = 1 << 18

  private let samples: UnsafeMutablePointer<Float>
  private let written = Atomic<Int>(0)
  private let read = Atomic<Int>(0)

  init() {
    samples = .allocate(capacity: Self.capacity)
    samples.initialize(repeating: 0, count: Self.capacity)
  }

  deinit {
    samples.deallocate()
  }

  /// How many samples were written so far.
  var count: Int { written.load(ordering: .acquiring) }

  /// How many samples were written before these, or nil when they don't fit.
  func write(_ source: UnsafeBufferPointer<Float>) -> Int? {
    let start = written.load(ordering: .relaxed)

    guard start + source.count - read.load(ordering: .acquiring) <= Self.capacity else {
      return nil
    }

    for (offset, sample) in source.enumerated() {
      samples[(start + offset) % Self.capacity] = sample
    }

    written.store(start + source.count, ordering: .releasing)
    return start
  }

  /// The samples not read yet, up to the one at `end` in the order written.
  func read(upTo end: Int) -> [Float] {
    let start = read.load(ordering: .relaxed)
    let result = (start..<end).map { samples[$0 % Self.capacity] }
    read.store(end, ordering: .releasing)
    return result
  }
}
