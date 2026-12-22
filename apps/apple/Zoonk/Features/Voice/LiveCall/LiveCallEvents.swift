import Foundation

typealias ConversationSpeaker = Components.Schemas.LanguageConversationTurn.SpeakerPayload

/// What a call hears from Google, as main's `live-call-events.ts` reads it.
enum LiveCallEvent: Equatable, Sendable {
  case connected
  /// The character's turn: from when it takes the learner's words in until it finished answering.
  case turnStarted
  case turnEnded
  /// Words in order: the learner's whole sentence, then the character's as they're said.
  case words(id: String, speaker: ConversationSpeaker, text: String)
  case closed
}

struct LiveCallEventReader {
  private struct Message: Decodable {
    let events: [Event]?
  }

  private struct Event: Decodable {
    let eventType: String?
    let source: String?
    let status: String?
    let text: String?
    let transcriptId: String?
    let transcriptionType: String?
  }

  /// Who each transcript belongs to: only its first event says.
  private var speakers: [String: ConversationSpeaker] = [:]

  /// One message may hold several events.
  mutating func read(_ message: Data) -> [LiveCallEvent] {
    let decoder = JSONDecoder()
    decoder.keyDecodingStrategy = .convertFromSnakeCase

    if let events = (try? decoder.decode(Message.self, from: message))?.events {
      return events.compactMap { read($0) }
    }

    return (try? decoder.decode(Event.self, from: message)).flatMap { read($0) }.map { [$0] } ?? []
  }

  private mutating func read(_ event: Event) -> LiveCallEvent? {
    switch event.eventType {
    case "interaction.connected":
      return .connected
    case "interaction.completed", "interaction.cancelled":
      return .closed
    case "interaction.status_update":
      switch event.status {
      case "in_progress": return .turnStarted
      case "idle": return .turnEnded
      default: return nil
      }
    case "output.transcript.start":
      if let id = event.transcriptId {
        speakers[id] = event.source == "user" ? .learner : .character
      }

      return nil
    case "output.transcript.delta":
      guard let id = event.transcriptId, let speaker = speakers[id], let text = event.text,
        !text.isEmpty, event.transcriptionType != "interim"
      else {
        return nil
      }

      return .words(id: id, speaker: speaker, text: text)
    default:
      return nil
    }
  }
}
