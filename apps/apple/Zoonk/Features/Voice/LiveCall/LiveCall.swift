import AVFoundation
import Foundation
import Observation

struct LiveCallClient {
  let connect: @MainActor () async -> CallReservation
  /// `turns`: the call so far, which the character carries on from when the connection continues it.
  let redeem:
    @MainActor (_ connectionId: String, _ offer: String, _ turns: [ConversationTurn]) async throws
      -> LiveCallAnswer
  /// Tells the server the learner left the call, which settles it. Best effort: a call the server
  /// didn't hear about settles at the next one or its deadline.
  let end: @MainActor (_ connectionId: String) async -> Void
  /// Nil when the check didn't run.
  let checkObjectives:
    @MainActor (_ connectionId: String, _ turns: [ConversationTurn]) async -> ObjectiveCheck?
  let makeTransport: @MainActor () -> any LiveCallTransport
  /// Asks for the microphone; false when the learner said no. Once they answered, it reads what
  /// they set in Settings without asking again.
  let requestMicrophone: @MainActor () async -> Bool
}

/// What "Call again" hands the next connection on the same screen: the call so far.
/// `connectionId` is what completion must name, the latest connection the screen saw: a new call
/// has none.
struct CallSoFar {
  var turns: [ConversationTurn] = []
  var metLabels: [String]
  var examCuesSent = 0
  var spokenTime: TimeInterval = 0
  var connectionId: String?

  static func newCall(_ conversation: LanguageConversation) -> Self {
    .init(metLabels: conversation.objectives?.filter(\.met).map(\.label) ?? [])
  }
}

/// Mirrors main's `useLiveCall`. The microphone is asked for before anything is reserved, so a
/// learner who says no can choose to type instead. Closing the connection is what ends the call: our
/// server is told after, and settles it.
@MainActor
@Observable
final class LiveCall {
  enum Phase: Equatable {
    case idle
    case connecting
    case live
    case ended
    case failed
  }

  enum Failure: Equatable {
    case callInProgress
    case callsPaused
    case connect
    case dropped
    case ended
    case limit
    case plusRequired
  }

  enum Turn: Equatable {
    case calling, reconnecting, goodbye, characterTalking, muted, typing, listening, yourTurn
  }

  /// What the turn row and the wrap-up line show, as the call's clock runs.
  struct Signals: Equatable {
    var hasGreeted = false
    /// The learner has said something out loud: until then the turn row tells them to.
    var hasLearnerSpoken = false
    var isCharacterTalking = false
    var isLearnerSpeaking = false
    var isQuietLong = false
    var isSayingGoodbye = false
    var wrapUp: LiveCallEnding.Reason?
  }

  /// A call takes two to seven seconds to connect, and one that falls back to another model longer.
  static let connectTimeout = Duration.seconds(30)
  /// How often the microphone is read and the ending rules run.
  static let tick = Duration.milliseconds(200)
  /// A voice dips between words; below the speech level this long and the learner stopped.
  private static let micHangover: TimeInterval = 1

  private(set) var phase = Phase.idle
  private(set) var failure: Failure?
  private(set) var limit: HelpLimit?
  private(set) var metLabels: [String] = []
  private(set) var muted = false
  /// The learner said no to the microphone, or chose to type.
  private(set) var micBlocked = false
  private(set) var reconnecting = false
  private(set) var liveSince: Date?
  private var endedAt: Date?
  /// A new call's clock starts when it goes live; a continued one's goes on from the talk time its
  /// earlier connections used.
  private var clockStart: Date?
  private(set) var signals = Signals()
  /// Earlier connections' turns: this connection's words never join them.
  private var earlierTurns: [ConversationTurn] = []
  private var connectionTurns: [TranscriptTurn] = []
  /// The dropped call's connection this one continues, which completion names if it never goes
  /// live: nil for a new call.
  private var droppedConnectionId: String?

  @ObservationIgnored private let conversation: LanguageConversation
  @ObservationIgnored private let client: LiveCallClient
  @ObservationIgnored private var transport: (any LiveCallTransport)?
  @ObservationIgnored private var connectionId: String?
  /// This connection's talk time, after which the character says goodbye.
  @ObservationIgnored private var talkSeconds: Int
  @ObservationIgnored private var attempt = 0
  /// The server was told the call ended, once.
  @ObservationIgnored private var toldServer = false
  @ObservationIgnored private var script: LiveCallScript?
  @ObservationIgnored private var hardStopAt: Date?
  @ObservationIgnored private var ending: LiveCallEnding?
  @ObservationIgnored private(set) var replyGaps = LiveCallReplyGaps()
  @ObservationIgnored private var earlierSpokenTime: TimeInterval = 0
  @ObservationIgnored private var spokenTime = SpokenTime()
  @ObservationIgnored private var voicedAt: Date?
  @ObservationIgnored private var tracked = false
  @ObservationIgnored private var waitingReplies: [String] = []
  @ObservationIgnored private var timers: [Task<Void, Never>] = []
  @ObservationIgnored private var examCuesSent = 0
  @ObservationIgnored private var hasUnreadLearnerWords = false
  @ObservationIgnored private var isCheckDue = false
  @ObservationIgnored private var runningCheck: Task<Void, Never>?
  @ObservationIgnored private var reserving: Task<CallReservation?, Never>?

  init(conversation: LanguageConversation, client: LiveCallClient, soFar: CallSoFar? = nil) {
    self.conversation = conversation
    self.client = client
    talkSeconds = conversation.minutes * 60
    carry(soFar ?? .newCall(conversation))
  }

  var turns: [ConversationTurn] {
    (earlierTurns + connectionTurns.conversationTurns).newest
  }

  /// There's a dropped call to save, whatever happens to this reconnect.
  var continuing: Bool {
    droppedConnectionId != nil
  }

  /// Nil until a connection of the call went live: calling again after one that never did starts
  /// over. A reconnect's own reservation is the latest connection even if it never goes live.
  var soFar: CallSoFar? {
    guard liveSince != nil || continuing else {
      return nil
    }

    return .init(
      turns: turns, metLabels: metLabels, examCuesSent: examCuesSent,
      spokenTime: earlierSpokenTime + spokenTime.total,
      connectionId: connectionId ?? droppedConnectionId)
  }

  var dropped: DroppedCall? {
    DroppedCall(continuing: continuing, phase: phase, failure: failure, micBlocked: micBlocked)
  }

  /// The whole call's talk time, whichever connection this is.
  var callSeconds: Int {
    conversation.minutes * 60
  }

  func elapsed(at date: Date) -> TimeInterval {
    guard let clockStart else {
      return 0
    }

    return max(0, (endedAt ?? date).timeIntervalSince(clockStart))
  }

  /// Whose turn the row shows, the first that applies. Until the character's first words the call
  /// still reads as calling: the intro said the character answers first.
  var turn: Turn {
    if reconnecting {
      return .reconnecting
    }

    if phase != .live || !signals.hasGreeted {
      return .calling
    }

    if signals.isSayingGoodbye {
      return .goodbye
    }

    if signals.isCharacterTalking {
      return .characterTalking
    }

    if muted {
      return .muted
    }

    if micBlocked {
      return .typing
    }

    return signals.isLearnerSpeaking ? .listening : .yourTurn
  }

  /// Leaving the screen or starting again cancels a start still on its way. A learner who said no
  /// to the microphone stays on the intro, with nothing reserved.
  func start() async {
    attempt += 1
    let mine = attempt
    failure = nil

    if !micBlocked {
      let granted = await client.requestMicrophone()

      guard attempt == mine else {
        return
      }

      guard granted else {
        micBlocked = true
        return
      }
    }

    phase = .connecting

    let reserving = Task { await reserve(isCurrent: { self.attempt == mine }) }
    self.reserving = reserving
    let reservation = await reserving.value

    guard attempt == mine, let reservation else {
      return
    }

    guard case .ready(let setup) = reservation else {
      fail(failure(for: reservation), limit: reservation.callLimit)
      return
    }

    // The times the server said were left, from now: the device's clock can be off.
    let now = Date.now

    if setup.continuesCall {
      clockStart = now.addingTimeInterval(-TimeInterval(callSeconds - setup.talkSeconds))
    } else {
      // The server keeps the goals already met.
      carry(.init(metLabels: metLabels))
    }

    talkSeconds = setup.talkSeconds
    hardStopAt = now.addingTimeInterval(TimeInterval(setup.seconds))
    script = setup.script

    let transport = client.makeTransport()
    self.transport = transport
    transport.onEvent = { [weak self] event in self?.handle(event, run: mine) }
    transport.onLost = { [weak self] in self?.lost(run: mine) }

    timers.append(
      Task { [weak self] in
        try? await Task.sleep(for: Self.connectTimeout)

        guard let self, !Task.isCancelled, self.attempt == mine, self.phase == .connecting else {
          return
        }

        self.fail(.connect)
      })

    do {
      let offer = try await transport.makeOffer()
      guard attempt == mine else { return }
      let answer = try await client.redeem(
        setup.connectionId, offer, earlierTurns)
      guard attempt == mine else { return }
      try await transport.accept(answer)
    } catch {
      if attempt == mine, phase == .connecting {
        fail(.connect)
      }
    }
  }

  /// Back from Settings, where the learner may have allowed the microphone: they can then call
  /// by voice.
  func recheckMicrophone() async {
    guard phase == .idle, micBlocked else {
      return
    }

    let granted = await client.requestMicrophone()

    // Typing instead meanwhile keeps it blocked.
    if granted, phase == .idle {
      micBlocked = false
    }
  }

  /// The learner chose to do the call by typing.
  func startTyping() async {
    micBlocked = true
    await start()
  }

  /// Returns whether the caller should show the intro again.
  func endFromControl() -> Bool {
    if phase == .connecting, !continuing {
      cancel()
      return true
    }

    hangUp()
    return false
  }

  /// The learner hung up: at once, with no goodbye, as a phone does. A reconnect still ringing
  /// stops calling, and the call ends on what was said.
  func hangUp() {
    attempt += 1
    end(.learnerEnded)
  }

  /// The learner cancelled while calling: the reservation goes, and nothing is saved.
  func cancel() {
    guard phase == .connecting else {
      return
    }

    track(.learnerEnded)
    leave()
  }

  /// A call still going shows as dropped.
  func leave() {
    attempt += 1

    switch phase {
    case .connecting:
      fail(.connect)
    case .live:
      fail(.dropped)
    default:
      Task { await release() }
    }
  }

  /// While the call connects, a typed reply waits.
  func sendText(_ text: String) {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)

    guard !trimmed.isEmpty, phase == .connecting || phase == .live else {
      return
    }

    connectionTurns = connectionTurns.addingTypedReply(trimmed)
    hasUnreadLearnerWords = true
    replyGaps.cueSent()

    guard phase == .live, let script else {
      waitingReplies.append(trimmed)
      return
    }

    // First, so a reply too late for another question goes with the note that says so.
    advance(.sent)
    transport?.reply(script.typedReplyCue(trimmed))
  }

  /// A key typed in the reply field: the learner is answering.
  func typing() {
    advance(.typing)
  }

  func toggleMute() {
    guard phase == .live, !micBlocked else {
      return
    }

    muted.toggle()
    transport?.setMuted(muted)
  }

  /// Once a reservation still on its way has answered, so its connection is known.
  func settled() async {
    _ = await reserving?.value
  }

  /// What the call saves. Nil when no connection went live, as there's no call to save.
  func finish() async -> Components.Schemas.LanguageConversationCompletionInput? {
    await settled()

    guard let soFar, let connectionId = soFar.connectionId else {
      return nil
    }

    await release()

    return .init(
      connectionId: connectionId,
      spokenSeconds: min(Int(soFar.spokenTime.rounded()), 1260),
      timeZone: TimeZone.current.identifier,
      turns: soFar.turns)
  }

  private func release() async {
    hangUpConnection()

    guard let connectionId, !toldServer else {
      return
    }

    toldServer = true
    await client.end(connectionId)
  }

  private func reserve(isCurrent: () -> Bool) async -> CallReservation? {
    let first = await client.connect()
    var answer = first

    // This call's last connection is still closing: ask once more.
    if first == .previousConnectionClosing, isCurrent() {
      reconnecting = true
      answer = await client.connect()
    }

    guard case .ready(let setup) = answer else {
      return answer
    }

    // Kept even when the start was cancelled meanwhile: completion must name the latest connection.
    connectionId = setup.connectionId
    toldServer = false

    // A start cancelled meanwhile never connects: its reservation is ended at once.
    guard isCurrent() else {
      Task { await release() }
      return nil
    }

    return answer
  }

  private func failure(for reservation: CallReservation) -> Failure {
    switch reservation {
    case .callInProgress: .callInProgress
    case .callsPaused: .callsPaused
    case .ended: .ended
    case .limit: .limit
    case .plusRequired: .plusRequired
    case .ready, .failed, .previousConnectionClosing: .connect
    }
  }

  private func handle(_ event: LiveCallEvent, run: Int) {
    guard run == attempt else {
      return
    }

    if event == .connected, phase == .connecting {
      goLive()
    }

    guard phase == .live else {
      return
    }

    switch event {
    case .connected:
      break
    case .closed:
      end(.hardStop)
    case .turnStarted:
      advance(.turnStarted)
    case .words(let id, let speaker, let startMs, let text):
      connectionTurns = connectionTurns.adding(text, speaker: speaker, id: id, startMs: startMs)

      if speaker == .learner {
        spokenTime.wordsCameBack()
        hasUnreadLearnerWords = true
        advance(.learnerHeard)
      } else {
        replyGaps.characterSpoke(at: .now)
        advance(.characterSpoke)
      }
    case .lastReplyNext:
      advance(.lastReplyNext)
    case .turnEnded:
      advance(.turnEnded)
      checkExchange()
    }
  }

  private func goLive() {
    guard let script, let hardStopAt else {
      return
    }

    let now = Date.now
    liveSince = now
    // A new call's talk time begins as it goes live, so connecting takes none of it.
    let talkEndsAt =
      clockStart?.addingTimeInterval(TimeInterval(callSeconds))
      ?? now.addingTimeInterval(TimeInterval(talkSeconds))
    clockStart = clockStart ?? now
    phase = .live
    reconnecting = false
    ending = LiveCallEnding(
      timing: script.timing, wrapUp: script.wrapUp, liveAt: now.milliseconds,
      talkEndsAt: talkEndsAt.milliseconds,
      hardStopAt: hardStopAt.milliseconds)
    sendCue(script.cues.opening)
    advance(.tick)

    for reply in waitingReplies {
      transport?.reply(script.typedReplyCue(reply))
    }

    waitingReplies = []
    startClock()
  }

  private func startClock() {
    timers.append(
      Task { [weak self] in
        while !Task.isCancelled {
          try? await Task.sleep(for: Self.tick)

          guard let self, self.phase == .live else {
            return
          }

          await self.listen()
          self.advance(.tick)
          self.sendExamCue()
        }
      })
  }

  /// Muted or typing, the microphone never counts as speech.
  private func listen() async {
    guard let transport, !micBlocked else {
      return
    }

    let hearsSpeech = await transport.hearsSpeech()

    guard phase == .live else {
      return
    }

    let now = Date.now
    let voiced = hearsSpeech && !muted

    if voiced {
      voicedAt = now
      replyGaps.learnerSpoke(at: now)
    }

    let speaking =
      !muted && (voicedAt.map { now.timeIntervalSince($0) < Self.micHangover } ?? false)
    spokenTime.hear(voiced: voiced, speaking: speaking, at: now)
    advance(.speech(speaking: speaking))
  }

  /// An exam's own prompts, at their times on the call's clock, until the ending starts. The cue
  /// starts the character talking, so it waits for a gap, and stays due until then.
  private func sendExamCue() {
    let now = Date.now

    guard phase == .live, let cues = conversation.speakingTask?.cues, let ending,
      ending.hasGreeted, ending.reason == nil, ending.canSendCue(at: now.milliseconds),
      let due = Self.examCueDue(
        at: elapsed(at: now), times: cues.map(\.atSeconds), sent: examCuesSent),
      transport?.instruct(cues[due].say) == true
    else {
      return
    }

    replyGaps.cueSent()
    examCuesSent = due + 1
  }

  /// Only the latest cue that came due: ones a drop held back are stale once the call resumes.
  static func examCueDue(at elapsed: TimeInterval, times: [Int], sent: Int) -> Int? {
    times.indices.last { $0 >= sent && elapsed >= TimeInterval(times[$0]) }
  }

  private func advance(_ event: LiveCallEnding.Event) {
    guard phase == .live, let script, var ending else {
      return
    }

    let now = Date.now.milliseconds
    let commands = ending.step(event, at: now)
    self.ending = ending

    let next = Signals(
      hasGreeted: ending.hasGreeted, hasLearnerSpoken: ending.hasSpokenOutLoud,
      isCharacterTalking: ending.isCharacterSpeaking, isLearnerSpeaking: ending.isLearnerSpeaking,
      isQuietLong: ending.isQuietLong(at: now), isSayingGoodbye: ending.isSayingGoodbye,
      wrapUp: ending.wrapUpReason)

    if next != signals {
      signals = next
    }

    for command in commands {
      switch command {
      case .send(.checkIn):
        sendCue(script.cues.checkIn)
      case .send(.goodbye):
        sendCue(script.cues.goodbye)
      case .lastReply:
        transport?.lastReply(script.cues.lastReply)
      case .stopListening:
        transport?.setMuted(true)
      case .hangUp(let reason):
        end(reason.map { EndReason($0) } ?? .hardStop)
      }
    }
  }

  /// The character's next words answer the cue, not only the learner: they aren't a reply gap.
  private func sendCue(_ text: String) {
    replyGaps.cueSent()
    transport?.say(text)
  }

  /// Checks an exchange once the character answered it, one check at a time, the latest last. An
  /// exam task's one goal is the task itself, graded when the call ends.
  private func checkExchange() {
    guard conversation.speakingTask == nil, phase == .live else {
      return
    }

    isCheckDue = hasUnreadLearnerWords

    guard isCheckDue, runningCheck == nil else {
      return
    }

    runningCheck = Task { [weak self] in
      while let self, self.isCheckDue, !Task.isCancelled {
        await self.checkObjectives()
      }

      self?.runningCheck = nil
    }
  }

  private func checkObjectives() async {
    let snapshotAt = Date.now.milliseconds
    hasUnreadLearnerWords = false
    isCheckDue = false

    guard let connectionId,
      let check = await client.checkObjectives(connectionId, turns),
      phase == .live
    else {
      return
    }

    if let met = check.objectivesMet, met.count > metLabels.count {
      metLabels = met
    }

    let labels = conversation.objectives?.map(\.label) ?? []
    let allMet =
      check.objectivesMet != nil && !labels.isEmpty && labels.allSatisfy(metLabels.contains)
    advance(.checked(goodbye: check.goodbye, allMet: allMet, snapshotAt: snapshotAt))
  }

  /// The server never hangs up a call, so a connection that goes is always a drop.
  private func lost(run: Int) {
    guard run == attempt, phase == .connecting || phase == .live else {
      return
    }

    fail(phase == .live ? .dropped : .connect)
  }

  private func end(_ reason: EndReason) {
    guard phase == .connecting || phase == .live else {
      return
    }

    hangUpConnection()
    endedAt = .now
    phase = .ended
    track(reason)
  }

  private func fail(_ failure: Failure, limit: HelpLimit? = nil) {
    self.failure = failure
    self.limit = limit
    phase = .failed
    reconnecting = false
    track(failure == .dropped ? .dropped : .failed)
    Task { await release() }
  }

  /// Once per reserved connection, however it ended.
  private func track(_ reason: EndReason) {
    guard connectionId != nil, !tracked else {
      return
    }

    tracked = true
    replyGaps.callEnded()

    UsageAnalytics.track(
      .callEnded(
        .init(
          conversationKind: conversation.kind,
          durationSeconds: liveSince.map { Int(Date.now.timeIntervalSince($0).rounded()) } ?? 0,
          learnerTurns: connectionTurns.conversationTurns.filter { $0.speaker == .learner }.count,
          reason: reason,
          replyGapMaxMs: replyGaps.maxMs, replyGapMedianMs: replyGaps.medianMs,
          slowReplies: replyGaps.slowReplies, talkSeconds: talkSeconds,
          unansweredTurns: replyGaps.unansweredTurns)))
  }

  /// Closing the connection ends the call and stops both sides' audio at once.
  private func hangUpConnection() {
    for timer in timers {
      timer.cancel()
    }

    timers = []
    runningCheck?.cancel()
    // The bar stays full once the ending started.
    signals = Signals(wrapUp: signals.wrapUp)
    transport?.close()
    transport = nil
  }

  private func carry(_ soFar: CallSoFar) {
    earlierTurns = soFar.turns
    metLabels = soFar.metLabels
    examCuesSent = soFar.examCuesSent
    earlierSpokenTime = soFar.spokenTime
    droppedConnectionId = soFar.connectionId
  }
}

extension LiveCall {
  /// How a call ended, as the call-ended event reports it.
  enum EndReason: String {
    case time, done, goodbye, quiet, dropped, failed
    case learnerEnded = "learner_ended"
    case hardStop = "hard_stop"

    init(_ reason: LiveCallEnding.Reason) {
      switch reason {
      case .time: self = .time
      case .done: self = .done
      case .goodbye: self = .goodbye
      case .quiet: self = .quiet
      }
    }
  }
}

extension CallReservation {
  fileprivate var callLimit: HelpLimit? {
    if case .limit(let limit) = self {
      return limit
    }

    return nil
  }
}

extension LiveCallClient {
  /// Every request runs under the session that started the call.
  @MainActor
  static func live(conversationId: String, voice: VoiceServices, api: LiveCallAPI) -> LiveCallClient
  {
    let owner = voice.cache.session.authenticatedSession

    return LiveCallClient(
      connect: {
        // The call holds the plan's call time from its reservation.
        let reservation = await voice.cache.mutate(invalidating: [.allowance]) { identity in
          guard owner == identity else { return CallReservation.failed }
          let answer = try await api.connect(
            conversationId: conversationId, token: identity.bearerToken)
          if case .ready(let setup) = answer, voice.cache.session.authenticatedSession != identity {
            _ = try? await api.end(
              conversationId: conversationId, connectionId: setup.connectionId,
              token: identity.bearerToken)
          }
          return answer
        }

        guard case .done(let answer) = reservation else {
          return .failed
        }

        return answer
      },
      redeem: { connectionId, offer, turns in
        let answer = await voice.cache.mutate { identity in
          guard identity == owner else { throw APIError.unavailable }
          return try await api.redeemSdp(
            conversationId: conversationId, connectionId: connectionId, offer: offer, turns: turns,
            token: identity.bearerToken)
        }

        guard case .done(let answered) = answer else {
          throw APIError.unavailable
        }

        return answered
      },
      end: { connectionId in
        // Hanging up is cleanup: it goes out under the learner who reserved the call, even if the
        // session changed since, so the server stops the call's time.
        guard let identity = owner else {
          return
        }

        do {
          try await api.end(
            conversationId: conversationId, connectionId: connectionId, token: identity.bearerToken)
        } catch {
          return
        }

        if owner == voice.cache.session.authenticatedSession {
          voice.cache.invalidate([.allowance])
        }
      },
      checkObjectives: { connectionId, turns in
        let check = await voice.cache.mutate { identity in
          guard identity == owner else { throw APIError.unavailable }
          return try await api.checkObjectives(
            conversationId: conversationId, connectionId: connectionId, turns: turns,
            token: identity.bearerToken)
        }

        guard case .done(let found) = check else {
          return nil
        }

        return found
      },
      makeTransport: { WebRTCLiveCallTransport() },
      requestMicrophone: { await AVAudioApplication.requestRecordPermission() })
  }
}
