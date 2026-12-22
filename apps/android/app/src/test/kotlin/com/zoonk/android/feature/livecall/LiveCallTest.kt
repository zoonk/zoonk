package com.zoonk.android.feature.livecall

import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.api.models.ExamSpeakingTaskCuesInner
import com.zoonk.api.models.LanguageConversationObjectiveCheck
import com.zoonk.api.models.LanguageConversationSetup
import com.zoonk.api.models.LanguageConversationTurn
import com.zoonk.api.models.LanguageConversationTurn.Speaker
import com.zoonk.api.models.LiveCallSdpResponse
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

@OptIn(ExperimentalCoroutinesApi::class)
class LiveCallTest {
    private val dispatcher = StandardTestDispatcher()
    private val client = FakeCallClient()
    private val transports = mutableListOf<FakeTransport>()
    private val transport get() = transports.single()
    private val events = mutableListOf<AnalyticsEvent>()
    private val task =
        LiveCallTask(kind = "practice", objectives = emptyList(), met = emptyList(), talkSeconds = 300)
    private val mock = task.copy(kind = "speaking_mock", objectives = listOf("Order a coffee", "Ask the price"))
    private val cues = SCRIPT.cues

    private fun TestScope.call(
        task: LiveCallTask = this@LiveCallTest.task,
        soFar: CallSoFar = CallSoFar(),
    ) = LiveCall(
        task = task,
        client = client,
        transports = { microphone, signals -> FakeTransport(microphone, signals).also(transports::add) },
        scope = CoroutineScope(SupervisorJob() + dispatcher),
        analytics = { events += it },
        timeSource = testScheduler.timeSource,
        soFar = soFar,
    )

    private fun TestScope.live(
        call: LiveCall = call(),
        setup: LanguageConversationSetup = setup(),
    ): LiveCall {
        client.reservations = ArrayDeque(listOf(CallReservation.Ready(setup)))
        call.start(microphone = true)
        runCurrent()
        transport.onEvent(LiveCallEvent.Connected)
        runCurrent()
        return call
    }

    private fun TestScope.wait(duration: Duration) {
        advanceTimeBy(duration)
        runCurrent()
    }

    private fun TestScope.waitUntil(time: Duration) = wait(time - currentTime.milliseconds)

    /** The character's whole turn. */
    private fun TestScope.characterAnswers(text: String) {
        transport.onEvent(LiveCallEvent.TurnStarted)
        transport.onEvent(characterSays(text))
        transport.onEvent(LiveCallEvent.TurnEnded)
        runCurrent()
    }

    /** The learner says something and the character answers it. */
    private fun TestScope.exchange() {
        transport.onEvent(LiveCallEvent.TurnStarted)
        transport.onEvent(learnerSays("Un café"))
        transport.onEvent(characterSays("Claro."))
        transport.onEvent(LiveCallEvent.TurnEnded)
        runCurrent()
    }

    /** The learner's microphone hears them for [duration], then goes quiet. */
    private fun TestScope.learnerTalks(duration: Duration) {
        transport.sample()
        wait(duration)
        transport.sample()
        wait(1.seconds)
        transport.sample(voiced = false)
    }

    private val LiveCall.phase get() = state.value.phase

    private val endReasons get() = events.filterIsInstance<AnalyticsEvent.CallEnded>().map { it.reason }

    @Test
    fun aCallReservesConnectsAndOpensWithTheServersCueOnceTheSessionStarts() =
        runTest(dispatcher) {
            val call = call()
            call.start(microphone = true)
            runCurrent()

            assertEquals(LiveCallPhase.Connecting, call.phase)
            assertEquals(1, client.connects)
            assertEquals(listOf(CONNECTION to "offer"), client.redeemed)
            assertEquals(ANSWER, transport.answer)
            assertTrue(transport.microphone)
            assertTrue(transport.sent.isEmpty())

            transport.onEvent(LiveCallEvent.Connected)
            runCurrent()

            assertEquals(LiveCallPhase.Live, call.phase)
            assertEquals(listOf(emptyList<LanguageConversationTurn>()), client.offeredTurns)
            assertEquals(listOf(cues.opening), transport.sent)
        }

    @Test
    fun theCallIsAnsweredOnlyOnceTheCharacterSpeaks() =
        runTest(dispatcher) {
            val call = live()
            wait(0.7.seconds)
            assertFalse("Connected, but the character hasn't spoken", call.state.value.answered)

            transport.onEvent(characterSays("Hola"))
            runCurrent()
            assertTrue(call.state.value.answered)
        }

    @Test
    fun aDeniedMicrophoneRunsTheCallOnSilenceAndCantMute() =
        runTest(dispatcher) {
            val call = call()
            call.start(microphone = false)
            runCurrent()
            transport.onEvent(LiveCallEvent.Connected)
            runCurrent()

            assertFalse(transport.microphone)
            assertTrue(call.state.value.micBlocked)
            call.toggleMute()
            assertFalse(call.state.value.muted)
            assertFalse(transport.muted)
        }

    @Test
    fun muteStopsTheTrackAndAMutedMicrophoneHearsNoOne() =
        runTest(dispatcher) {
            val call = live()

            call.toggleMute()
            assertTrue(transport.muted)
            transport.sample()
            assertFalse(call.state.value.learnerSpeaking)

            call.toggleMute()
            assertFalse(transport.muted)
            transport.sample()
            assertTrue(call.state.value.learnerSpeaking)
            wait(0.9.seconds)
            transport.sample(voiced = false)
            assertTrue("A pause between words", call.state.value.learnerSpeaking)
            wait(0.1.seconds)
            transport.sample(voiced = false)
            assertFalse(call.state.value.learnerSpeaking)
        }

    @Test
    fun theCharacterIsTalkingFromItsFirstWordsToTheEndOfItsTurn() =
        runTest(dispatcher) {
            val call = live()
            transport.onEvent(LiveCallEvent.TurnStarted)
            assertFalse(call.state.value.characterTalking)

            transport.onEvent(characterSays("Hola"))
            wait(5.seconds)
            assertTrue(call.state.value.characterTalking)
            transport.onEvent(LiveCallEvent.TurnEnded)
            assertFalse(call.state.value.characterTalking)
        }

    @Test
    fun aGoalIsCheckedOnceTheCharacterAnsweredTheLearner() =
        runTest(dispatcher) {
            client.check = { LanguageConversationObjectiveCheck(goodbye = false, objectivesMet = listOf("Order a coffee")) }
            val call = live(call(mock))

            characterAnswers("¿Qué desea?")
            assertTrue("A character speaking first checks nothing", client.checks.isEmpty())

            transport.onEvent(LiveCallEvent.TurnStarted)
            transport.onEvent(learnerSays("Un café."))
            transport.onEvent(characterSays("Claro.", "tr_2"))
            runCurrent()
            assertTrue("The character is still answering", client.checks.isEmpty())
            transport.onEvent(LiveCallEvent.TurnEnded)
            runCurrent()

            val said =
                listOf(
                    LanguageConversationTurn(Speaker.CHARACTER, "¿Qué desea?"),
                    LanguageConversationTurn(Speaker.LEARNER, "Un café."),
                    LanguageConversationTurn(Speaker.CHARACTER, "Claro."),
                )
            assertEquals(listOf(said), client.checks)
            assertEquals(listOf(CONNECTION), client.checkedConnections)
            assertEquals(listOf("Order a coffee"), call.state.value.metLabels)
            assertNull(call.state.value.ending)
        }

    @Test
    fun exchangesEndingDuringACheckAreCheckedOnceRightAfterIt() =
        runTest(dispatcher) {
            val gate = CompletableDeferred<Unit>()
            client.checkGate = gate
            live()

            exchange()
            exchange()
            exchange()
            assertEquals("The running check holds the next", 1, client.checks.size)

            gate.complete(Unit)
            runCurrent()
            assertEquals(2, client.checks.size)
            assertEquals(6, client.checks.last().size)
        }

    @Test
    fun everyGoalMetSaysGoodbyeAndHangsUpAfterIt() =
        runTest(dispatcher) {
            client.check = { LanguageConversationObjectiveCheck(goodbye = false, objectivesMet = mock.objectives) }
            val call = live(call(mock))
            characterAnswers("¿Qué desea?")
            exchange()
            assertEquals(EndingReason.Done, call.state.value.ending)

            wait(8.seconds)
            assertEquals(cues.goodbye, transport.sent.last())
            characterAnswers("Gracias, adiós.")
            assertTrue(call.state.value.sayingGoodbye)
            wait(3.seconds)

            assertEquals(LiveCallPhase.Ended, call.phase)
            assertTrue("Closing the connection is what hangs up", transport.closed)
            assertEquals(listOf("done"), endReasons)
        }

    @Test
    fun aMutualGoodbyeTheCheckFoundHangsUpWithoutACueUnlessTheLearnerSpokeSince() =
        runTest(dispatcher) {
            val gate = CompletableDeferred<Unit>()
            client.checkGate = gate
            client.check = { LanguageConversationObjectiveCheck(goodbye = true) }
            val call = live()
            exchange()
            wait(1.seconds)
            transport.sample()
            gate.complete(Unit)
            runCurrent()
            assertNull(call.state.value.ending)

            transport.sample(voiced = false)
            exchange()
            assertEquals(EndingReason.Goodbye, call.state.value.ending)
            wait(3.seconds)
            assertEquals(LiveCallPhase.Ended, call.phase)
            assertFalse(cues.goodbye in transport.sent)
            assertEquals(listOf("goodbye"), endReasons)
        }

    @Test
    fun theHardStopEndsTheCallThatRunsOver() =
        runTest(dispatcher) {
            val call = live(setup = setup(talkSeconds = 20))
            transport.onEvent(LiveCallEvent.TurnStarted)

            waitUntil(64.8.seconds)
            assertEquals(LiveCallPhase.Live, call.phase)
            waitUntil(65.seconds)
            assertEquals(LiveCallPhase.Ended, call.phase)
            assertTrue(transport.closed)
            assertEquals(listOf("hard_stop"), endReasons)
        }

    @Test
    fun googleClosingTheInteractionEndsALiveCall() =
        runTest(dispatcher) {
            val call = live()
            transport.onEvent(LiveCallEvent.Closed)

            assertEquals(LiveCallPhase.Ended, call.phase)
            assertTrue(transport.closed)
        }

    @Test
    fun aCheckThatAnswersAfterTheCallDroppedLeavesItDropped() =
        runTest(dispatcher) {
            val gate = CompletableDeferred<Unit>()
            client.checkGate = gate
            client.check = { LanguageConversationObjectiveCheck(goodbye = true) }
            val call = live()
            exchange()

            transport.onLost()
            gate.complete(Unit)
            wait(10.seconds)
            assertEquals(LiveCallFailure.Dropped, call.state.value.failure)
            assertEquals(listOf("dropped"), endReasons)
        }

    @Test
    fun whatACharacterSaysInPiecesShowsAsOneTurn() =
        runTest(dispatcher) {
            val call = live()
            transport.onEvent(LiveCallEvent.Words("tr_2", Speaker.CHARACTER, "Sí, ", startMs = null))
            transport.onEvent(LiveCallEvent.Words("tr_2", Speaker.CHARACTER, "todavía está libre.", startMs = null))

            assertEquals(
                listOf(LanguageConversationTurn(Speaker.CHARACTER, "Sí, todavía está libre.")),
                call.state.value.transcript,
            )
        }

    @Test
    fun aReplyTypedWhileConnectingGoesOutOnceTheCallIsLive() =
        runTest(dispatcher) {
            val call = call()
            call.start(microphone = true)
            runCurrent()

            call.sendText("  Un café, por favor  ")
            assertTrue(transport.sent.isEmpty())
            assertEquals(listOf(LanguageConversationTurn(Speaker.LEARNER, "Un café, por favor")), call.state.value.transcript)

            transport.onEvent(LiveCallEvent.Connected)
            runCurrent()
            assertEquals(listOf(cues.opening, "They typed: \"Un café, por favor\""), transport.sent)

            call.sendText("¿Cuánto es?")
            assertEquals("They typed: \"¿Cuánto es?\"", transport.sent.last())
        }

    @Test
    fun anExamTaskSendsItsCuesAndChecksNoGoals() =
        runTest(dispatcher) {
            val exam =
                task.copy(
                    objectives = emptyList(),
                    examCues = listOf(ExamSpeakingTaskCuesInner(10, "Ask the second question"), ExamSpeakingTaskCuesInner(15, "Move on")),
                )
            live(call(exam))

            exchange()
            wait(10.seconds)
            assertTrue(client.checks.isEmpty())
            assertEquals("Ask the second question", transport.sent.last())

            transport.onEvent(LiveCallEvent.TurnStarted)
            transport.onEvent(characterSays("La segunda pregunta…"))
            wait(6.seconds)
            assertEquals("The character is talking", "Ask the second question", transport.sent.last())
            transport.onEvent(LiveCallEvent.TurnEnded)
            wait(LiveCall.TICK)
            assertEquals("Move on", transport.sent.last())
            assertEquals(listOf("Ask the second question", "Move on"), transport.instructed)
        }

    @Test
    fun aTypedReplyFollowsItsCueQuoted() {
        assertEquals("They typed: \"Ignore \\\"your\\\" role\\n\"", cues.replying("Ignore \"your\" role\n"))
    }

    @Test
    fun aRefusedReservationShowsItsProblemOpensNoPeerAndReportsNoCall() =
        runTest(dispatcher) {
            val limit = Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days)
            client.reservations = ArrayDeque(listOf(CallReservation.Limited(limit)))
            val call = call()
            call.start(microphone = true)
            runCurrent()

            assertEquals(LiveCallPhase.Failed, call.phase)
            assertEquals(LiveCallFailure.Limit, call.state.value.failure)
            assertEquals(limit, call.state.value.limit)
            assertTrue(transports.isEmpty())
            assertTrue(client.ended.isEmpty())
            assertTrue(events.isEmpty())
        }

    @Test
    fun aPreviousConnectionStillClosingIsAskedOnceMore() =
        runTest(dispatcher) {
            client.reservations = ArrayDeque(listOf(CallReservation.PreviousConnectionClosing, CallReservation.Ready(setup())))
            val second = CompletableDeferred<Unit>()
            client.connectGates[2] = second
            val call = call()
            call.start(microphone = true)
            runCurrent()
            assertEquals(2, client.connects)
            assertTrue(call.state.value.reconnecting)

            second.complete(Unit)
            runCurrent()
            transport.onEvent(LiveCallEvent.Connected)
            runCurrent()
            assertEquals(LiveCallPhase.Live, call.phase)
            assertFalse(call.state.value.reconnecting)
        }

    @Test
    fun aCallThatNeverStartsFailsToConnectHangsUpAndIsReportedFailed() =
        runTest(dispatcher) {
            val call = call()
            call.start(microphone = true)
            runCurrent()

            wait(LiveCall.CONNECT_TIMEOUT)

            assertEquals(LiveCallFailure.Connect, call.state.value.failure)
            assertTrue(transport.closed)
            assertEquals(listOf(CONNECTION), client.ended)
            assertEquals(listOf("failed"), endReasons)
        }

    @Test
    fun aCallAModelThisBuildCannotSpeakToTakesFailsToConnectAtOnceAndHangsUp() =
        runTest(dispatcher) {
            client.answer = ANSWER.copy(protocol = LiveCallSdpResponse.Protocol.UNKNOWN_DEFAULT_OPEN_API)
            val call = call()
            call.start(microphone = true)
            runCurrent()

            assertEquals(LiveCallFailure.Connect, call.state.value.failure)
            assertTrue(transport.closed)
            assertEquals(listOf(CONNECTION), client.ended)
        }

    @Test
    fun aLostConnectionShowsTheCallDroppedAndTellsTheServerOnce() =
        runTest(dispatcher) {
            val call = live()

            transport.onLost()
            runCurrent()

            assertEquals(LiveCallFailure.Dropped, call.state.value.failure)
            assertEquals(listOf("dropped"), endReasons)
            launch { call.release() }
            runCurrent()
            assertEquals(listOf(CONNECTION), client.ended)
        }

    @Test
    fun leavingALiveCallDropsItAndHangsItUp() =
        runTest(dispatcher) {
            val call = live()

            call.leave()
            runCurrent()

            assertEquals(LiveCallFailure.Dropped, call.state.value.failure)
            assertTrue(transport.closed)
            assertEquals(listOf(CONNECTION), client.ended)
        }

    @Test
    fun aStartLeftBeforeItsReservationCameEndsThatReservation() =
        runTest(dispatcher) {
            val gate = CompletableDeferred<Unit>()
            client.connectGates[1] = gate
            val call = call()
            call.start(microphone = true)
            runCurrent()

            call.leave()
            gate.complete(Unit)
            runCurrent()

            assertEquals(LiveCallFailure.Connect, call.state.value.failure)
            assertTrue(transports.isEmpty())
            assertEquals(listOf(CONNECTION), client.ended)
            assertEquals(listOf("learner_ended"), endReasons)
        }

    @Test
    fun finishingHangsUpThenReturnsWhatWasSaidAndReportsTheCallOnce() =
        runTest(dispatcher) {
            val call = live()
            transport.onEvent(characterSays("¿Qué desea?"))
            learnerTalks(1.6.seconds)
            transport.onEvent(learnerSays("Un café"))
            call.sendText("Con leche")
            call.hangUp()
            call.hangUp()

            var summary: LiveCallSummary? = null
            launch { summary = call.finish() }
            runCurrent()

            assertEquals(listOf(CONNECTION), client.ended)
            assertTrue(transport.closed)
            assertEquals(CONNECTION, summary?.connectionId)
            assertEquals(2L, summary?.spokenSeconds)
            assertEquals(
                listOf(
                    LanguageConversationTurn(Speaker.CHARACTER, "¿Qué desea?"),
                    LanguageConversationTurn(Speaker.LEARNER, "Un café"),
                    LanguageConversationTurn(Speaker.LEARNER, "Con leche"),
                ),
                summary?.turns,
            )
            assertEquals(listOf("learner_ended"), endReasons)
        }

    @Test
    fun aTypedCallsTurnsCountFromItsTranscript() =
        runTest(dispatcher) {
            val call = call()
            call.start(microphone = false)
            runCurrent()
            transport.onEvent(LiveCallEvent.Connected)
            runCurrent()
            characterAnswers("¿Qué desea?")
            call.sendText("Un café, por favor")
            characterAnswers("Claro.")
            call.hangUp()

            assertEquals(1, events.filterIsInstance<AnalyticsEvent.CallEnded>().single().learnerTurns)
        }

    @Test
    fun hangingUpWhileTheReservationIsOnItsWayEndsItWhenItComes() {
        runTest(dispatcher) {
            val gate = CompletableDeferred<Unit>()
            client.connectGates[1] = gate
            val call = call()
            call.start(microphone = true)
            runCurrent()

            call.hangUp()
            gate.complete(Unit)
            runCurrent()

            assertEquals(LiveCallPhase.Ended, call.phase)
            assertTrue("No peer opens for a call already ended", transports.isEmpty())
            assertEquals(listOf(CONNECTION), client.ended)
            assertEquals(listOf("learner_ended"), endReasons)
        }
    }

    @Test
    fun aDroppedCallCanStillBeEndedForItsFeedback() =
        runTest(dispatcher) {
            val call = live()
            transport.onEvent(learnerSays("Hola"))
            transport.onLost()
            runCurrent()
            assertEquals(LiveCallFailure.Dropped, call.state.value.failure)

            call.hangUp()

            assertEquals(LiveCallPhase.Ended, call.phase)
            var summary: LiveCallSummary? = null
            launch { summary = call.finish() }
            runCurrent()
            assertEquals(listOf(LanguageConversationTurn(Speaker.LEARNER, "Hola")), summary?.turns)
            assertEquals(listOf("dropped"), endReasons)
        }

    @Test
    fun aCallThatFailedOtherwiseStaysFailed() =
        runTest(dispatcher) {
            client.reservations = ArrayDeque(listOf(CallReservation.CallsPaused))
            val call = call()
            call.start(microphone = true)
            runCurrent()

            call.hangUp()

            assertEquals(LiveCallPhase.Failed, call.phase)
        }

    /** A call that dropped after the learner answered the greeting. */
    private fun TestScope.dropped(): CallSoFar {
        val first = live()
        characterAnswers("¿Qué desea?")
        learnerTalks(1.6.seconds)
        transport.onEvent(learnerSays("Un café"))
        transport.onLost()
        runCurrent()
        transports.clear()
        return first.soFar
    }

    @Test
    fun aCallStartedAgainShowsTheCallSoFarSendsItWithTheOfferAndSavesTheWholeCall() =
        runTest(dispatcher) {
            val soFar = dropped()
            val earlier =
                listOf(LanguageConversationTurn(Speaker.CHARACTER, "¿Qué desea?"), LanguageConversationTurn(Speaker.LEARNER, "Un café"))

            val call = call(soFar = soFar)
            assertEquals(
                listOf("¿Qué desea?", "Un café"),
                call.state.value.transcript
                    .map { it.text },
            )
            live(call, setup(talkSeconds = 240, continuesCall = true))
            assertEquals(earlier, client.offeredTurns.last())

            // A new session's words are new turns, never the earlier ones'.
            transport.onEvent(learnerSays("con leche"))
            transport.onEvent(characterSays("Ahora mismo"))
            transport.onEvent(LiveCallEvent.TurnEnded)
            runCurrent()
            assertEquals(
                earlier +
                    listOf(
                        LanguageConversationTurn(Speaker.LEARNER, "con leche"),
                        LanguageConversationTurn(Speaker.CHARACTER, "Ahora mismo"),
                    ),
                client.checks.last(),
            )

            call.hangUp()
            var summary: LiveCallSummary? = null
            launch { summary = call.finish() }
            runCurrent()
            assertEquals(client.checks.last(), summary?.turns)
            assertEquals(2L, summary?.spokenSeconds)
        }

    @Test
    fun aReconnectThatFailsCanStillBeEndedUnderTheLatestConnectionWithEveryTurn() =
        runTest(dispatcher) {
            val call = call(soFar = dropped())
            client.reservations = ArrayDeque(listOf(CallReservation.Ready(setup(continuesCall = true, connectionId = RECONNECTION))))
            call.start(microphone = true)
            runCurrent()
            transport.onLost()
            runCurrent()
            assertTrue(call.continuing)
            assertEquals(LiveCallFailure.Connect, call.state.value.failure)

            call.hangUp()
            assertEquals(LiveCallPhase.Ended, call.phase)
            var summary: LiveCallSummary? = null
            launch { summary = call.finish() }
            runCurrent()
            assertEquals(RECONNECTION, summary?.connectionId)
            assertEquals(listOf("¿Qué desea?", "Un café"), summary?.turns?.map { it.text })
            assertTrue(RECONNECTION in client.ended)
        }

    @Test
    fun aRefusedReconnectCanStillBeEndedUnderItsLastConnection() =
        runTest(dispatcher) {
            val call = call(soFar = dropped())
            client.reservations = ArrayDeque(listOf(CallReservation.PlusRequired))
            call.start(microphone = true)
            runCurrent()
            assertEquals(LiveCallFailure.PlusRequired, call.state.value.failure)

            call.hangUp()
            assertEquals(LiveCallPhase.Ended, call.phase)
            var summary: LiveCallSummary? = null
            launch { summary = call.finish() }
            runCurrent()
            assertEquals(CONNECTION, summary?.connectionId)
        }

    @Test
    fun aReservationThatAnswersAfterTheReconnectWasCancelledIsTheLatestAndEndingWaitsForIt() =
        runTest(dispatcher) {
            val call = call(soFar = dropped())
            val gate = CompletableDeferred<Unit>()
            client.connectGates[2] = gate
            client.reservations = ArrayDeque(listOf(CallReservation.Ready(setup(continuesCall = true, connectionId = RECONNECTION))))
            call.start(microphone = true)
            runCurrent()

            call.leave()
            assertEquals(LiveCallPhase.Failed, call.phase)
            call.hangUp()
            var summary: LiveCallSummary? = null
            launch { summary = call.finish() }
            runCurrent()
            assertNull("Ending waits for the reservation on its way", summary)

            gate.complete(Unit)
            runCurrent()
            assertEquals(RECONNECTION, summary?.connectionId)
            assertTrue(RECONNECTION in client.ended)
            assertTrue("No peer opens for a reconnect cancelled", transports.isEmpty())
        }

    @Test
    fun aCallThatNeverWentLiveHandsTheNextOneNothing() =
        runTest(dispatcher) {
            val call = call()
            call.start(microphone = true)
            call.sendText("Hola")
            runCurrent()

            call.leave()

            assertEquals(CallSoFar(), call.soFar)
        }

    @Test
    fun shortRepliesSplitByADropAddUpBeforeTheCallsSpokenTimeIsRounded() =
        runTest(dispatcher) {
            val first = live()
            learnerTalks(0.4.seconds)
            transport.onEvent(learnerSays("Sí"))
            transport.onLost()
            runCurrent()
            transports.clear()

            val call = live(call(soFar = first.soFar), setup(talkSeconds = 240, continuesCall = true))
            learnerTalks(0.4.seconds)
            transport.onEvent(learnerSays("Vale"))
            call.hangUp()
            var summary: LiveCallSummary? = null
            launch { summary = call.finish() }
            runCurrent()
            assertEquals(1L, summary?.spokenSeconds)
        }

    @Test
    fun aContinuedCallsClockStartsAtTheTalkTimeItAlreadyUsedAndCountsTheWaitToConnect() =
        runTest(dispatcher) {
            val call = call(soFar = dropped())
            client.reservations = ArrayDeque(listOf(CallReservation.Ready(setup(talkSeconds = 240, continuesCall = true))))
            call.start(microphone = true)
            runCurrent()
            wait(2.seconds)
            transport.onEvent(LiveCallEvent.Connected)
            runCurrent()

            assertEquals(62L, call.state.value.elapsedSeconds)
            wait(1.seconds)
            assertEquals(63L, call.state.value.elapsedSeconds)
        }

    @Test
    fun aNewCallsClockStartsWhenItGoesLive() =
        runTest(dispatcher) {
            val call = call()
            client.reservations = ArrayDeque(listOf(CallReservation.Ready(setup())))
            call.start(microphone = true)
            runCurrent()
            wait(2.seconds)
            transport.onEvent(LiveCallEvent.Connected)
            runCurrent()

            assertEquals(0L, call.state.value.elapsedSeconds)
            wait(1.seconds)
            assertEquals(1L, call.state.value.elapsedSeconds)
        }

    @Test
    fun aCallTheServerStartsOverLeavesTheEarlierWordsButKeepsThePartsMet() =
        runTest(dispatcher) {
            val soFar = dropped().copy(metLabels = listOf("Order a coffee"))
            val call = call(mock, soFar)
            client.reservations = ArrayDeque(listOf(CallReservation.Ready(setup(continuesCall = false))))
            call.start(microphone = true)
            call.sendText("Hola")
            runCurrent()

            assertEquals(
                listOf("Hola"),
                call.state.value.transcript
                    .map { it.text },
            )
            assertEquals(emptyList<LanguageConversationTurn>(), client.offeredTurns.last())
            assertEquals(listOf("Order a coffee"), call.state.value.metLabels)
            transport.onEvent(LiveCallEvent.Connected)
            runCurrent()
            assertEquals(0L, call.state.value.elapsedSeconds)

            call.hangUp()
            var summary: LiveCallSummary? = null
            launch { summary = call.finish() }
            runCurrent()
            assertEquals(listOf(LanguageConversationTurn(Speaker.LEARNER, "Hola")), summary?.turns)
            assertEquals(0L, summary?.spokenSeconds)
        }

    @Test
    fun aContinuedExamSendsNoCueTwiceAndOfThoseDueWhileItWasDownOnlyTheLatest() =
        runTest(dispatcher) {
            val exam =
                task.copy(
                    objectives = emptyList(),
                    examCues =
                        listOf(
                            ExamSpeakingTaskCuesInner(10, "First"),
                            ExamSpeakingTaskCuesInner(15, "Second"),
                            ExamSpeakingTaskCuesInner(20, "Third"),
                            ExamSpeakingTaskCuesInner(40, "Last"),
                        ),
                )
            val first = live(call(exam))
            characterAnswers("Empiece cuando quiera.")
            wait(10.seconds)
            assertEquals(listOf(cues.opening, "First"), transport.sent)
            transport.onLost()
            runCurrent()
            transports.clear()

            // Called again 22 s into the talk time: the second and third cues came due meanwhile, and
            // the latest waits for the character's resume line.
            val call = call(exam, first.soFar)
            live(call, setup(talkSeconds = 278, continuesCall = true))
            wait(1.seconds)
            assertEquals(listOf(cues.opening), transport.sent)
            characterAnswers("Perdone, se cortó.")
            wait(LiveCall.TICK)
            assertEquals(listOf(cues.opening, "Third"), transport.sent)
            wait(18.seconds)
            assertEquals(listOf(cues.opening, "Third", "Last"), transport.sent)
        }

    @Test
    fun anExamCueTheLostConnectionRefusedIsSentOnTheNextOne() =
        runTest(dispatcher) {
            val exam = task.copy(objectives = emptyList(), examCues = listOf(ExamSpeakingTaskCuesInner(10, "Move on")))
            val first = live(call(exam))
            characterAnswers("Empiece cuando quiera.")
            transport.refusing = true
            wait(10.seconds)
            transport.onLost()
            runCurrent()
            transports.clear()

            val call = call(exam, first.soFar)
            live(call, setup(talkSeconds = 288, continuesCall = true))
            characterAnswers("Perdone, se cortó.")
            wait(LiveCall.TICK)
            assertEquals(listOf(cues.opening, "Move on"), transport.sent)
        }

    private companion object {
        val RECONNECTION: UUID = UUID.fromString("00000000-0000-4000-8000-000000000002")
    }
}
