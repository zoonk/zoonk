import Foundation

/// GPT-Live has no "turn done" event, sends the learner's words up to two seconds late, often after
/// the character already answered them, and wants its lookups answered. All of that stays in here.
struct GptLiveWire: LiveCallWire {
  private enum Channel: String {
    case commentary, instructions, thinking
  }

  private struct Heard {
    let startMs: Double
    let endMs: Double
    let stretch: Int
  }

  private struct Opening {
    let text: String
    var tries = 1
    var heardAt: Int?

    var id: String {
      "opening-\(tries)"
    }
  }

  /// GPT-Live never says a turn ended, so the character's is over once words stopped this long. The
  /// learner's come back 1.3 to 1.8 s late (measured), and an exchange isn't over without them.
  private static let turnSettledMs = 2000
  /// Words said after a pause this long come without the space that parts them from the last ones.
  private static let utterancePauseMs = 1000.0
  /// Measured: GPT-Live now and then takes the opening cue without saying anything. It's sent once
  /// more this long after its acknowledgment; sent before that, the character greets twice.
  private static let openingRetryMs = 5000
  private static let openingTries = 2
  /// GPT-Live asks the app to look things up, and waits in silence for an answer.
  private static let nothingToLookUp =
    "Nothing to look up: answer from your role and your notes."

  private var heard: [ConversationSpeaker: Heard] = [:]
  /// When the exchange's latest words came, while the character's turn is on.
  private var turnAt: Int?
  private var opening: Opening?
  private var asked = false
  /// The greeting was dropped, and the call waits for the character's answer instead, from
  /// `skippedAt`.
  private var skipped = false
  private var skippedAt: Int?
  private var note: String?

  mutating func say(_ text: String) -> Data {
    guard !asked else {
      dropOpening()
      return append(.commentary, text)
    }

    // The first thing the character is asked to say is the call's opening.
    asked = true
    return open(Opening(text: text))
  }

  func instruct(_ text: String) -> Data {
    append(.instructions, text)
  }

  mutating func reply(_ text: String) -> LiveCallWireStep {
    var step = sendNote()
    dropOpening()
    step.replies.append(append(.commentary, text))
    return step
  }

  mutating func lastReply(_ text: String) -> LiveCallWireStep {
    note = text
    return sendNoteBetweenTurns()
  }

  mutating func read(_ message: Data, at now: Int) -> LiveCallWireStep {
    guard let event = JSONValue(message: message) else {
      return .init()
    }

    switch event.string("type") {
    case "session.started":
      return .init(events: [.connected])
    case "session.closed":
      return .init(events: [.closed])
    case "session.input_transcript.delta":
      return .init(events: readWords(event, speaker: .learner, at: now))
    case "session.output_transcript.delta":
      return .init(events: readWords(event, speaker: .character, at: now))
    case "session.delegation.created":
      guard let lookup = event["delegation"]?.string("id") else {
        return .init()
      }

      return .init(replies: [append(.thinking, Self.nothingToLookUp, delegationId: lookup)])
    case "session.commentary.appended":
      if let opening, event.string("client_event_id") == opening.id {
        self.opening?.heardAt = now
      }

      return .init()
    default:
      return .init()
    }
  }

  mutating func tick(at now: Int) -> LiveCallWireStep {
    var step = settle(at: now)
    let noted = sendNoteBetweenTurns()
    step.events += noted.events
    step.replies += noted.replies
    return step
  }

  private mutating func sendNote() -> LiveCallWireStep {
    guard let note else {
      return .init()
    }

    self.note = nil
    return .init(events: [.lastReplyNext], replies: [append(.instructions, note)])
  }

  /// Instructions are taken in without a word, so the note only waits for the character's turn.
  private mutating func sendNoteBetweenTurns() -> LiveCallWireStep {
    turnAt == nil && opening == nil && !skipped ? sendNote() : .init()
  }

  private mutating func settle(at now: Int) -> LiveCallWireStep {
    if skipped {
      return releaseGreeting(at: now)
    }

    if let turnAt, now - turnAt >= Self.turnSettledMs {
      self.turnAt = nil
      return .init(events: [.turnEnded])
    }

    return retryOpening(at: now)
  }

  private mutating func readWords(
    _ event: JSONValue, speaker: ConversationSpeaker, at now: Int
  ) -> [LiveCallEvent] {
    guard let text = event.string("delta"), !text.isEmpty, let startMs = event.number("start_ms")
    else {
      return []
    }

    let last = heard[speaker]
    let paused = last.map { startMs - $0.endMs >= Self.utterancePauseMs } ?? false
    let stretch = (last?.stretch ?? 0) + (paused ? 1 : 0)
    let answered = heard[.character].map { startMs < $0.startMs } ?? false
    let words = LiveCallEvent.words(
      id: "\(speaker.rawValue)-\(stretch)", speaker: speaker, startMs: startMs, text: text)
    heard[speaker] = Heard(
      startMs: startMs, endMs: event.number("end_ms") ?? startMs, stretch: stretch)

    guard speaker == .character else {
      dropOpening()

      // Late words of an exchange the character is already answering, not the learner's next ones.
      if turnAt != nil, answered {
        turnAt = now
      }

      return [words]
    }

    let starts = turnAt == nil
    turnAt = now
    opening = nil
    skipped = false
    return starts ? [.turnStarted, words] : [words]
  }

  /// The learner spoke or wrote first: the greeting would talk over them, so nobody waits for it.
  private mutating func dropOpening() {
    skipped = skipped || opening != nil
    opening = nil
  }

  /// The call waits for the greeting's turn, so one that no answer replaces still ends.
  private mutating func releaseGreeting(at now: Int) -> LiveCallWireStep {
    let since = skippedAt ?? now
    skippedAt = since

    guard now - since >= Self.openingRetryMs else {
      return .init()
    }

    skipped = false
    return .init(events: [.turnEnded])
  }

  private mutating func retryOpening(at now: Int) -> LiveCallWireStep {
    guard let opening, let heardAt = opening.heardAt, now - heardAt >= Self.openingRetryMs else {
      return .init()
    }

    guard opening.tries < Self.openingTries else {
      self.opening = nil
      return .init(events: [.turnEnded])
    }

    return .init(replies: [open(Opening(text: opening.text, tries: opening.tries + 1))])
  }

  private mutating func open(_ next: Opening) -> Data {
    opening = next
    return append(.commentary, next.text, eventId: next.id)
  }

  /// GPT-Live wants `delegation_id` even when it's null.
  private func append(
    _ channel: Channel, _ text: String, delegationId: String? = nil, eventId: String? = nil
  ) -> Data {
    var event: [String: JSONValue] = [
      "content": .string(text),
      "delegation_id": delegationId.map(JSONValue.string) ?? .null,
      "type": .string("session.\(channel.rawValue).append"),
    ]
    event["event_id"] = eventId.map(JSONValue.string)
    return JSONValue.object(event).message
  }
}
