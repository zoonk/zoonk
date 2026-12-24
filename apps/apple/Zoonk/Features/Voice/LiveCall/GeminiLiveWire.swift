import Foundation

/// Google says when each of the character's turns starts and ends, and sends words in order.
struct GeminiLiveWire: LiveCallWire {
  /// Who each transcript belongs to: only its first event says.
  private var speakers: [String: ConversationSpeaker] = [:]
  private var isLearnerSpeaking = false
  private var note: String?

  func say(_ text: String) -> Data {
    input([text])
  }

  func instruct(_ text: String) -> Data {
    input([text])
  }

  mutating func reply(_ text: String) -> LiveCallWireStep {
    sendWithNote([text])
  }

  mutating func lastReply(_ text: String) -> LiveCallWireStep {
    note = text
    return isLearnerSpeaking ? sendWithNote() : .init()
  }

  /// One message may hold several events.
  mutating func read(_ message: Data, at now: Int) -> LiveCallWireStep {
    guard let body = JSONValue(message: message) else {
      return .init()
    }

    var all = [body]

    if case .array(let events) = body["events"] {
      all = events
    }

    let heard = all.compactMap { read($0) }

    for event in all {
      hearTurn(event)
    }

    var step = isLearnerSpeaking ? sendWithNote() : .init()
    step.events = heard + step.events
    return step
  }

  func tick(at now: Int) -> LiveCallWireStep {
    .init()
  }

  private mutating func hearTurn(_ event: JSONValue) {
    switch event.string("event_type") {
    case "output.transcript.start":
      isLearnerSpeaking = event.string("source") == "user"
    case "output.transcript.stop":
      // Their words are in, so the character is answering them.
      isLearnerSpeaking = false
    default:
      break
    }
  }

  /// The note goes as part of what the learner is saying, or of what they typed.
  private mutating func sendWithNote(_ typed: [String] = []) -> LiveCallWireStep {
    let taken = [note].compactMap(\.self)
    note = nil
    let texts = taken + typed
    return .init(
      events: taken.map { _ in .lastReplyNext }, replies: texts.isEmpty ? [] : [input(texts)])
  }

  private mutating func read(_ event: JSONValue) -> LiveCallEvent? {
    let id = event.string("transcript_id")

    switch event.string("event_type") {
    case "interaction.connected":
      return .connected
    case "interaction.completed", "interaction.cancelled":
      return .closed
    case "interaction.status_update":
      switch event.string("status") {
      case "in_progress": return .turnStarted
      case "idle": return .turnEnded
      default: return nil
      }
    case "output.transcript.start":
      if let id {
        speakers[id] = event.string("source") == "user" ? .learner : .character
      }

      return nil
    case "output.transcript.delta":
      guard let id, let speaker = speakers[id], let text = event.string("text"), !text.isEmpty,
        event.string("transcription_type") != "interim"
      else {
        return nil
      }

      return .words(id: id, speaker: speaker, startMs: nil, text: text)
    default:
      return nil
    }
  }

  /// Every text Gemini Live is sent is the learner's input, which the character answers aloud.
  /// Measured: one sent while the learner speaks joins what they're saying, and gets one answer with
  /// it.
  private func input(_ texts: [String]) -> Data {
    JSONValue.object([
      "content": .array(
        texts.map { .object(["text": .string($0), "type": .string("text")]) }),
      "event_type": .string("input"),
    ]).message
  }
}
