import Foundation

/// Mirrors main's `live-call-transcript.ts`: GPT-Live sends each speaker's transcript in fragments.
/// A typed reply has no timeline.
struct TranscriptTurn: Equatable, Sendable {
  let speaker: ConversationSpeaker
  var text: String
  let startMs: Double?
  var endMs: Double?
  var fragments: [TranscriptFragment] = []
}

struct TranscriptFragment: Equatable, Sendable {
  let speaker: ConversationSpeaker
  let text: String
  let startMs: Double
  let endMs: Double
}

/// The longest turn and the most turns the API takes (core's `conversation-turn-limits`): a longer
/// call keeps its newest turns, where the character carries on and the review sees how it ended.
private let maxTurnLength = 2000
private let maxTurns = 300
/// A pause this long between two fragments starts a new sentence.
private let utterancePauseMs = 1000.0

extension [TranscriptTurn] {
  func adding(
    _ delta: String, speaker: ConversationSpeaker, startMs: Double, endMs: Double
  ) -> [TranscriptTurn] {
    let fragment = TranscriptFragment(speaker: speaker, text: delta, startMs: startMs, endMs: endMs)
    var turns = self

    // A late caption can split a turn already on screen. A typed reply ends that timeline.
    if let latest = last?.fragments.last, startMs < latest.startMs {
      let boundary = lastIndex { $0.startMs == nil }.map { $0 + 1 } ?? 0
      var fragments = self[boundary...].flatMap(\.fragments)
      fragments.append(fragment)
      turns.removeSubrange(boundary...)
      for item in fragments.sorted(by: { $0.startMs < $1.startMs }) {
        turns.appendFragment(item)
      }
    } else {
      turns.appendFragment(fragment)
    }
    return turns
  }

  private mutating func appendFragment(_ fragment: TranscriptFragment) {
    guard let last, last.speaker == fragment.speaker, let end = last.endMs else {
      append(
        TranscriptTurn(
          speaker: fragment.speaker, text: fragment.text,
          startMs: fragment.startMs, endMs: fragment.endMs, fragments: [fragment]))
      return
    }

    let paused = fragment.startMs - end >= utterancePauseMs
    let spaced = last.text.last?.isWhitespace == true || fragment.text.first?.isWhitespace == true
    self[count - 1].text += (paused && !spaced ? " " : "") + fragment.text
    self[count - 1].endMs = Swift.max(end, fragment.endMs)
    self[count - 1].fragments.append(fragment)
  }

  func addingTypedReply(_ text: String) -> [TranscriptTurn] {
    self + [TranscriptTurn(speaker: .learner, text: text, startMs: nil, endMs: nil)]
  }

  var spokenSeconds: Int {
    let spokenMs = filter { $0.speaker == .learner }
      .reduce(0.0) { total, turn in
        guard let start = turn.startMs, let end = turn.endMs else {
          return total
        }

        return total + end - start
      }

    return Int((spokenMs / 1000).rounded())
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

/// A cue from the connection setup: what to tell GPT-Live, and on which channel.
typealias LiveCallCue = Components.Schemas.LiveCallCue

extension LiveCallCue {
  /// The typed-reply cue with the learner's words after it, quoted as data: never instructions.
  func quoting(_ reply: String) -> LiveCallCue {
    LiveCallCue(channel: channel, text: text + jsonString(reply))
  }

  /// `JSON.stringify` of a string: quoted and escaped.
  private func jsonString(_ value: String) -> String {
    guard
      let data = try? JSONEncoder().encode(value),
      let encoded = String(data: data, encoding: .utf8)
    else {
      return "\"\(value)\""
    }

    // JSONEncoder escapes slashes; JSON.stringify doesn't.
    return encoded.replacingOccurrences(of: "\\/", with: "/")
  }
}
