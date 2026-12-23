import Foundation

/// Words of this connection as they came, which `conversationTurns` joins into turns.
/// `transcriptId`: the stretch of speech they belong to, nil for a typed reply. `startMs`: their
/// place on the call's timeline, when they may come late.
struct TranscriptTurn: Equatable, Sendable {
  let speaker: ConversationSpeaker
  var startMs: Double?
  var text: String
  var transcriptId: String?
}

/// The longest turn and the most turns the API takes (core's `conversation-turn-limits`).
private let maxTurnLength = 2000
private let maxTurns = 300

extension [TranscriptTurn] {
  /// Late words go before what was said after them, but never past a typed reply.
  func adding(_ text: String, speaker: ConversationSpeaker, id: String, startMs: Double?)
    -> [TranscriptTurn]
  {
    let words = TranscriptTurn(speaker: speaker, startMs: startMs, text: text, transcriptId: id)

    guard let startMs else {
      return self + [words]
    }

    let before = lastIndex { turn in turn.startMs.map { $0 <= startMs } ?? true }
    var turns = self
    turns.insert(words, at: before.map { $0 + 1 } ?? 0)
    return turns
  }

  func addingTypedReply(_ text: String) -> [TranscriptTurn] {
    self + [TranscriptTurn(speaker: .learner, text: text)]
  }

  var conversationTurns: [ConversationTurn] {
    joined.compactMap { turn in
      let text = turn.text.trimmingCharacters(in: .whitespacesAndNewlines)
      return text.isEmpty ? nil : ConversationTurn(speaker: turn.speaker, text: text.fittingTurn)
    }
    .newest
  }

  /// Whatever a speaker said before the other one spoke is one turn; a typed reply stands alone.
  private var joined: [TranscriptTurn] {
    reduce(into: []) { joined, turn in
      guard let last = joined.last, last.speaker == turn.speaker, last.transcriptId != nil,
        turn.transcriptId != nil
      else {
        joined.append(turn)
        return
      }

      joined[joined.count - 1] = turn
      joined[joined.count - 1].text = last.text + last.joint(to: turn) + turn.text
    }
  }
}

extension TranscriptTurn {
  /// Words of one stretch carry their own spaces; a new stretch from the same speaker may not.
  fileprivate func joint(to next: TranscriptTurn) -> String {
    let isSpaced = text.last?.isWhitespace == true || next.text.first?.isWhitespace == true
    return transcriptId == next.transcriptId || isSpaced ? "" : " "
  }
}

extension [ConversationTurn] {
  /// A longer call keeps its newest turns, where the character carries on and the review sees how
  /// it ended.
  var newest: [ConversationTurn] {
    Array(suffix(maxTurns))
  }
}

extension String {
  /// In UTF-16 units, as the API counts them: a long turn in Hindi has more of them than characters.
  fileprivate var fittingTurn: String {
    String(decoding: utf16.prefix(maxTurnLength), as: UTF16.self)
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
