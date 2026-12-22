import Foundation

/// Google says when each of the character's turns starts and ends, and sends words in order.
struct GeminiLiveWire: LiveCallWire {
  /// Who each transcript belongs to: only its first event says.
  private var speakers: [String: ConversationSpeaker] = [:]

  func say(_ text: String) -> Data {
    input(text)
  }

  func instruct(_ text: String) -> Data {
    input(text)
  }

  /// One message may hold several events.
  mutating func read(_ message: Data, at now: Int) -> LiveCallWireStep {
    guard let body = JSONValue(message: message) else {
      return .init()
    }

    guard case .array(let events) = body["events"] else {
      return .init(events: [read(body)].compactMap(\.self))
    }

    return .init(events: events.compactMap { read($0) })
  }

  func tick(at now: Int) -> LiveCallWireStep {
    .init()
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
  private func input(_ text: String) -> Data {
    JSONValue.object([
      "content": .array([.object(["text": .string(text), "type": .string("text")])]),
      "event_type": .string("input"),
    ]).message
  }
}
