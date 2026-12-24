import Foundation

typealias ConversationSpeaker = Components.Schemas.LanguageConversationTurn.SpeakerPayload
typealias LiveCallAnswer = Components.Schemas.LiveCallSdpResponse

/// What a call hears, whichever model is on it, as main's `live-call-wire.ts` has it.
enum LiveCallEvent: Equatable, Sendable {
  case connected
  /// The character's turn, until it finished what it had to say.
  case turnStarted
  case turnEnded
  /// Some words of one stretch of speech, `id`. `startMs` places them on the call's timeline when a
  /// model can send one side's words after the other's answer; nil when they come in order.
  case words(id: String, speaker: ConversationSpeaker, startMs: Double?, text: String)
  /// The model has the `lastReply` note: what the character says next is its goodbye.
  case lastReplyNext
  case closed
}

/// What the call hears, and what the model gets.
struct LiveCallWireStep: Equatable {
  var events: [LiveCallEvent] = []
  var replies: [Data] = []
}

/// Everything one model's data channel needs, so nothing else in the call depends on which model is
/// on. It reads only its messages and the clock (`at`, in milliseconds), and is tested on main's
/// timelines.
protocol LiveCallWire {
  /// A message that has the character say something now, whatever the learner does.
  mutating func say(_ text: String) -> Data
  /// What the learner typed, which the character answers aloud.
  mutating func reply(_ text: String) -> LiveCallWireStep
  /// Makes the character's answer to the learner's next words its last. The note is held until it
  /// can only reach that answer: one sent as the character speaks has it ask, then answer itself.
  mutating func lastReply(_ text: String) -> LiveCallWireStep
  /// An exam's timed instruction, which the examiner acts on in its own words.
  func instruct(_ text: String) -> Data
  mutating func read(_ message: Data, at now: Int) -> LiveCallWireStep
  mutating func tick(at now: Int) -> LiveCallWireStep
}

extension LiveCallAnswer {
  func makeWire() throws -> any LiveCallWire {
    switch _protocol {
    case .geminiLive: GeminiLiveWire()
    case .gptLive: GptLiveWire()
    case .unrecognized: throw APIError.unavailable
    }
  }
}

extension JSONValue {
  init?(message: Data) {
    guard let value = try? JSONDecoder().decode(JSONValue.self, from: message) else {
      return nil
    }

    self = value
  }

  var message: Data {
    (try? JSONEncoder().encode(self)) ?? Data()
  }

  func string(_ key: String) -> String? {
    guard case .string(let value) = self[key] else {
      return nil
    }

    return value
  }

  func number(_ key: String) -> Double? {
    guard case .number(let value) = self[key] else {
      return nil
    }

    return value
  }
}

extension Date {
  var milliseconds: Int {
    Int((timeIntervalSince1970 * 1000).rounded())
  }
}
