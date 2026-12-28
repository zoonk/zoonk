import Foundation

/// A screen where something happens on the drawing. They read what's about to happen, press, and
/// watch it. Only once it stops does what came out show, so there's never something to read while
/// something moves.
public struct DrawnWatching: Equatable, Sendable {
  public let watch: DrawnWatch
  /// What came out shows, and Continue goes on.
  public private(set) var isSeen: Bool
  public private(set) var isRunning = false
  private var times = 0
  private let wasSeen: Bool

  public init(_ watch: DrawnWatch, isSeen: Bool) {
    self.watch = watch
    self.isSeen = isSeen
    wasSeen = isSeen
  }

  /// Whoever asks to see it again missed something, so it goes slower.
  public var pace: Double { times > (wasSeen ? 0 : 1) ? DrawnPace.again : 1 }

  public mutating func press() -> Bool {
    guard !isRunning else { return false }
    times += 1
    isRunning = true
    return true
  }

  public mutating func finish() {
    isRunning = false
    isSeen = true
  }

  /// They left halfway, so it wasn't seen, and the next press is no replay.
  public mutating func interrupt() {
    guard isRunning else { return }
    isRunning = false
    times -= 1
  }
}

enum DrawnPace {
  static let again = 1.8
}

public struct DrawnAnswer: Equatable, Sendable {
  public enum Tone: Equatable, Sendable {
    case almost, neutral, right
  }

  public let word: String
  public let line: String
  public let tone: Tone
  public let isDone: Bool
}

/// Their turn: a finger moves things from place to place, and each try is answered at once.
public struct DrawnTrying: Equatable, Sendable {
  public enum Phase: Equatable, Sendable {
    case resting
    case running
    case seeingAgain
  }

  public let attempt: DrawnTry
  public private(set) var place: Int
  public private(set) var answer: DrawnAnswer?
  public private(set) var phase = Phase.resting
  /// Done on an earlier visit, so it only shows how it ended.
  public let isPast: Bool

  public init(_ attempt: DrawnTry, isPast: Bool) {
    self.attempt = attempt
    self.isPast = isPast
    place = isPast ? attempt.works.places.first ?? attempt.start : attempt.start
    answer = isPast ? answer(at: place) : nil
  }

  public var isDone: Bool { isPast || answer?.isDone == true }

  /// The move is already made and there's only the button.
  public var isSet: Bool { attempt.surprise == true }

  /// Nothing is touched under a film the button runs.
  public var canMove: Bool { !isDone && !isSet && phase == .resting }

  public var isBusy: Bool { phase == .running }

  public var canSeeAgain: Bool { answer != nil }

  public var pace: Double { phase == .seeingAgain ? DrawnPace.again : 1 }

  public func allows(_ move: DrawingMove) -> Bool {
    attempt.moves?.contains(move.id) ?? true
  }

  /// The new place hasn't been tried yet, so the last answer leaves the screen.
  public mutating func move(to place: Int) {
    guard canMove, place != self.place else { return }
    self.place = place
    answer = nil
  }

  public mutating func press() -> Bool {
    guard !isDone, phase == .resting else { return false }
    answer = nil
    phase = .running
    return true
  }

  public mutating func seeAgain() -> Bool {
    guard canSeeAgain, phase == .resting else { return false }
    phase = .seeingAgain
    return true
  }

  public mutating func finish() {
    if phase == .running { answer = answer(at: place) }
    phase = .resting
  }

  /// They left halfway, so what comes out hasn't been seen.
  public mutating func interrupt() {
    phase = .resting
  }

  private func answer(at place: Int) -> DrawnAnswer? {
    let isSurprise = attempt.surprise == true

    if attempt.works.places.contains(place) {
      return DrawnAnswer(
        word: attempt.works.word, line: attempt.works.line, tone: isSurprise ? .neutral : .right,
        isDone: true)
    }

    let miss = attempt.misses.first { $0.places.contains(place) }
    guard
      let said = miss.map({ DrawnTry.Answer(word: $0.word, line: $0.line) }) ?? attempt.other
    else { return nil }

    return DrawnAnswer(
      word: said.word, line: said.line, tone: isSurprise ? .neutral : .almost, isDone: false)
  }
}

/// The lesson's last question: one new situation at a time, tapped onto the ending it goes with. It
/// goes on only once it's in its place, and what counts is where each was tapped first.
public struct DrawnPlacing: Equatable, Sendable {
  public struct Situation: Equatable, Sendable, Identifiable {
    public let id: String
    public let text: String
    public let why: String
    public let icon: String
    public let ask: String
    public let groupId: String
  }

  public let situations: [Situation]
  public private(set) var landed: Int
  /// Where the one in hand was tapped that isn't its place, the last one last.
  public private(set) var tried: [String] = []
  private(set) var firstTaps: [String: String] = [:]

  /// What a draft keeps of it, as main writes it.
  private struct Progress: Codable {
    let firstTaps: [String: String]
    let landed: Int
    let tried: [String]
  }

  public static let draftKey = "board"

  /// `saved`: what was tapped before the learner left halfway, from the draft.
  public init(
    _ board: DrawnBoard, fields: CategorizeFields, isDone: Bool = false, saved: String? = nil
  ) {
    situations = board.asks.compactMap { ask in
      fields.items.first { $0.id == ask.itemId }.map {
        Situation(
          id: $0.id, text: $0.text, why: $0.why, icon: ask.icon, ask: ask.ask,
          groupId: $0.groupId)
      }
    }
    landed = isDone ? situations.count : 0

    if !isDone, let saved,
      let progress = try? JSONDecoder().decode(Progress.self, from: Data(saved.utf8)),
      (0...situations.count).contains(progress.landed)
    {
      firstTaps = progress.firstTaps
      // Left right after the last tap, before its answer was kept: only that tap is asked again.
      let isAnswered = progress.landed == situations.count
      landed = isAnswered ? max(0, situations.count - 1) : progress.landed
      tried = isAnswered ? [] : progress.tried
    }
  }

  public var draft: [String: String] {
    let progress = Progress(firstTaps: firstTaps, landed: landed, tried: tried)
    // The same taps always read the same, so a place saves only when something changed.
    let encoder = JSONEncoder()
    encoder.outputFormatting = .sortedKeys
    guard let data = try? encoder.encode(progress) else { return [:] }
    return [Self.draftKey: String(decoding: data, as: UTF8.self)]
  }

  public var inHand: Situation? {
    situations.indices.contains(landed) ? situations[landed] : nil
  }

  public func landed(in groupId: String) -> [Situation] {
    situations.prefix(landed).filter { $0.groupId == groupId }
  }

  /// True when it lands. Nil when there's nothing to place there.
  public mutating func tap(_ groupId: String) -> Bool? {
    guard let situation = inHand, !tried.contains(groupId) else { return nil }
    firstTaps[situation.id] = firstTaps[situation.id] ?? groupId

    guard situation.groupId == groupId else {
      tried.append(groupId)
      return false
    }

    landed += 1
    tried = []
    return true
  }

  public var answer: ActivityAnswer? {
    inHand == nil && firstTaps.count == situations.count ? .assignment(firstTaps) : nil
  }

  static func isRight(_ answer: ActivityAnswer, fields: CategorizeFields) -> Bool {
    ActivityExpectedAnswer.assignment(
      Dictionary(fields.items.map { ($0.id, $0.groupId) }, uniquingKeysWith: { first, _ in first })
    ).matches(answer)
  }
}
