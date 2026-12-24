import Foundation
import Testing

@testable import Zoonk

/// The two models' wires and the transcript, on main's timelines (`live-call-wire.test.ts` and
/// `live-call-transcript.test.ts`).
struct LiveCallWireTests {
  /// Google's events for one exchange, as recorded on a call.
  private static let exchange = [
    #"{"event_type":"interaction.connected"}"#,
    #"{"event_type":"interaction.status_update","status":"in_progress"}"#,
    #"{"event_type":"output.transcript.start","source":"user","transcript_id":"tr_1"}"#,
    #"{"event_type":"output.transcript.delta","text":"Is it still free?","transcript_id":"tr_1","transcription_type":"final"}"#,
    #"{"event_type":"output.transcript.stop","transcript_id":"tr_1"}"#,
    #"{"event_type":"output.audio.start","stream_id":"out_1"}"#,
    #"{"event_type":"output.transcript.start","source":"model","transcript_id":"tr_2"}"#,
    #"{"event_type":"output.transcript.delta","text":"Yes, it","transcript_id":"tr_2","transcription_type":"interim"}"#,
    #"{"event_type":"output.transcript.delta","text":"Yes, it is ","transcript_id":"tr_2","transcription_type":"final"}"#,
    #"{"event_type":"output.transcript.delta","text":"still available.","transcript_id":"tr_2","transcription_type":"final"}"#,
    #"{"event_type":"interaction.status_update","status":"idle"}"#,
  ]

  @Test func geminiLiveSaysWhoSpokeWhatAndWhenTheTurnIsOverOneEventAMessageOrMany() throws {
    let expected: [LiveCallEvent] = [
      .connected, .turnStarted,
      .words(id: "tr_1", speaker: .learner, order: 0, text: "Is it still free?"),
      .words(id: "tr_2", speaker: .character, order: 1, text: "Yes, it is "),
      .words(id: "tr_2", speaker: .character, order: 1, text: "still available."),
      .turnEnded,
    ]
    var many = try wire(.geminiLive)
    var single = try wire(.geminiLive)
    let together = Data(#"{"events":[\#(Self.exchange.joined(separator: ","))]}"#.utf8)

    #expect(many.read(together, at: 0) == .init(events: expected))
    #expect(Self.exchange.flatMap { single.read(Data($0.utf8), at: 0).events } == expected)
    #expect(
      single.read(Data(#"{"event_type":"interaction.completed"}"#.utf8), at: 0)
        == .init(events: [.closed]))
  }

  @Test func geminiLivesAnswerStaysWholeWhenItsFirstWordsComeBeforeTheLearnersEvenAllAtOnce()
    throws
  {
    var wire = try wire(.geminiLive)
    // The order recorded on a call.
    let recorded = [
      speaks("user", id: "tr_7"), speaks("model", id: "tr_8"), delta("The rent is ", id: "tr_8"),
      delta("How much is the rent?", id: "tr_7"), delta("two thousand four", id: "tr_8"),
    ]
    let turns = recorded.flatMap { wire.read($0, at: 0).events }
      .reduce([TranscriptTurn]()) { turns, event in
        guard case .words(let id, let speaker, let order, let text) = event else {
          return turns
        }

        return turns.adding(text, speaker: speaker, id: id, order: order)
      }

    #expect(
      turns.conversationTurns == [
        .init(speaker: .learner, text: "How much is the rent?"),
        .init(speaker: .character, text: "The rent is two thousand four"),
      ])
  }

  @Test func geminiLiveTakesEveryTextAsInput() throws {
    var wire = try wire(.geminiLive)
    let input = JSONValue.object([
      "content": .array([.object(["text": .string("Say hello."), "type": .string("text")])]),
      "event_type": .string("input"),
    ])

    #expect(JSONValue(message: wire.say("Say hello.")) == input)
    #expect(JSONValue(message: wire.instruct("Say hello.")) == input)
  }

  @Test func geminiLiveGetsTheLastReplyNoteOnlyWithWhatTheLearnerSaysOrTypes() throws {
    let note = "Say goodbye next."
    var spoken = try wire(.geminiLive)
    _ = spoken.read(speaks("model"), at: 0)

    #expect(spoken.lastReply(note) == .init())
    #expect(spoken.read(speaks("model"), at: 1000).replies.isEmpty)
    // An exchange that came whole was answered without the note.
    let parts = [speaks("user"), Data(#"{"event_type":"output.transcript.stop"}"#.utf8)]
      .compactMap { JSONValue(message: $0) }
    let whole = JSONValue.object(["events": .array(parts)]).message
    #expect(spoken.read(whole, at: 2000) == .init())

    let heard = spoken.read(speaks("user"), at: 5000)
    #expect(heard.events == [.lastReplyNext])
    #expect(heard.replies.map(texts) == [[note]])
    #expect(spoken.read(speaks("user"), at: 9000).replies.isEmpty)

    var typed = try wire(.geminiLive)
    _ = typed.lastReply(note)
    #expect(texts(typed.say("Are they there?")) == ["Are they there?"])
    #expect(typed.reply("They typed: hello").replies.map(texts) == [[note, "They typed: hello"]])

    var answering = try wire(.geminiLive)
    _ = answering.read(speaks("user"), at: 0)
    #expect(answering.lastReply(note).replies.map(texts) == [[note]])

    var answered = try wire(.geminiLive)
    _ = answered.read(speaks("user"), at: 0)
    _ = answered.read(Data(#"{"event_type":"output.transcript.stop"}"#.utf8), at: 0)
    #expect(answered.lastReply(note) == .init())
  }

  @Test func gptLiveGetsTheLastReplyNoteOnceTheCharacterStoppedEvenWhenAReplyIsTypedOverIt() throws
  {
    let speaking: [GptLiveStep] = [
      .character(1000, from: 800, "Do you cook?"), .init(at: 1500, does: .lastReply("Last one.")),
    ]
    let sent = "sent session.instructions.append | Last one."

    #expect(
      try runGptLive(speaking, until: 5000).suffix(3)
        == ["3000 \(sent)", "3000 turnEnded", "3000 lastReplyNext"])
    #expect(
      try runGptLive(speaking + [.init(at: 2000, does: .reply("They typed: yes"))], until: 5000)
        .suffix(4) == [
          "2000 sent session.commentary.append | They typed: yes", "3000 \(sent)",
          "3000 turnEnded", "3000 lastReplyNext",
        ])
  }

  @Test func gptLiveEndsTheCharactersTurnOnceItsWordsStoppedForTwoSeconds() throws {
    let log = try runGptLive(
      [
        .hears(0, #"{"session":{"id":"live_1"},"type":"session.started"}"#),
        .character(1000, from: 800, "Hi!"),
        .character(1300, from: 1100, " How are you?"),
        .hears(9000, #"{"reason":"client","type":"session.closed"}"#),
      ], until: 9000)

    #expect(
      log == [
        "0 connected", "1000 turnStarted", "1000 character-0: Hi!",
        "1300 character-0:  How are you?", "3300 turnEnded", "9000 closed",
      ])
  }

  @Test func gptLiveKeepsTheTurnOpenForTheLearnersWordsThatComeBackAfterTheAnswerBegan() throws {
    let log = try runGptLive(
      [
        .character(500, from: 500, "Hello."),
        .learner(5500, from: 4200, "Is it"),
        .character(6100, from: 6000, "It is."),
        .learner(7700, from: 5900, " free?"),
      ], until: 12_000)

    #expect(log.filter { $0.hasSuffix("turnEnded") } == ["2500 turnEnded", "9700 turnEnded"])
  }

  @Test func gptLivesLearnersNextWordsDontHoldTheCharactersTurn() throws {
    let log = try runGptLive(
      [
        .character(1000, from: 1000, "Yes?"),
        .learner(2500, from: 1900, "I"),
        .learner(2900, from: 2300, " am"),
      ], until: 6000)

    #expect(log.filter { $0.hasSuffix("turnEnded") } == ["3000 turnEnded"])
  }

  @Test func gptLiveStartsANewStretchAfterAPauseWhoseWordsComeWithoutASpace() throws {
    let log = try runGptLive(
      [
        .learner(1000, from: 0, "I will"),
        .learner(1300, from: 300, " stay"),
        .learner(3000, from: 1500, "for two years"),
      ], until: 3000)

    #expect(
      log == ["1000 learner-0: I will", "1300 learner-0:  stay", "3000 learner-1: for two years"])
  }

  @Test func gptLiveIsAskedForTheOpeningOnceMoreWhenItNeverSaidItThenTheCallGoesOn() throws {
    let log = try runGptLive(
      [
        .says(0, "Greet the caller."),
        .acknowledges(1000, "opening-1"),
        .acknowledges(7000, "opening-2"),
      ], until: 20_000)

    #expect(
      log == [
        "0 sent session.commentary.append | opening-1 | Greet the caller.",
        "6000 sent session.commentary.append | opening-2 | Greet the caller.",
        "12000 turnEnded",
      ])
  }

  /// The character doesn't greet over them, and the call stops waiting for the greeting.
  @Test func gptLivesOpeningIsDroppedOnceTheLearnerSpeaksOrWritesFirst() throws {
    let opening: [GptLiveStep] = [
      .says(0, "Greet the caller."), .acknowledges(100, "opening-1"),
    ]
    let spoke = try runGptLive(opening + [.learner(5000, from: 3500, "Hello?")], until: 12_000)
    let wrote = try runGptLive(opening + [.says(200, "They typed: hello")], until: 12_000)

    #expect(spoke.dropFirst() == ["5000 learner-0: Hello?", "10000 turnEnded"])
    #expect(
      wrote.dropFirst() == [
        "200 sent session.commentary.append | They typed: hello", "5200 turnEnded",
      ])
  }

  @Test func gptLivesAnswerToALearnerWhoWentFirstIsOneTurn() throws {
    let log = try runGptLive(
      [
        .says(0, "Greet the caller."), .says(200, "They typed: hello"),
        .character(1500, from: 1300, "Hi!"),
      ], until: 12_000)

    #expect(log.dropFirst(2) == ["1500 turnStarted", "1500 character-0: Hi!", "3500 turnEnded"])
  }

  @Test func gptLiveIsNeverAskedAgainOnceTheCharacterSpoke() throws {
    let log = try runGptLive(
      [
        .says(0, "Greet the caller."),
        .character(800, from: 700, "Hi!"),
        .acknowledges(1000, "opening-1"),
        .says(5000, "Ask whether they're still there."),
        .acknowledges(5500, ""),
      ], until: 15_000)

    #expect(
      log == [
        "0 sent session.commentary.append | opening-1 | Greet the caller.",
        "800 turnStarted", "800 character-0: Hi!", "2800 turnEnded",
        "5000 sent session.commentary.append | Ask whether they're still there.",
      ])
  }

  @Test func gptLiveGetsItsLookupsAnswered() throws {
    let log = try runGptLive(
      [.hears(0, #"{"delegation":{"id":"item_1"},"type":"session.delegation.created"}"#)],
      until: 0)

    #expect(
      log == [
        "0 sent session.thinking.append | item_1 | Nothing to look up: answer from your role and your notes."
      ])
  }

  @Test func gptLiveTakesAnExamsInstructionOnItsOwnChannel() throws {
    #expect(
      JSONValue(message: try wire(.gptLive).instruct("Move on to part two."))
        == .object([
          "content": .string("Move on to part two."), "delegation_id": .null,
          "type": .string("session.instructions.append"),
        ]))
  }

  @Test(arguments: [LiveCallAnswer._ProtocolPayload.geminiLive, .gptLive])
  func aModelIgnoresWhatItDoesntKnow(model: LiveCallAnswer._ProtocolPayload) throws {
    var wire = try wire(model)

    #expect(wire.read(Data(#"{"type":"new"}"#.utf8), at: 0) == .init())
    #expect(wire.read(Data("not json".utf8), at: 0) == .init())
  }

  @Test func whatASpeakerSaidUntilTheOtherOneTalksIsOneTurn() {
    let said = transcript([
      .character(0, "Hi! Are you"),
      .character(900, " calling about the flat?"),
      .learner(3000, "Yes, is it"),
      .learner(4000, " still available?"),
      .character(6000, "It is."),
    ])

    #expect(
      said.conversationTurns == [
        .init(speaker: .character, text: "Hi! Are you calling about the flat?"),
        .init(speaker: .learner, text: "Yes, is it still available?"),
        .init(speaker: .character, text: "It is."),
      ])
  }

  @Test func lateWordsGoWhereTheyWereSaidEvenInsideWhatASpeakerAlreadySaid() {
    let said = transcript([
      .learner(0, "I"), .learner(900, " Yes."), .character(500, "Really?"),
      .learner(100, " like it."),
    ])

    #expect(
      said.conversationTurns == [
        .init(speaker: .learner, text: "I like it."),
        .init(speaker: .character, text: "Really?"),
        .init(speaker: .learner, text: "Yes."),
      ])
  }

  @Test func aSpacePartsTwoStretchesOfOneSpeakerUnlessTheyBringTheirOwn() {
    let said = transcript([
      .character(0, "It's still available."), .character(0, "Are you there?", id: "b"),
      .character(0, " $2,", id: "c"), .character(0, "400", id: "c"),
    ])

    #expect(
      said.conversationTurns == [
        .init(speaker: .character, text: "It's still available. Are you there? $2,400")
      ])
  }

  @Test func aTypedReplyStaysApartFromTheWordsAroundItAndLateOnesNeverGoBeforeIt() {
    let typed = transcript([.learner(5000, "Hello?")]).addingTypedReply("Saturday?")
    let said = transcript([.learner(4000, "And the deposit?")], after: typed)

    #expect(
      said.conversationTurns == [
        .init(speaker: .learner, text: "Hello?"),
        .init(speaker: .learner, text: "Saturday?"),
        .init(speaker: .learner, text: "And the deposit?"),
      ])
  }

  /// The API refuses a longer turn or more of them, and the call would never be saved. It counts
  /// UTF-16 units, of which a Hindi letter with its vowel sign has two.
  @Test func aLongCallKeepsItsNewestTurnsWithinTheAPIsLimits() {
    let turns = (0..<310).reduce([TranscriptTurn]()) { turns, index in
      turns.addingTypedReply("\(index) " + String(repeating: "की", count: 2000))
    }
    let saved = turns.addingTypedReply("   ").conversationTurns

    #expect(saved.map { $0.text.prefix { $0 != " " } } == (10..<310).map { "\($0)" })
    #expect(saved.allSatisfy { $0.text.utf16.count == 2000 })
  }

  private func wire(_ model: LiveCallAnswer._ProtocolPayload) throws -> any LiveCallWire {
    try LiveCallAnswer(_protocol: model, sdp: "answer").makeWire()
  }

  private func speaks(_ source: String, id: String = "tr") -> Data {
    Data(
      #"{"event_type":"output.transcript.start","source":"\#(source)","transcript_id":"\#(id)"}"#
        .utf8)
  }

  private func delta(_ text: String, id: String) -> Data {
    Data(
      #"{"event_type":"output.transcript.delta","text":"\#(text)","transcript_id":"\#(id)","transcription_type":"final"}"#
        .utf8)
  }

  private func texts(_ message: Data) -> [String] {
    guard case .array(let parts) = JSONValue(message: message)?["content"] else {
      return []
    }

    return parts.compactMap { $0.string("text") }
  }

  private func transcript(_ said: [Said], after turns: [TranscriptTurn] = []) -> [TranscriptTurn] {
    said.reduce(turns) {
      $0.adding($1.text, speaker: $1.speaker, id: $1.id, order: $1.order)
    }
  }

  /// Runs a call on the clock, ticking as the transport does, and lists what came out and when.
  private func runGptLive(_ steps: [GptLiveStep], until end: Int) throws -> [String] {
    var wire = try wire(.gptLive)
    var log: [String] = []

    for now in stride(from: 0, through: end, by: 100) {
      for step in steps where step.at == now {
        switch step.does {
        case .say(let text): log.append("\(now) sent \(line(wire.say(text)))")
        case .reply(let text): log += lines(wire.reply(text), at: now)
        case .lastReply(let text): log += lines(wire.lastReply(text), at: now)
        case .hear(let message): log += lines(wire.read(Data(message.utf8), at: now), at: now)
        }
      }

      log += lines(wire.tick(at: now), at: now)
    }

    return log
  }

  private func lines(_ step: LiveCallWireStep, at now: Int) -> [String] {
    step.replies.map { "\(now) sent \(line($0))" }
      + step.events.map { event in
        if case .words(let id, _, _, let text) = event {
          return "\(now) \(id): \(text)"
        }

        return "\(now) \(event)"
      }
  }

  private func line(_ message: Data) -> String {
    let event = JSONValue(message: message)
    return ["type", "event_id", "delegation_id", "content"]
      .compactMap { event?.string($0) }.joined(separator: " | ")
  }
}

private struct Said {
  let speaker: ConversationSpeaker
  let order: Double
  let text: String
  let id: String

  static func character(_ order: Double, _ text: String, id: String = "a") -> Self {
    .init(speaker: .character, order: order, text: text, id: "character-\(id)")
  }

  static func learner(_ order: Double, _ text: String) -> Self {
    .init(speaker: .learner, order: order, text: text, id: "learner-a")
  }
}

/// What each side of a GPT-Live call does, at its time on the clock.
private struct GptLiveStep {
  enum Action {
    case hear(String)
    case say(String)
    case reply(String)
    case lastReply(String)
  }

  let at: Int
  let does: Action

  static func says(_ at: Int, _ text: String) -> Self {
    .init(at: at, does: .say(text))
  }

  static func hears(_ at: Int, _ message: String) -> Self {
    .init(at: at, does: .hear(message))
  }

  static func character(_ at: Int, from startMs: Int, _ text: String) -> Self {
    hears(at, words(text, from: startMs, type: "session.output_transcript.delta"))
  }

  static func learner(_ at: Int, from startMs: Int, _ text: String) -> Self {
    hears(at, words(text, from: startMs, type: "session.input_transcript.delta"))
  }

  static func acknowledges(_ at: Int, _ id: String) -> Self {
    hears(
      at, #"{"client_event_id":"\#(id)","start_ms":\#(at),"type":"session.commentary.appended"}"#)
  }

  private static func words(_ text: String, from startMs: Int, type: String) -> String {
    #"{"delta":"\#(text)","start_ms":\#(startMs),"end_ms":\#(startMs + 200),"type":"\#(type)"}"#
  }
}
