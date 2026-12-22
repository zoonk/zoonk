import Foundation
import Synchronization

/// Runs an `InstrumentListener` off the main thread on sound as it's captured. Each change of
/// question splits the sound where it was made: what came before belongs to the old question, and
/// its answers never arrive once the new one is asked, except a strum in time.
@MainActor
public final class LiveListener {
  private let worker: Worker
  private var question = 0
  private var target: ListenTarget?

  public init(
    sampleRate: Double, onEvents: @escaping @MainActor ([ListenerEvent]) -> Void
  ) {
    worker = Worker(sampleRate: sampleRate)
    worker.deliver = { [weak self] events, question in
      if self?.question == question {
        onEvents(events)
      }
    }
  }

  public nonisolated var reading: ListenerReading {
    worker.reading.withLock { $0 }
  }

  public func setTarget(_ target: ListenTarget?) {
    if !target.keepsStrum(of: self.target) { question += 1 }
    self.target = target
    change { $0.setTarget(target) }
  }

  /// Stops judging while the app itself makes a sound.
  public func pause() {
    question += 1
    change { $0.pause() }
  }

  /// Judges only what starts from here on; a note still ringing doesn't count.
  public func resume() {
    question += 1
    change { $0.resume() }
  }

  /// No event arrives after this.
  public func stop() {
    setTarget(nil)
    worker.stop()
  }

  /// Takes sound from the audio thread. `hostTime` is when its first sample was captured, in the
  /// clock touches are timed by.
  public nonisolated func capture(_ samples: UnsafeBufferPointer<Float>, at hostTime: Double) {
    worker.capture(samples, at: hostTime)
  }

  /// When an event's `at` happened, in the clock touches and the app's own notes are timed by. Nil
  /// before any sound came in.
  public nonisolated func hostTime(at seconds: Double) -> Double? {
    let start = Double(bitPattern: worker.startedAt.load(ordering: .relaxed))
    return start.isNaN ? nil : start + seconds
  }

  private func change(_ apply: @escaping @Sendable (inout InstrumentListener) -> Void) {
    worker.change(question: question, apply)
  }
}

/// Everything but `capture` and the atomics runs on `queue`.
private final class Worker: @unchecked Sendable {
  let reading: Mutex<ListenerReading>
  let startedAt = Atomic<UInt64>(Double.nan.bitPattern)
  @MainActor var deliver: (([ListenerEvent], Int) -> Void)?

  private let sampleRate: Double
  private let queue = DispatchQueue(label: "com.zoonk.instrument-listener", qos: .userInteractive)
  private let arrivals: any DispatchSourceUserDataAdd
  private let sound = SampleQueue()
  private let changes = Mutex<[Change]>([])
  private var listener: InstrumentListener
  private var question = 0

  private struct Change {
    let position: Int
    let question: Int
    let apply: @Sendable (inout InstrumentListener) -> Void
  }

  init(sampleRate: Double) {
    self.sampleRate = sampleRate
    listener = InstrumentListener(sampleRate: sampleRate)
    reading = Mutex(listener.reading)
    arrivals = DispatchSource.makeUserDataAddSource(queue: queue)
    arrivals.setEventHandler { [weak self] in self?.listen() }
    arrivals.activate()
  }

  func capture(_ samples: UnsafeBufferPointer<Float>, at hostTime: Double) {
    guard let before = sound.write(samples) else {
      return
    }

    let start = hostTime - Double(before) / sampleRate
    startedAt.store(start.bitPattern, ordering: .relaxed)
    arrivals.add(data: 1)
  }

  func change(question: Int, _ apply: @escaping @Sendable (inout InstrumentListener) -> Void) {
    changes.withLock {
      $0.append(Change(position: sound.count, question: question, apply: apply))
    }
    arrivals.add(data: 1)
  }

  func stop() {
    arrivals.cancel()
  }

  private func listen() {
    while true {
      // Read before looking for a change: one made later is placed at or after it.
      let end = sound.count

      guard let change = changes.withLock({ $0.isEmpty ? nil : $0.removeFirst() }) else {
        return hear(upTo: end)
      }

      hear(upTo: change.position)
      change.apply(&listener)
      question = change.question
      // So the pitch of the app's own note isn't read as the learner's once it listens again.
      publishReading()
    }
  }

  private func hear(upTo position: Int) {
    let events = listener.push(sound.read(upTo: position))
    publishReading()

    if !events.isEmpty {
      DispatchQueue.main.async { [self, question] in
        MainActor.assumeIsolated { deliver?(events, question) }
      }
    }
  }

  private func publishReading() {
    let latest = listener.reading
    reading.withLock { $0 = latest }
  }
}
