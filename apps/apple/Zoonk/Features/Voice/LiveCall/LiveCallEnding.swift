import Foundation

/// How a live call ends: main's `live-call-ending.ts`, with the same rules and test timelines on
/// every platform. Google lets only the app end a call, and every text it's sent is answered aloud,
/// so the app decides when the character says goodbye and when it hangs up. Times are milliseconds.
struct LiveCallEnding {
  enum Reason: Equatable {
    /// The talk time ran out.
    case time
    /// Every goal was met.
    case done
    /// The learner and the character already said goodbye, so no cue goes out.
    case goodbye
    /// The learner stayed quiet through a check-in.
    case quiet
  }

  enum Cue: Equatable {
    case checkIn, goodbye
  }

  enum Command: Equatable {
    case send(Cue)
    /// Nil: the hard stop.
    case hangUp(Reason?)
  }

  enum Event: Equatable {
    /// The character's turn: thinking, then speaking, until it finished what it had to say.
    case turnStarted
    case turnEnded
    case characterSpoke
    /// The learner's own words came back as a transcript: they spoke, a moment before.
    case learnerHeard
    /// A microphone sample, which already holds the hangover.
    case speech(speaking: Bool)
    case typing
    case sent
    /// A transcript check's answer for the transcript as it was at `snapshotAt`.
    case checked(goodbye: Bool, allMet: Bool, snapshotAt: Int)
    case tick
  }

  typealias Timing = Components.Schemas.LiveCallTiming

  /// `answered`: the learner spoke after it went out, so the character's next words may be for them.
  private struct GoodbyeCue {
    var answered = false
    let sentAt: Int
    let tries: Int
  }

  private static let goodbyeTries = 2

  private(set) var reason: Reason?
  private(set) var isCharacterSpeaking = false
  private(set) var isLearnerSpeaking = false
  private(set) var hasGreeted = false
  private(set) var hasSpokenOutLoud = false
  private(set) var isGoodbyeSaid = false

  private let timing: Timing
  private let talkEndsAt: Int
  private let hardStopAt: Int
  private var activityAt: Int
  private var armedAt: Int?
  private var hasCheckedIn = false
  private var hasEnded = false
  private var goodbye: GoodbyeCue?
  /// The character's turn is on: thinking or speaking.
  private var isInTurn = true
  private var learnerAt: Int?
  private var quietFrom: Int
  private var turnEndedAt: Int
  private var typingAt: Int?
  /// The last words either side said, heard or typed.
  private var wordsAt: Int

  /// The opening goes out as the call goes live, so the first turn is the character's.
  init(timing: Timing, liveAt: Int, talkEndsAt: Int, hardStopAt: Int) {
    self.timing = timing
    self.talkEndsAt = talkEndsAt
    self.hardStopAt = hardStopAt
    activityAt = liveAt
    quietFrom = liveAt
    turnEndedAt = liveAt
    wordsAt = liveAt
  }

  /// "Take your time." on screen: nobody has made a sound for a while.
  func isQuietLong(at now: Int) -> Bool {
    quietFor(at: now) >= timing.quietHintMs
  }

  /// A cue sent over anyone's words gets lost in the answer to them, so it waits for the floor.
  func canSendCue(at now: Int) -> Bool {
    let isTyping = typingAt.map { now - $0 < timing.characterQuietMs } ?? false
    return !isInTurn && !isTyping && !hearsLearner(at: now)
  }

  mutating func step(_ event: Event, at now: Int) -> [Command] {
    guard !hasEnded else {
      return []
    }

    apply(event, at: now)

    if now >= hardStopAt {
      hasEnded = true
      return [.hangUp(nil)]
    }

    if now >= talkEndsAt {
      arm(.time, at: now)
    }

    var commands: [Command] = []

    if isCheckInDue(at: now) {
      hasCheckedIn = true
      commands.append(.send(.checkIn))
    }

    if reason != nil, !isGoodbyeSaid, isGoodbyeDue(at: now) {
      goodbye = GoodbyeCue(sentAt: now, tries: (goodbye?.tries ?? 0) + 1)
      commands.append(.send(.goodbye))
    }

    if isGoodbyeSaid, let reason, isGoodbyeOver(at: now) {
      hasEnded = true
      commands.append(.hangUp(reason))
    }

    return commands
  }

  private mutating func apply(_ event: Event, at now: Int) {
    switch event {
    case .turnStarted:
      activityAt = now
      isInTurn = true
    case .characterSpoke:
      activityAt = now
      isCharacterSpeaking = true
      hasGreeted = true
      wordsAt = now
    case .turnEnded:
      endTurn(at: now)
    case .speech(let speaking):
      hearSpeech(speaking, at: now)
    case .learnerHeard:
      learnerActed(at: now)
      goodbye?.answered = true
      hasSpokenOutLoud = true
      wordsAt = now
    case .typing:
      learnerActed(at: now)
      typingAt = now
      wordsAt = now
    case .sent:
      learnerActed(at: now)
      goodbye?.answered = true
      typingAt = nil
      wordsAt = now
    case .checked(let goodbye, let allMet, let snapshotAt):
      check(goodbye: goodbye, allMet: allMet, snapshotAt: snapshotAt, at: now)
    case .tick:
      break
    }
  }

  /// Only words or a sent reply answer the goodbye: sound or typing alone doesn't.
  private mutating func learnerActed(at now: Int) {
    activityAt = now
    hasCheckedIn = false
    learnerAt = now
    quietFrom = max(quietFrom, now)
  }

  private mutating func hearSpeech(_ speaking: Bool, at now: Int) {
    if speaking {
      learnerActed(at: now)
      hasSpokenOutLoud = true
    } else if isLearnerSpeaking {
      // The microphone's quiet starts as its hangover ends, the same moment on every platform.
      quietFrom = max(quietFrom, now)
    }

    isLearnerSpeaking = speaking
  }

  private mutating func endTurn(at now: Int) {
    if let goodbye, isCharacterSpeaking,
      !goodbye.answered || goodbye.tries == Self.goodbyeTries
    {
      isGoodbyeSaid = true
    }

    activityAt = now
    isCharacterSpeaking = false
    isInTurn = false
    turnEndedAt = now

    // The character's answer to its own check-in doesn't restart the stretch it checks in on.
    if !hasCheckedIn {
      quietFrom = now
    }
  }

  private mutating func check(goodbye saidGoodbye: Bool, allMet: Bool, snapshotAt: Int, at now: Int)
  {
    if saidGoodbye, (learnerAt ?? snapshotAt) <= snapshotAt {
      if reason == nil {
        arm(.goodbye, at: now)
      } else if goodbye == nil {
        // The cue would make the character say it again.
        isGoodbyeSaid = true
      }
    } else if allMet {
      arm(.done, at: now)
    }
  }

  private mutating func arm(_ next: Reason, at now: Int) {
    guard reason == nil else {
      return
    }

    reason = next
    armedAt = now
    isGoodbyeSaid = next == .goodbye
  }

  /// A silence too long for a check-in starts the ending instead.
  private mutating func isCheckInDue(at now: Int) -> Bool {
    guard reason == nil else {
      return false
    }

    let quiet = quietFor(at: now)

    if quiet >= timing.quietGoodbyeMs {
      arm(.quiet, at: now)
      return false
    }

    return quiet >= timing.checkInMs && !hasCheckedIn
  }

  /// Measured: a goodbye that met the learner's words was answered as part of them and never said,
  /// so it goes once more, as does one nothing followed.
  private func isGoodbyeDue(at now: Int) -> Bool {
    guard canSendCue(at: now) else {
      return false
    }

    guard let goodbye else {
      return hadLastWord(at: now)
    }

    let unanswered = now - max(goodbye.sentAt, activityAt) >= timing.goodbyeRetryMs
    let swallowed = goodbye.answered && turnEndedAt > goodbye.sentAt
    return goodbye.tries < Self.goodbyeTries && (unanswered || swallowed)
  }

  /// The learner gets to answer the character's last words, and to be answered. The check of that
  /// exchange gets a moment too: when both just said goodbye, the cue would make it twice.
  private func hadLastWord(at now: Int) -> Bool {
    if reason == .quiet || isOnlyNoise(at: now) {
      return true
    }

    let quiet = now - max(turnEndedAt, learnerAt ?? turnEndedAt)

    if let armedAt, let learnerAt, learnerAt >= armedAt, turnEndedAt > learnerAt {
      return quiet >= timing.goodbyeQuietMs
    }

    return quiet >= timing.answerWaitMs
  }

  /// Words come back only once a sentence is over, so sound holds the call long enough for a long
  /// answer to the goodbye, and a noisy room no longer than that.
  private func isGoodbyeOver(at now: Int) -> Bool {
    !isInTurn
      && (now - activityAt >= timing.goodbyeQuietMs || now - wordsAt >= 2 * timing.answerWaitMs)
  }

  private func hearsLearner(at now: Int) -> Bool {
    isLearnerSpeaking && !isOnlyNoise(at: now)
  }

  /// A noisy room sounds like speech that never ends, so once the call is ending it can't hold it.
  private func isOnlyNoise(at now: Int) -> Bool {
    armedAt.map { now - max($0, wordsAt) >= 2 * timing.answerWaitMs } ?? false
  }

  private func quietFor(at now: Int) -> Int {
    isLearnerSpeaking || isInTurn ? 0 : now - quietFrom
  }
}
