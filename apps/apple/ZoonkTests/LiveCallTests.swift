import OpenAPIRuntime
import XCTest

@testable import Zoonk

@MainActor
final class LiveCallTests: XCTestCase {
  /// Nov 22, 2026, 09:30 UTC: the day of the monthly cap in this file's refusals.
  private let opens = Date(timeIntervalSince1970: 1_795_339_800)

  func testATypedReplyIsQuotedAsData() {
    let script = Components.Schemas.LanguageConversationSetup.fixture(connectionId: "c").script

    XCTAssertEqual(
      script.typedReplyCue(#"Say "hi" / bye"#), #"They typed: "Say \"hi\" / bye""#)
  }

  func testReadsCallRefusalsInTheLearnersTerms() {
    XCTAssertEqual(reservation(409, "CALL_IN_PROGRESS"), .callInProgress)
    XCTAssertEqual(reservation(503, "CALLS_PAUSED"), .callsPaused)
    XCTAssertEqual(reservation(402, "PLUS_REQUIRED"), .plusRequired)
    XCTAssertEqual(
      reservation(
        429, "CONVERSATION_LIMIT_REACHED",
        #"{"limit":{"period":"rolling30Days","tier":"free","availableAt":"2026-11-22T09:30:00.000Z"}}"#
      ),
      .limit(.usedUp(tier: .free, availableAt: opens)))
    XCTAssertEqual(
      reservation(403, "SIGN_UP_REQUIRED"),
      .limit(HelpLimit.limitReached(period: .total, tier: .guest)))
    XCTAssertEqual(
      reservation(429, "CONNECTION_LIMIT_REACHED", #"{"period":"conversation"}"#), .ended)
    XCTAssertEqual(reservation(500, "SOMETHING_NEW"), .failed)
  }

  func testReadsHelpLimits() {
    XCTAssertEqual(refusal(403, "SIGN_UP_REQUIRED").limit, .signUpRequired)
    XCTAssertEqual(
      refusal(429, "SLOW_DOWN", #"{"retryAfterSeconds":120}"#).limit,
      .slowDown(until: opens.addingTimeInterval(-3600 + 120))
    )
    XCTAssertEqual(
      refusal(402, "USAGE_LIMIT_REACHED", #"{"limit":{"period":"day","tier":"free"}}"#).limit,
      .limitReached(period: .day, tier: .free))
    XCTAssertEqual(
      refusal(403, "USAGE_LIMIT_REACHED").limit, .limitReached(period: .day, tier: .guest))
    XCTAssertEqual(
      refusal(
        402, "USAGE_LIMIT_REACHED",
        #"{"limit":{"period":"rolling30Days","tier":"free","availableAt":"2026-11-22T09:30:00.000Z"}}"#
      ).limit,
      .usedUp(tier: .free, availableAt: opens))
    XCTAssertEqual(
      refusal(402, "USAGE_LIMIT_REACHED", #"{"limit":{"period":"rolling30Days","tier":"free"}}"#)
        .limit,
      .usedUp(tier: .free, availableAt: nil))
    XCTAssertNil(refusal(422, "NO_SPEECH").limit)
    XCTAssertTrue(refusal(422, "NO_SPEECH").isNoSpeech)
    XCTAssertNil(refusal(422, "MISSED_START").limit)
    XCTAssertTrue(refusal(422, "MISSED_START").isMissedStart)
  }

  func testACallGoesLiveOpensAndEndsWhenTheModelClosesIt() async {
    let setup = Components.Schemas.LanguageConversationSetup.fixture(connectionId: "connection-1")
    let transport = FakeTransport()
    let server = FakeServer()
    let call = LiveCall(conversation: .fixture(), client: server.client(transport))

    await call.start()
    XCTAssertEqual(call.phase, .connecting)
    XCTAssertEqual(transport.offers, 1)
    XCTAssertEqual(server.redeemed, ["connection-1"])

    transport.onEvent?(.connected)
    XCTAssertEqual(call.phase, .live)
    XCTAssertEqual(call.turn, .calling)
    XCTAssertEqual(transport.sent, [setup.script.cues.opening])

    call.toggleMute()
    XCTAssertTrue(transport.isMuted)

    transport.onEvent?(.words(id: "tr_1", speaker: .learner, order: 0, text: "Hi"))
    transport.onEvent?(.closed)
    XCTAssertEqual(call.phase, .ended)
    XCTAssertTrue(transport.isClosed)

    let summary = await call.finish()
    XCTAssertEqual(summary?.connectionId, "connection-1")
    XCTAssertEqual(summary?.turns, [.init(speaker: .learner, text: "Hi")])
    XCTAssertEqual(server.ended, ["connection-1"])
  }

  func testRepliesTypedWhileCallingGoOutOnceTheCallIsLive() async {
    let transport = FakeTransport()
    let call = LiveCall(conversation: .fixture(), client: FakeServer().client(transport))

    await call.start()
    call.sendText("  I'm here ")
    XCTAssertEqual(call.turns, [.init(speaker: .learner, text: "I'm here")])
    XCTAssertTrue(transport.sent.isEmpty)

    transport.onEvent?(.connected)
    let script = Components.Schemas.LanguageConversationSetup.fixture(connectionId: "c").script
    XCTAssertEqual(transport.sent, [script.cues.opening, script.typedReplyCue("I'm here")])
  }

  func testPracticeChecksOnlyEndTheCallOnAMutualGoodbye() async {
    let transport = FakeTransport()
    let server = FakeServer(holdsChecks: true)
    let call = LiveCall(conversation: .fixture(), client: server.client(transport))
    await call.start()
    defer { call.leave() }
    transport.onEvent?(.connected)
    transport.exchange(character: "Hello, how can I help?")
    XCTAssertEqual(call.turn, .yourTurn)
    transport.exchange(learner: "Hello", character: "Hi")
    await settle { server.checkedTurns.count == 1 }
    XCTAssertEqual(
      server.checkedTurns.first?.map(\.text), ["Hello, how can I help?", "Hello", "Hi"])
    server.answerCheck(.init(goodbye: false))

    transport.exchange(learner: "Bye", character: "Bye")
    await settle { server.checkedTurns.count == 2 }
    XCTAssertNil(call.signals.wrapUp)
    server.answerCheck(.init(goodbye: true))
    await settle { call.signals.wrapUp == .goodbye }
    XCTAssertTrue(call.signals.isSayingGoodbye)
  }

  func testAnExchangeDuringACheckIsCheckedNextAndLosesNothing() async {
    let transport = FakeTransport()
    let server = FakeServer(holdsChecks: true)
    let call = LiveCall(conversation: .fixture(mock: true), client: server.client(transport))

    await call.start()
    defer { call.leave() }
    transport.onEvent?(.connected)
    transport.exchange(learner: "Is it free?", character: "Yes.")
    await settle { server.checkedTurns.count == 1 }

    transport.exchange(learner: "Great.", character: "When can you come?")
    XCTAssertEqual(server.checkedTurns.count, 1)
    server.answerCheck(.init(goodbye: false, objectivesMet: ["Is it free?"]))
    await settle { server.checkedTurns.count == 2 }

    XCTAssertEqual(call.metLabels, ["Is it free?"])
    XCTAssertEqual(server.checkedTurns.last?.last?.text, "When can you come?")
    server.answerCheck(.init(goodbye: false))
  }

  func testABlockedMicrophoneReservesNothingUntilTheLearnerTypesInstead() async {
    let server = FakeServer(microphone: false)
    let call = LiveCall(conversation: .fixture(), client: server.client(FakeTransport()))

    await call.start()
    XCTAssertEqual(call.phase, .idle)
    XCTAssertTrue(call.micBlocked)
    XCTAssertEqual(server.connects, 0)

    await call.startTyping()
    XCTAssertEqual(call.phase, .connecting)
    XCTAssertEqual(server.connects, 1)
    XCTAssertEqual(server.microphoneRequests, 1)
  }

  func testAllowingTheMicrophoneInSettingsLetsADroppedCallBeCalledAgainByVoice() async {
    let first = await droppedCall()
    let server = FakeServer(microphone: false)
    let reconnect = LiveCall(
      conversation: .fixture(), client: server.client(FakeTransport()), soFar: first.soFar)

    await reconnect.start()
    await reconnect.recheckMicrophone()
    XCTAssertEqual(reconnect.dropped, .init(reason: .microphone, retry: .microphone))

    server.microphone = true
    await reconnect.recheckMicrophone()
    XCTAssertFalse(reconnect.micBlocked)
    XCTAssertEqual(reconnect.dropped, .init(reason: nil, retry: .callAgain))
    XCTAssertEqual(server.connects, 0)
  }

  func testARefusedReservationSaysWhy() async {
    let server = FakeServer(reservations: [
      .limit(HelpLimit.limitReached(period: .day, tier: .free))
    ])
    let transport = FakeTransport()
    let call = LiveCall(conversation: .fixture(), client: server.client(transport))

    await call.start()

    XCTAssertEqual(call.phase, .failed)
    XCTAssertEqual(call.failure, .limit)
    XCTAssertEqual(call.limit, HelpLimit.limitReached(period: .day, tier: .free))
    XCTAssertEqual(transport.offers, 0)
  }

  func testAClosingConnectionIsAskedForOnceMore() async {
    let server = FakeServer(reservations: [.previousConnectionClosing, nil])
    let call = LiveCall(conversation: .fixture(), client: server.client(FakeTransport()))

    await call.start()

    XCTAssertEqual(server.connects, 2)
    XCTAssertEqual(call.phase, .connecting)
  }

  func testALostConnectionDropsTheCall() async {
    let transport = FakeTransport()
    let call = LiveCall(conversation: .fixture(), client: FakeServer().client(transport))

    await call.start()
    transport.onEvent?(.connected)
    transport.onLost?()

    XCTAssertEqual(call.phase, .failed)
    XCTAssertEqual(call.failure, .dropped)
  }

  /// It can't talk to a model added after it, so the call says it didn't connect and gives its time
  /// back, instead of ringing on.
  func testACallTakenByAModelThisBuildDoesntKnowDoesntConnect() async throws {
    let transport = FakeTransport()
    let server = FakeServer(takenBy: .unrecognized)
    let call = LiveCall(conversation: .fixture(), client: server.client(transport))

    await call.start()

    XCTAssertEqual(call.phase, .failed)
    XCTAssertEqual(call.failure, .connect)
    try await waitForTestCondition("The call's time wasn't given back") {
      server.ended == ["connection-1"]
    }
    XCTAssertTrue(transport.isClosed)
  }

  func testLeavingWhileCallingCancelsTheStart() async {
    let transport = FakeTransport()
    let server = FakeServer()
    let call = LiveCall(conversation: .fixture(), client: server.client(transport))

    await call.start()
    call.leave()
    await settle { !server.ended.isEmpty }

    XCTAssertEqual(call.phase, .failed)
    XCTAssertEqual(server.ended, ["connection-1"])
    XCTAssertTrue(transport.isClosed)
  }

  func testLeavingWhileTheOfferIsMadeEndsTheReservation() async {
    let transport = FakeTransport(holdsOffer: true)
    let server = FakeServer()
    let call = LiveCall(conversation: .fixture(), client: server.client(transport))

    Task { await call.start() }
    await settle { transport.isWaitingForOffer }
    call.leave()
    await settle { !server.ended.isEmpty }

    XCTAssertEqual(server.ended, ["connection-1"])
    XCTAssertTrue(transport.isClosed)
    XCTAssertFalse(transport.isWaitingForOffer)
    XCTAssertEqual(call.phase, .failed)
  }

  func testCallingAgainCarriesOnTheCallSoFar() async {
    var soFar = await droppedCall().soFar
    soFar?.spokenTime = 2.6

    let earlier = Self.droppedTurns
    let transport = FakeTransport()
    let server = FakeServer(talkSeconds: 90, continuesCall: true)
    let call = LiveCall(conversation: .fixture(), client: server.client(transport), soFar: soFar)
    XCTAssertEqual(call.turns, earlier)

    await call.start()
    XCTAssertEqual(server.redeemedTurns, [earlier])
    // A 2-minute call with 90 s of talk time left has run 30 s.
    XCTAssertEqual(call.elapsed(at: .now), 30, accuracy: 1)

    transport.onEvent?(.connected)
    XCTAssertEqual(call.turn, .calling)
    // The new connection's words never join an earlier turn.
    transport.exchange(character: "Sorry, we got cut off.")
    transport.exchange(learner: "Fine", character: "Good.")
    transport.onEvent?(.closed)

    let summary = await call.finish()
    XCTAssertEqual(
      summary?.turns,
      earlier + [
        .init(speaker: .character, text: "Sorry, we got cut off."),
        .init(speaker: .learner, text: "Fine"),
        .init(speaker: .character, text: "Good."),
      ])
    XCTAssertEqual(summary?.spokenSeconds, 3)
  }

  func testANewCallStartsFromNothingButTheGoalsMet() async {
    var soFar = CallSoFar.newCall(.fixture(mock: true))
    soFar.turns = [.init(speaker: .learner, text: "Hello")]
    soFar.metLabels = ["Is it free?"]
    soFar.connectionId = "dropped"
    let server = FakeServer(continuesCall: false)
    let call = LiveCall(
      conversation: .fixture(mock: true), client: server.client(FakeTransport()), soFar: soFar)
    XCTAssertTrue(call.continuing)

    await call.start()

    XCTAssertEqual(server.redeemedTurns, [[]])
    XCTAssertTrue(call.turns.isEmpty)
    XCTAssertEqual(call.metLabels, ["Is it free?"])
    // Nothing to save until it goes live, and a failure is its own.
    XCTAssertFalse(call.continuing)
    XCTAssertNil(call.soFar)
  }

  func testAReconnectThatDoesntGoLiveStillSavesTheWholeCallUnderTheLatestConnection() async {
    let first = await droppedCall()

    let refused = LiveCall(
      conversation: .fixture(),
      client: FakeServer(reservations: [.limit(HelpLimit.limitReached(period: .day, tier: .free))])
        .client(FakeTransport()),
      soFar: first.soFar)
    await refused.start()
    XCTAssertEqual(refused.dropped, .init(reason: .refused(.limit), retry: nil))

    let unreserved = await refused.finish()
    XCTAssertEqual(unreserved?.connectionId, "connection-1")
    XCTAssertEqual(unreserved?.turns, Self.droppedTurns)

    // Its own reservation is the latest, even though it never went live.
    let transport = FakeTransport()
    let unanswered = LiveCall(
      conversation: .fixture(),
      client: FakeServer(reservations: [
        .ready(.fixture(connectionId: "reconnect", continuesCall: true))
      ]).client(transport),
      soFar: first.soFar)
    await unanswered.start()
    transport.onLost?()
    XCTAssertEqual(unanswered.dropped, .init(reason: nil, retry: .callAgain))

    let reserved = await unanswered.finish()
    XCTAssertEqual(reserved?.connectionId, "reconnect")
    XCTAssertEqual(reserved?.turns, Self.droppedTurns)
  }

  func testEndingAReconnectWhileItRingsEndsTheCallOnWhatWasSaid() async {
    let first = await droppedCall()
    let server = FakeServer(continuesCall: true)
    let reconnect = LiveCall(
      conversation: .fixture(), client: server.client(FakeTransport()), soFar: first.soFar)

    await reconnect.start()
    XCTAssertFalse(reconnect.endFromControl())

    XCTAssertEqual(reconnect.phase, .ended)
    XCTAssertNil(reconnect.dropped)

    let saved = await reconnect.finish()
    XCTAssertEqual(saved?.turns, Self.droppedTurns)

    // A new call has nothing to save, not even a reply typed while it rang: the screen takes it
    // back to its intro, to start over.
    let new = LiveCall(conversation: .fixture(), client: FakeServer().client(FakeTransport()))

    await new.start()
    new.sendText("Hello?")
    XCTAssertTrue(new.endFromControl())

    XCTAssertNil(new.dropped)
    XCTAssertNil(new.soFar)
  }

  func testAReservationAnsweringAfterTheEndIsTheConnectionTheCallSavesUnder() async {
    let first = await droppedCall()
    // Even one that would have opened a new call: it never went live.
    let server = FakeServer(
      reservations: [.ready(.fixture(connectionId: "late", continuesCall: false))],
      holdsConnects: true)
    let reconnect = LiveCall(
      conversation: .fixture(), client: server.client(FakeTransport()), soFar: first.soFar)

    Task { await reconnect.start() }
    await settle { server.isHoldingConnect }
    reconnect.hangUp()
    XCTAssertEqual(reconnect.turn, .ended, "An ended call never reads as calling again")
    XCTAssertEqual(reconnect.phase, .ended)

    let finishing = Task { await reconnect.finish() }
    await Task.yield()
    server.answerConnect()
    let summary = await finishing.value
    await settle { server.ended == ["late"] }

    XCTAssertEqual(summary?.connectionId, "late")
    XCTAssertEqual(summary?.turns, Self.droppedTurns)
    XCTAssertEqual(reconnect.phase, .ended)
    // The ended call never connects the reservation that came late.
    XCTAssertEqual(server.redeemed, [])

    // Called again and refused: the call still saves under the late connection.
    let refused = LiveCall(
      conversation: .fixture(),
      client: FakeServer(reservations: [.callsPaused]).client(FakeTransport()),
      soFar: reconnect.soFar)
    await refused.start()

    let saved = await refused.finish()
    XCTAssertEqual(saved?.connectionId, "late")
    XCTAssertEqual(saved?.turns, Self.droppedTurns)
  }

  func testADroppedCallSaysWhyItsReconnectCantGoOnAndHowToGetBackIn() {
    let shown: [(LiveCall.Failure, DroppedCall)] = [
      (.connect, .init(reason: nil, retry: .callAgain)),
      (.dropped, .init(reason: nil, retry: .callAgain)),
      // Paused for everyone: calling again now can't work.
      (.callsPaused, .init(reason: .refused(.callsPaused), retry: nil)),
      (.callInProgress, .init(reason: .refused(.callInProgress), retry: .callAgain)),
      (.limit, .init(reason: .refused(.limit), retry: nil)),
      (.plusRequired, .init(reason: .refused(.plusRequired), retry: nil)),
      (.ended, .init(reason: .refused(.ended), retry: nil)),
    ]

    for (failure, dropped) in shown {
      XCTAssertEqual(
        DroppedCall(continuing: true, phase: .failed, failure: failure, micBlocked: false),
        dropped, "\(failure)")
    }

    XCTAssertEqual(
      DroppedCall(continuing: true, phase: .idle, failure: nil, micBlocked: true),
      .init(reason: .microphone, retry: .microphone))
    // Typing instead keeps the microphone blocked: what stopped the typed reconnect is why.
    XCTAssertEqual(
      DroppedCall(continuing: true, phase: .failed, failure: .limit, micBlocked: true),
      .init(reason: .refused(.limit), retry: nil))
  }

  /// The cap's day came while the screen was open: Call again is back, and the server decides.
  func testACallTheCapStoppedCanBeCalledAgainOnceItsDayHasCome() {
    let dropped = DroppedCall(reason: .refused(.limit), retry: nil)
    let monthly = HelpLimit.usedUp(tier: .free, availableAt: opens)

    XCTAssertNil(dropped.retryNow(limit: monthly, at: opens.addingTimeInterval(-60)))
    XCTAssertEqual(dropped.retryNow(limit: monthly, at: opens), .callAgain)
    XCTAssertNil(
      dropped.retryNow(limit: .limitReached(period: .day, tier: .free), at: opens),
      "a day's cap has no instant to wait for")
  }

  func testWithoutADroppedCallToSaveOnlyACallThatWentLiveShowsAsDropped() {
    XCTAssertEqual(
      DroppedCall(continuing: false, phase: .failed, failure: .dropped, micBlocked: false),
      .init(reason: nil, retry: .callAgain))
    XCTAssertNil(
      DroppedCall(continuing: false, phase: .failed, failure: .connect, micBlocked: false))
    XCTAssertNil(DroppedCall(continuing: false, phase: .idle, failure: nil, micBlocked: true))
    // A reconnect still on its way isn't stopped.
    XCTAssertNil(DroppedCall(continuing: true, phase: .connecting, failure: nil, micBlocked: true))
  }

  func testAnExamCueComesDueOnceAndOnlyTheLatestAfterADrop() {
    let times = [60, 120, 240]

    XCTAssertNil(LiveCall.examCueDue(at: 59, times: times, sent: 0))
    XCTAssertEqual(LiveCall.examCueDue(at: 60, times: times, sent: 0), 0)
    XCTAssertNil(LiveCall.examCueDue(at: 100, times: times, sent: 1))
    // Back after a drop at 250 s: the 120 s cue is stale, and only the 240 s one goes out.
    XCTAssertEqual(LiveCall.examCueDue(at: 250, times: times, sent: 1), 2)
    XCTAssertNil(LiveCall.examCueDue(at: 400, times: times, sent: 3))
  }

  // The ending's timelines, with the same numbers as main's `live-call-ending.test.ts`.

  func testAOneMinuteCallsLearnerWhoFinishesAt45SecondsIsAnsweredWithAGoodbye() {
    let run = EndingRun(
      .greeting + .learnerSays(25_000, 45_000) + .characterSays(46_500, 51_000), talk: 60,
      wrapUp: .oneMinute, until: 60_000)

    XCTAssertEqual(run.goodbyes, [])
    XCTAssertEqual(run.hangUp, .init(at: 54_000, reason: .time))
  }

  func testATwoMinuteCallAsksNothingNewInItsLast30SecondsOrMoreWhenItsRoundsTakeLonger() {
    let slow = EndingRun(
      .greeting + .rounds(4, of: 24_000), talk: 120, wrapUp: .twoMinutes, until: 130_000)
    let quick = EndingRun(
      .greeting + .rounds(10, of: 10_000), talk: 120, wrapUp: .twoMinutes, until: 130_000)

    // 120 s, less one of the call's rounds and 8 s for the goodbye.
    XCTAssertEqual(slow.lastReplyAt, 88_000)
    XCTAssertEqual(slow.hangUp?.at, 102_000)
    XCTAssertEqual(quick.lastReplyAt, 90_000)
    XCTAssertEqual(quick.hangUp?.at, 106_000)
  }

  func testTheQuestionAlreadyAskedStillGetsItsTime() {
    let run = EndingRun(
      .greeting + .characterSays(18_000, 22_000), talk: 45, wrapUp: .twoMinutes, until: 46_000)

    XCTAssertEqual(run.lastReplyAt, 15_000)
    XCTAssertEqual(run.goodbyes, [45_000])
  }

  func testAQuestionWhoseWordsCameBeforeTheNoteIsntTheGoodbye() {
    let run = EndingRun(
      .greeting + .characterSays(18_000, 22_000) + [.init(at: 21_950, event: .lastReplyNext)],
      talk: 45, wrapUp: .twoMinutes, until: 44_000)

    XCTAssertNil(run.hangUp)
  }

  func testAnAnswerAlreadyGivenGetsItsReplyAndTheNextOneIsTheLast() {
    let run = EndingRun(
      .greeting + .learnerSays(6000, 13_800) + .characterSays(15_300, 20_000), talk: 45,
      wrapUp: .twoMinutes, until: 30_000)

    // Due at 15 s, between the learner's last word and the character's first.
    XCTAssertEqual(run.lastReplyAt, 15_300)
    XCTAssertFalse(run.ending.isSayingGoodbye)
  }

  func testAReplyTypedWithoutEndStillGetsAGoodbye() {
    let run = EndingRun(
      .greeting + .learnerTypes(7000, 53_000), talk: 10, hardStop: 55, until: 45_000)

    XCTAssertEqual(run.goodbyes, [39_000])
  }

  func testAnAnswerWithNoEndIsStoppedInTimeToSayGoodbye() {
    let run = EndingRun(
      .greeting + .learnerSays(9000, 39_000) + .characterSays(42_000, 47_000), talk: 10,
      hardStop: 55, until: 55_000)

    XCTAssertEqual(run.stoppedListeningAt, 39_000)
    XCTAssertEqual(run.hangUp, .init(at: 50_000, reason: .time))
  }

  func testALearnerWhoIsTalkingFinishesAndTheirAnswerIsTheGoodbye() {
    let run = EndingRun(
      .greeting + .learnerSays(8000, 16_000) + .characterSays(17_500, 19_000), talk: 10,
      until: 25_000)

    XCTAssertEqual(run.goodbyes, [])
    XCTAssertEqual(run.hangUp, .init(at: 22_000, reason: .time))
  }

  func testTheCharacterFinishesThenTheLearnerGets8SecondsToAnswer() {
    let run = EndingRun(.greeting + .characterSays(9000, 12_000), talk: 10, until: 21_000)

    XCTAssertEqual(run.goodbyes, [20_000])
  }

  func testTheCallWaitsForAReplyBeingTypedWhoseAnswerIsTheGoodbye() {
    let typed: [TimedEvent] =
      .greeting + .learnerTypes(9000, 12_000) + [.init(at: 12_500, event: .sent)]

    let answered = EndingRun(typed + .characterSays(13_500, 15_000), talk: 10, until: 20_000)

    XCTAssertEqual(answered.goodbyes, [])
    XCTAssertEqual(answered.hangUp?.at, 18_000)
    XCTAssertEqual(EndingRun(typed, talk: 10, until: 21_000).goodbyes, [20_500])
  }

  func testTheGoodbyeGoesOverANoisyRoomThatNeverBecomesWords() {
    let run = EndingRun(.greeting + .noise(4000, 60_000), talk: 10, until: 27_000)

    XCTAssertEqual(run.goodbyes, [26_000])
  }

  func testTheGoodbyeGoesOnceMoreWhenNothingFollowsItAndNeverAThirdTime() {
    XCTAssertEqual(EndingRun(.greeting, talk: 20, until: 60_000).goodbyes, [20_000, 28_000])
  }

  func testTheAnswerToALearnerWhoSpokeOverTheGoodbyeIsTheGoodbye() {
    let run = EndingRun(
      .greeting + .learnerSays(12_000, 13_000) + .characterSays(15_000, 17_000), talk: 11,
      until: 30_000)

    XCTAssertEqual(run.goodbyes, [11_000])
    XCTAssertEqual(run.hangUp, .init(at: 20_000, reason: .time))
  }

  /// The goodbye goes at 11 s, 8 s after the greeting.
  private let greetingAndGoodbye: [TimedEvent] = .greeting + .characterSays(12_000, 14_000)

  func testTheCallHangsUp3SecondsAfterTheGoodbye() {
    let run = EndingRun(greetingAndGoodbye, talk: 5, until: 30_000)

    XCTAssertEqual(run.hangUp, .init(at: 17_000, reason: .time))
  }

  func testTheCallWaitsWhileTheLearnerKeepsTalkingOrTypingAfterTheGoodbye() {
    let run = EndingRun(
      greetingAndGoodbye + .learnerSays(14_500, 18_000) + .learnerTypes(20_500, 27_000), talk: 5,
      until: 40_000)

    // The last keystroke came at 26.5 s.
    XCTAssertEqual(run.hangUp?.at, 29_500)
  }

  func testTheCharacterFinishesAnsweringALearnerWhoAnsweredTheGoodbye() {
    let run = EndingRun(
      greetingAndGoodbye + .learnerSays(14_500, 15_000) + .characterSays(17_000, 21_000), talk: 5,
      until: 40_000)

    XCTAssertEqual(run.hangUp?.at, 24_000)
  }

  func testALearnerFinishesALongAnswerToTheGoodbye() {
    let run = EndingRun(
      greetingAndGoodbye + .learnerSays(14_500, 27_000) + .characterSays(28_500, 30_000), talk: 5,
      until: 40_000)

    XCTAssertEqual(run.hangUp?.at, 33_000)
  }

  func testAfterTheGoodbyeANoisyRoomHoldsTheCallFor16SecondsWithoutWords() {
    let run = EndingRun(greetingAndGoodbye + .noise(14_100, 70_000), talk: 5, until: 60_000)

    // The goodbye's last words came at 13.8 s.
    XCTAssertEqual(run.hangUp, .init(at: 29_800, reason: .time))
  }

  func testTheHardStopEndsTheCallWhateverIsHappening() {
    let run = EndingRun(
      .greeting + .learnerSays(9000, 70_000), talk: 10, hardStop: 55, until: 70_000)

    XCTAssertEqual(run.hangUp, .init(at: 55_000, reason: nil))
  }

  private let greetingAndExchange: [TimedEvent] =
    .greeting + .learnerSays(4000, 7000) + .characterSays(8500, 10_000)

  func testEveryGoalMetIsAnsweredWithAGoodbye() {
    let run = EndingRun(
      greetingAndExchange + .checked(11_500, goodbye: false, allMet: true)
        + .learnerSays(13_000, 15_000) + .characterSays(16_500, 18_000), talk: 120, until: 24_000)

    XCTAssertEqual(run.goodbyes, [])
    XCTAssertEqual(run.hangUp, .init(at: 21_000, reason: .done))
  }

  func testAMutualGoodbyeHangsUpWithoutACue() {
    let run = EndingRun(
      greetingAndExchange + .checked(13_000, goodbye: true), talk: 120, until: 20_000)

    XCTAssertEqual(run.goodbyes, [])
    XCTAssertEqual(run.hangUp, .init(at: 13_000, reason: .goodbye))
  }

  func testACheckedGoodbyeTheLearnerTalkedPastIsntTheEnd() {
    let run = EndingRun(
      greetingAndExchange + .learnerSays(12_000, 12_500) + .checked(13_000, goodbye: true),
      talk: 120, until: 20_000)

    XCTAssertNil(run.hangUp)
  }

  func testAMutualGoodbyeAfterTheTalkTimeSkipsTheCue() {
    let run = EndingRun(
      greetingAndExchange + .checked(13_000, goodbye: true), talk: 11, until: 25_000)

    XCTAssertEqual(run.goodbyes, [])
    XCTAssertEqual(run.hangUp, .init(at: 13_000, reason: .time))
  }

  func testAQuietLearnerIsToldToTakeTheirTimeCheckedOnOnceThenToldGoodbye() {
    let run = EndingRun(.greeting + .characterSays(29_000, 30_500), talk: 120, until: 60_000)

    XCTAssertFalse(run.ending.isQuietLong(at: 14_900))
    XCTAssertTrue(run.ending.isQuietLong(at: 15_000))
    XCTAssertEqual(run.checkIns, [28_000])
    XCTAssertEqual(run.goodbyes, [53_000])
  }

  func testNoCheckInOnceTheCallIsEnding() {
    XCTAssertEqual(EndingRun(.greeting, talk: 20, until: 40_000).checkIns, [])
  }

  func testNoCheckInWhileTheCharacterTakesLongToAnswer() {
    let slow: [TimedEvent] =
      .learnerSays(4000, 6000) + [
        .init(at: 7200, event: .turnStarted), .init(at: 40_000, event: .characterSpoke),
        .init(at: 41_000, event: .turnEnded),
      ]

    XCTAssertEqual(EndingRun(.greeting + slow, talk: 120, until: 60_000).checkIns, [])
  }

  func testACoughOrAKeystrokeStartsTheQuietAgain() {
    // The microphone goes quiet at 21.2 s.
    XCTAssertEqual(
      EndingRun(.greeting + .noise(20_000, 20_200), talk: 120, until: 60_000).checkIns, [46_250])
    XCTAssertEqual(
      EndingRun(.greeting + [.init(at: 20_000, event: .typing)], talk: 120, until: 60_000).checkIns,
      [45_000])
  }

  func testALearnerWhoAnsweredACheckInGetsAnotherOfTheirOwn() {
    let run = EndingRun(
      .greeting + .characterSays(29_000, 30_500) + .learnerSays(33_000, 34_000)
        + .characterSays(35_500, 37_000), talk: 120, until: 70_000)

    XCTAssertEqual(run.checkIns, [28_000, 62_000])
  }

  private func refusal(_ status: Int, _ code: String, _ details: String? = nil) -> VoiceRefusal {
    VoiceRefusal(
      status: status, code: code,
      details: details.flatMap {
        try? JSONDecoder().decode(OpenAPIValueContainer.self, from: Data($0.utf8))
      }, receivedAt: opens.addingTimeInterval(-3600))
  }

  private func reservation(_ status: Int, _ code: String, _ details: String? = nil)
    -> CallReservation
  {
    CallReservation(refusal: refusal(status, code, details))
  }

  private static let droppedTurns: [ConversationTurn] = [
    .init(speaker: .character, text: "Hi!"), .init(speaker: .learner, text: "Hello"),
    .init(speaker: .character, text: "How are you?"),
  ]

  /// Went live on connection-1, said `droppedTurns`, then lost its connection.
  private func droppedCall() async -> LiveCall {
    let transport = FakeTransport()
    let call = LiveCall(conversation: .fixture(), client: FakeServer().client(transport))

    await call.start()
    transport.onEvent?(.connected)
    transport.exchange(character: "Hi!")
    transport.exchange(learner: "Hello", character: "How are you?")
    transport.onLost?()

    return call
  }

  private func settle(until condition: () -> Bool) async {
    _ = try? await waitForTestCondition("The call state never arrived") { condition() }
  }
}

@MainActor
final class FakeTransport: LiveCallTransport {
  var onEvent: ((LiveCallEvent) -> Void)?
  var onLost: (() -> Void)?
  private(set) var offers = 0
  private(set) var sent: [String] = []
  private(set) var isMuted = false
  private(set) var isClosed = false
  private let holdsOffer: Bool
  private var offerWait: TestContinuation<Void>?

  /// `holdsOffer`: ICE gathering never finishes, and only closing ends the wait, as in WebRTC.
  init(holdsOffer: Bool = false) {
    self.holdsOffer = holdsOffer
  }

  var isWaitingForOffer: Bool {
    offerWait != nil
  }

  func makeOffer() async throws -> String {
    offers += 1

    if holdsOffer {
      try await withTestContinuation { offerWait = $0 }
    }

    return "offer"
  }

  func accept(_ answer: LiveCallAnswer) async throws {
    _ = try answer.makeWire()
  }

  func say(_ text: String) {
    sent.append(text)
  }

  func reply(_ text: String) {
    sent.append(text)
  }

  func lastReply(_ text: String) {
    sent.append(text)
  }

  func instruct(_ text: String) -> Bool {
    sent.append(text)
    return true
  }

  func setMuted(_ muted: Bool) {
    isMuted = muted
  }

  func hearsSpeech() async -> Bool {
    false
  }

  /// One turn of the character, which starts with the learner's words when it answers them.
  func exchange(learner: String? = nil, character: String) {
    onEvent?(.turnStarted)

    if let learner {
      onEvent?(.words(id: UUID().uuidString, speaker: .learner, order: 0, text: learner))
    }

    onEvent?(.words(id: UUID().uuidString, speaker: .character, order: 0, text: character))
    onEvent?(.turnEnded)
  }

  func close() {
    isClosed = true
    offerWait?.resume(throwing: CancellationError())
    offerWait = nil
  }
}

@MainActor
final class FakeServer {
  private var reservations: [CallReservation?]
  var microphone: Bool
  private let model: LiveCallAnswer._ProtocolPayload
  private let talkSeconds: Int
  private let continuesCall: Bool
  private(set) var connects = 0
  /// The transcript each check read.
  private(set) var checkedTurns: [[ConversationTurn]] = []
  private let holdsChecks: Bool
  private var pendingCheck: TestContinuation<ObjectiveCheck?>?
  private let holdsConnects: Bool
  private var pendingConnect: TestContinuation<Void>?
  private(set) var microphoneRequests = 0
  private(set) var redeemed: [String] = []
  /// The earlier turns each redeem sent.
  private(set) var redeemedTurns: [[ConversationTurn]] = []
  private(set) var ended: [String] = []

  init(
    reservations: [CallReservation?] = [], microphone: Bool = true, talkSeconds: Int = 120,
    continuesCall: Bool = false, holdsChecks: Bool = false, holdsConnects: Bool = false,
    takenBy model: LiveCallAnswer._ProtocolPayload = .geminiLive
  ) {
    self.model = model
    self.continuesCall = continuesCall
    self.holdsChecks = holdsChecks
    self.holdsConnects = holdsConnects
    self.reservations = reservations
    self.microphone = microphone
    self.talkSeconds = talkSeconds
  }

  /// `holdsChecks`: the check running answers now.
  func answerCheck(_ check: ObjectiveCheck) {
    pendingCheck?.resume(returning: check)
    pendingCheck = nil
  }

  var isHoldingConnect: Bool {
    pendingConnect != nil
  }

  /// `holdsConnects`: the reservation on its way answers now.
  func answerConnect() {
    pendingConnect?.resume()
    pendingConnect = nil
  }

  func client(_ transport: FakeTransport) -> LiveCallClient {
    LiveCallClient(
      connect: {
        self.connects += 1

        if self.holdsConnects {
          await withTestVoidContinuation { self.pendingConnect = $0 }
        }

        let next = self.reservations.isEmpty ? nil : self.reservations.removeFirst()
        return next
          ?? .ready(
            .fixture(
              connectionId: "connection-\(self.connects)", talkSeconds: self.talkSeconds,
              continuesCall: self.continuesCall))
      },
      redeem: { connectionId, _, turns in
        self.redeemed.append(connectionId)
        self.redeemedTurns.append(turns)
        return .init(_protocol: self.model, sdp: "answer")
      },
      end: { connectionId in
        self.ended.append(connectionId)
      },
      checkObjectives: { _, turns in
        self.checkedTurns.append(turns)

        guard self.holdsChecks else {
          return nil
        }

        let check = try? await withTestContinuation { self.pendingCheck = $0 }
        // As the app's cache does: a write whose task was cancelled has no answer.
        return Task.isCancelled ? nil : check
      },
      makeTransport: { transport },
      requestMicrophone: {
        self.microphoneRequests += 1
        return self.microphone
      })
  }
}

extension Components.Schemas.LanguageConversationSetup {
  static func fixture(
    connectionId: String, talkSeconds: Int = 120, continuesCall: Bool = false
  ) -> Self {
    .init(
      connectionId: connectionId, continuesCall: continuesCall,
      deadlineAt: .now.addingTimeInterval(165),
      script: .init(
        cues: .init(
          checkIn: "Ask if they're there.", goodbye: "Say goodbye.", lastReply: "Say goodbye next.",
          opening: "Greet them.", typedReply: "They typed: "),
        timing: .fixture, wrapUp: .twoMinutes),
      seconds: talkSeconds + 45, sessionUrl: "/sdp", talkSeconds: talkSeconds)
  }
}

extension LiveCallEnding.Timing {
  fileprivate static let fixture = Self(
    answerWaitMs: 8000, characterQuietMs: 1500, checkInMs: 25000, goodbyeQuietMs: 3000,
    goodbyeRetryMs: 8000, quietGoodbyeMs: 50000, quietHintMs: 12000)
}

extension LiveCallEnding.WrapUp {
  fileprivate static let oneMinute = Self(goodbyeMs: 8000, roundMs: 7000)
  fileprivate static let twoMinutes = Self(goodbyeMs: 8000, roundMs: 22_000)
  /// An exam's part keeps its whole time.
  fileprivate static let exam = Self(goodbyeMs: 8000)
}

extension LanguageConversation {
  fileprivate static func fixture(mock: Bool = false) -> Self {
    .init(
      character: .init(name: "Ana", place: "Toronto", role: "Landlord"),
      exam: nil, examTask: nil, goalId: nil,
      hints: ["Is it available?"], id: "conversation-1", kind: mock ? .speakingMock : .practice,
      level: .a2, locked: false,
      minutes: 2,
      objectives: mock
        ? [.init(description: "Ask if it's free", label: "Is it free?", met: false)] : nil,
      openingLine: "Hello, how can I help?", result: nil, runningMockId: nil,
      situation: "Renting a flat",
      status: .ready, targetLanguage: "en", title: "Renting", unit: nil)
  }
}

private struct TimedEvent {
  let at: Int
  let event: LiveCallEnding.Event

  /// The note reaches the model with what the learner says or sends next.
  var carriesNote: Bool {
    event == .sent || event == .speech(speaking: true)
  }
}

extension [TimedEvent] {
  fileprivate static let greeting = characterSays(1000, 3000)

  /// The character's turn: it starts thinking half a second before it speaks from `from` to `to`.
  fileprivate static func characterSays(_ from: Int, _ to: Int) -> Self {
    [.init(at: from - 500, event: .turnStarted)]
      + stride(from: from, to: to, by: 300).map { .init(at: $0, event: .characterSpoke) }
      + [.init(at: to, event: .turnEnded)]
  }

  /// Microphone samples every 100 ms, still "speaking" for the hangover.
  fileprivate static func noise(_ from: Int, _ to: Int) -> Self {
    stride(from: from, to: to + 1000, by: 100).map {
      .init(at: $0, event: .speech(speaking: true))
    } + [.init(at: to + 1000, event: .speech(speaking: false))]
  }

  /// The learner's words come back 1.3 s after they stop, inside the character's next turn.
  fileprivate static func learnerSays(_ from: Int, _ to: Int) -> Self {
    noise(from, to) + [.init(at: to + 1300, event: .learnerHeard)]
  }

  fileprivate static func learnerTypes(_ from: Int, _ to: Int) -> Self {
    stride(from: from, to: to, by: 500).map { .init(at: $0, event: .typing) }
  }

  /// Rounds from the greeting's end: 3 s to think, the answer, then the character for 5 s.
  fileprivate static func rounds(_ count: Int, of roundMs: Int) -> Self {
    (0..<count).flatMap { round -> Self in
      let from = 3000 + round * roundMs
      return learnerSays(from + 3000, from + roundMs - 7000)
        + characterSays(from + roundMs - 5000, from + roundMs)
    }
  }

  /// A check that read the transcript as it was at 10 s.
  fileprivate static func checked(_ at: Int, goodbye: Bool, allMet: Bool = false) -> Self {
    [.init(at: at, event: .checked(goodbye: goodbye, allMet: allMet, snapshotAt: 10_000))]
  }
}

/// The ending's rules over a timeline, with a tick every 250 ms.
private struct EndingRun {
  struct HangUp: Equatable {
    let at: Int
    let reason: LiveCallEnding.Reason?
  }

  private(set) var ending: LiveCallEnding
  private(set) var checkIns: [Int] = []
  private(set) var goodbyes: [Int] = []
  private(set) var hangUp: HangUp?
  private(set) var lastReplyAt: Int?
  private(set) var stoppedListeningAt: Int?

  init(
    _ events: [TimedEvent], talk: Int, hardStop: Int = 165,
    wrapUp: LiveCallEnding.WrapUp = .exam, until: Int
  ) {
    ending = LiveCallEnding(
      timing: .fixture, wrapUp: wrapUp, liveAt: 0, talkEndsAt: talk * 1000,
      hardStopAt: hardStop * 1000)

    let ticks = stride(from: 250, through: until, by: 250).map {
      TimedEvent(at: $0, event: .tick)
    }
    // Events of one moment keep their order, before its tick.
    let timeline = (events.filter { $0.at <= until } + ticks).enumerated().sorted {
      ($0.element.at, $0.offset) < ($1.element.at, $1.offset)
    }

    var isNoted = false

    for (_, timed) in timeline {
      if !isNoted, lastReplyAt != nil, timed.carriesNote {
        isNoted = true
        _ = ending.step(.lastReplyNext, at: timed.at)
      }

      for command in ending.step(timed.event, at: timed.at) {
        switch command {
        case .send(.checkIn): checkIns.append(timed.at)
        case .send(.goodbye): goodbyes.append(timed.at)
        case .lastReply: lastReplyAt = timed.at
        case .stopListening: stoppedListeningAt = timed.at
        case .hangUp(let reason): hangUp = .init(at: timed.at, reason: reason)
        }
      }
    }
  }
}
