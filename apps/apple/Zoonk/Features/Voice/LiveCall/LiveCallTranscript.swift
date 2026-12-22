import Foundation

/// `transcriptId`: the transcript its words come from, nil for a typed reply.
struct TranscriptTurn: Equatable, Sendable {
  let speaker: ConversationSpeaker
  var text: String
  var transcriptId: String?
}

/// The longest turn and the most turns the API takes (core's `conversation-turn-limits`): a longer
/// call keeps its newest turns, where the character carries on and the review sees how it ended.
private let maxTurnLength = 2000
private let maxTurns = 300

extension [TranscriptTurn] {
  /// Words of one transcript carry their own spaces; a new one from the same speaker doesn't.
  func adding(_ text: String, speaker: ConversationSpeaker, id: String) -> [TranscriptTurn] {
    guard let last, last.speaker == speaker, let latest = last.transcriptId else {
      return self + [TranscriptTurn(speaker: speaker, text: text, transcriptId: id)]
    }

    let joint = latest == id ? "" : " "
    return dropLast() + [
      TranscriptTurn(speaker: speaker, text: last.text + joint + text, transcriptId: id)
    ]
  }

  func addingTypedReply(_ text: String) -> [TranscriptTurn] {
    self + [TranscriptTurn(speaker: .learner, text: text)]
  }

  var conversationTurns: [ConversationTurn] {
    [ConversationTurn](
      compactMap { turn -> ConversationTurn? in
        let text = String(
          turn.text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(maxTurnLength))
        return text.isEmpty ? nil : ConversationTurn(speaker: turn.speaker, text: text)
      }
      .suffix(maxTurns))
  }
}

extension LiveCallScript {
  /// The setup's typed-reply cue ends where the reply goes, quoted so it reads as data.
  func typedReplyCue(_ reply: String) -> String {
    let encoder = JSONEncoder()
    encoder.outputFormatting = .withoutEscapingSlashes
    let quoted = (try? encoder.encode(reply)).map { String(decoding: $0, as: UTF8.self) }
    return cues.typedReply + (quoted ?? "\"\(reply)\"")
  }
}
