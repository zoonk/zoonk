import Foundation

/// How a live call ends: main's `live-call-ending.ts`, with the same rules and test timelines on
/// every platform. Google lets only the app end a call, so the app decides when the character's next
/// answer is its goodbye and when it hangs up. Times are milliseconds.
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
    /// The character's answer to the learner's next words is its goodbye.
    case lastReply
    /// The character answers once it hears the learner stop, so this ends an answer with no end.
    case stopListening
    /// Nil: the hard stop.
    case hangUp(Reason?)
  }

  enum Event: Equatable {
    /// The character's turn: thinking, then speaking, until it finished what it had to say.
    case turnStarted
    case turnEnded
    case characterSpoke
    /// The model knows that what the character says next is its last.
    case lastReplyNext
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
  typealias WrapUp = Components.Schemas.LiveCallWrapUp

  private struct GoodbyeCue {
    let sentAt: Int
    let tries: Int
  }

  /// The learner's answers, each with the character's next words, timed on this call.
  private struct Rounds {
    var count = 0
    var totalMs = 0
  }

  private static let goodbyeTries = 2

  private(set) var reason: Reason?
  private(set) var isCharacterSpeaking = false
  private(set) var isLearnerSpeaking = false
  private(set) var hasGreeted = false
  private(set) var hasSpokenOutLoud = false
  private var isGoodbyeSaid = false

  private let timing: Timing
  private let wrapUp: WrapUp
  private let talkEndsAt: Int
  private let hardStopAt: Int
  private var activityAt: Int
  private var armedAt: Int?
  private var hasCheckedIn = false
  private var hasEnded = false
  private var goodbye: GoodbyeCue?
  private var hasAskedLastReply = false
  /// The model was told: the character's next words are its goodbye.
  private var isGoodbyeNext = false
  private var isListening = true
  /// The character's turn is on: thinking or speaking.
  private var isInTurn = true
  private var learnerAt: Int?
  private var quietFrom: Int
  private var rounds = Rounds()
  private var turnEndedAt: Int
  private var typingAt: Int?
  /// The last words either side said, heard or typed.
  private var wordsAt: Int

  /// The opening goes out as the call goes live, so the first turn is the character's.
  init(timing: Timing, wrapUp: WrapUp, liveAt: Int, talkEndsAt: Int, hardStopAt: Int) {
    self.timing = timing
    self.wrapUp = wrapUp
    self.talkEndsAt = talkEndsAt
    self.hardStopAt = hardStopAt
    activityAt = liveAt
    quietFrom = liveAt
    turnEndedAt = liveAt
    wordsAt = liveAt
  }

  var isSayingGoodbye: Bool {
    isGoodbyeSaid || (isGoodbyeNext && isCharacterSpeaking)
  }

  /// Why the character is about to wrap up, once its next answer is the goodbye the screen promises.
  var wrapUpReason: Reason? {
    hasAskedLastReply || isGoodbyeSaid ? reason : nil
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

    if now >= wrapUpAt(now) {
      arm(.time, at: now)
    }

    var commands: [Command] = []

    if isCheckInDue(at: now) {
      hasCheckedIn = true
      commands.append(.send(.checkIn))
    }

    if reason != nil, !isGoodbyeSaid, !hasAskedLastReply, !awaitsReply {
      hasAskedLastReply = true
      commands.append(.lastReply)
    }

    if reason != nil, !isGoodbyeSaid, isGoodbyeDue(at: now) {
      goodbye = GoodbyeCue(sentAt: now, tries: (goodbye?.tries ?? 0) + 1)
      isGoodbyeNext = true
      commands.append(.send(.goodbye))
    }

    if isLastCall(at: now), isListening, isLearnerSpeaking, !isGoodbyeSaid {
      isListening = false
      commands.append(.stopListening)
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
    case .lastReplyNext:
      isGoodbyeNext = true
      // What it was saying before it knew isn't the goodbye.
      isCharacterSpeaking = false
    case .turnEnded:
      endTurn(at: now)
    case .speech(let speaking):
      hearSpeech(speaking, at: now)
    case .learnerHeard:
      learnerActed(at: now)
      hasSpokenOutLoud = true
      wordsAt = now
    case .typing:
      learnerActed(at: now)
      typingAt = now
      wordsAt = now
    case .sent:
      learnerActed(at: now)
      typingAt = nil
      wordsAt = now
    case .checked(let goodbye, let allMet, let snapshotAt):
      check(goodbye: goodbye, allMet: allMet, snapshotAt: snapshotAt, at: now)
    case .tick:
      break
    }
  }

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
    isGoodbyeSaid = isSayingGoodbye

    if let learnerAt, learnerAt > turnEndedAt {
      rounds.count += 1
      rounds.totalMs += now - turnEndedAt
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

  /// The learner finished, and the character is about to answer. Measured on Gemini Live: a note sent
  /// by now can reach it as it answers, so it asks its question, then answers that itself.
  private var awaitsReply: Bool {
    let isAnswered = learnerAt.map { $0 > turnEndedAt } ?? false
    return isAnswered && !isLearnerSpeaking && typingAt == nil && !isCharacterSpeaking
  }

  /// Past this, one more question would leave no time for its answer and the goodbye.
  private func wrapUpAt(_ now: Int) -> Int {
    guard let least = wrapUp.roundMs else {
      return talkEndsAt
    }

    let measuredMs = rounds.count > 0 ? rounds.totalMs / rounds.count : now - turnEndedAt
    return talkEndsAt - max(least, measuredMs) - wrapUp.goodbyeMs
  }

  /// The goodbye still fits before the hard stop, and nothing the learner does holds it anymore.
  private func isLastCall(at now: Int) -> Bool {
    now >= hardStopAt - 2 * wrapUp.goodbyeMs
  }

  /// The learner's next words get the goodbye as their answer; this is for a learner who stays
  /// quiet.
  private func isGoodbyeDue(at now: Int) -> Bool {
    if goodbye == nil, !isInTurn, isLastCall(at: now) {
      return true
    }

    guard canSendCue(at: now) else {
      return false
    }

    guard let goodbye else {
      return gaveUpAnswer(at: now)
    }

    let unanswered = now - max(goodbye.sentAt, activityAt) >= timing.goodbyeRetryMs
    return goodbye.tries < Self.goodbyeTries && unanswered
  }

  /// The character's last question still gets its answer, for as long as there's talk time.
  private func gaveUpAnswer(at now: Int) -> Bool {
    let hasTime = reason == .time && now < talkEndsAt

    if reason == .quiet || (!hasTime && isOnlyNoise(at: now)) {
      return true
    }

    let wait = hasTime ? timing.checkInMs : timing.answerWaitMs
    return now - max(turnEndedAt, learnerAt ?? turnEndedAt) >= wait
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
