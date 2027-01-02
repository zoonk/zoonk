import Foundation
import Observation
import ZoonkCore

/// One beginning of a reading, which everything sent for it names.
public struct ReadingTry: Hashable, Sendable {
  public let attemptID: String
  public let workID: String

  public init(attemptID: String, workID: String) {
    self.attemptID = attemptID
    self.workID = workID
  }
}

public struct ReadingResult: Hashable, Sendable {
  public let hardWords: [String]
  /// In words a minute. Nil when the sound wasn't clear enough.
  public let pace: Int?

  public init(hardWords: [String], pace: Int?) {
    self.hardWords = hardWords
    self.pace = pace
  }
}

/// How fast somebody read in one month, such as `2026-11`.
public struct ReadingMonth: Hashable, Sendable {
  public let month: String
  public let pace: Int

  public init(month: String, pace: Int) {
    self.month = month
    self.pace = pace
  }

  /// The months to draw, today's among them, or none while there's no growth to show: it's never a
  /// drop.
  public static func growth(in month: String, of months: [ReadingMonth], pace: Int?)
    -> [ReadingMonth]
  {
    let earlier = months.filter { $0.month != month }
    guard let pace, let before = earlier.last, pace > before.pace else { return [] }
    return earlier + [ReadingMonth(month: month, pace: pace)]
  }
}

/// Each throws `APIError` or `SchoolRefusal`.
@MainActor
public protocol ReadingAPI {
  func start() async throws -> ReadingTry
  /// A few seconds of a voice, as a WAV file. Answers with how many words of the text were read so
  /// far. The same piece again counts once.
  func hear(_ voice: Data, number: Int, in reading: ReadingTry) async throws -> Int
  func finish(_ reading: ReadingTry) async throws -> ReadingResult
}

/// One time the microphone is on. What it hears is only ever in memory, and each piece leaves once.
@MainActor
public protocol VoiceListening: AnyObject {
  /// The pieces it cuts, the last one once `stop` was called.
  var pieces: AsyncThrowingStream<[Float], any Error> { get }
  /// How loud it is now, from 0 to 1.
  var level: Float { get }
  func stop()
}

@MainActor
public protocol ReadingMicrophone {
  /// Asks for it the first time.
  func isAllowed() async -> Bool
  /// It's on once this returns, until its own `stop`. Throws when it can't be had.
  func listen() async throws -> any VoiceListening
}

/// One reading at a time: each piece goes out as it's cut, and the phone forgets it once it's sent.
@MainActor
@Observable
public final class ReadingAloud {
  public enum Step: Hashable, Sendable {
    case acquiring
    /// The microphone is off for the app.
    case blocked
    case ending
    /// They've read the same text many times today.
    case enough
    case failed, ready, reading
  }

  private static let tries = 4
  private static let wait = Duration.milliseconds(800)

  public private(set) var step = Step.ready
  /// How many words of the text were read so far.
  public private(set) var at = 0
  /// What a reading that just ended came to, until they read it again.
  public private(set) var result: ReadingResult?
  /// They pressed "Read it again" over how it went last time.
  public private(set) var isAgain = false

  private let api: any ReadingAPI
  private let microphone: any ReadingMicrophone
  private let pause: (Duration) async throws -> Void
  @ObservationIgnored private var reading: Task<Void, Never>?
  @ObservationIgnored private var listening: (any VoiceListening)?

  public init(
    api: any ReadingAPI, microphone: any ReadingMicrophone,
    pause: @escaping (Duration) async throws -> Void = { try await Task.sleep(for: $0) }
  ) {
    self.api = api
    self.microphone = microphone
    self.pause = pause
  }

  public var isBusy: Bool { step == .acquiring || isReading }
  public var isReading: Bool { step == .reading || step == .ending }
  public var level: Float { listening?.level ?? 0 }

  public func readAgain() {
    result = nil
    isAgain = true
  }

  /// `words` is how many the text has. The last one ends the reading.
  public func start(words: Int) {
    guard !isBusy, step != .enough else { return }
    step = .acquiring
    at = 0

    reading = Task {
      let ended: Step

      do {
        ended = try await read(words: words)
      } catch is CancellationError {
        ended = .ready
      } catch let refusal as SchoolRefusal {
        ended =
          refusal.reason == "enoughForToday" || refusal.isTooManyTries ? .enough : .failed
      } catch {
        ended = .failed
      }

      // Whoever left already stopped it, and may be reading again.
      guard !Task.isCancelled else { return }
      stopListening()
      step = ended
    }
  }

  private func read(words: Int) async throws -> Step {
    guard await microphone.isAllowed() else { return .blocked }
    let started = try await api.start()
    try Task.checkCancellation()
    let listening = try await microphone.listen()

    // They left while it was being turned on, and nothing else would turn it off.
    guard !Task.isCancelled else {
      listening.stop()
      throw CancellationError()
    }

    self.listening = listening
    step = .reading
    var number = 0

    for try await piece in listening.pieces {
      at = max(at, try await hear(VoiceCutter.file(of: piece), number: number, in: started))
      try Task.checkCancellation()
      number += 1
      if at >= words { stop() }
    }

    try Task.checkCancellation()
    step = .ending
    let finished = try await api.finish(started)
    try Task.checkCancellation()
    result = finished
    isAgain = false
    return .ready
  }

  private func hear(_ voice: Data, number: Int, in started: ReadingTry) async throws -> Int {
    for _ in 1..<Self.tries {
      do {
        return try await api.hear(voice, number: number, in: started)
      } catch let error as APIError where error != .unauthorized {
        try await pause(Self.wait)
      }
    }

    return try await api.hear(voice, number: number, in: started)
  }

  /// They're done. What's still on its way is heard first.
  public func stop() {
    guard step == .reading else { return }
    step = .ending
    listening?.stop()
  }

  private func stopListening() {
    listening?.stop()
    listening = nil
  }

  /// The page or the app is leaving the screen: nobody is heard behind it.
  public func leave() {
    guard isBusy else { return }
    reading?.cancel()
    stopListening()
    step = .ready
  }
}
