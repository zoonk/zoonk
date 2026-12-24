package com.zoonk.android.feature.livecall

import com.zoonk.android.data.EventTracker
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.models.ExamSpeakingTaskCuesInner
import com.zoonk.api.models.LanguageConversationSetup
import com.zoonk.api.models.LanguageConversationTurn
import com.zoonk.api.models.LanguageConversationTurn.Speaker
import com.zoonk.api.models.LiveCallCues
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import java.util.UUID
import kotlin.coroutines.cancellation.CancellationException
import kotlin.math.roundToLong
import kotlin.time.ComparableTimeMark
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeSource

/**
 * What the call is about: [examCues] is non-null for an exam task, whose one goal is the task itself,
 * graded when the call ends. [kind] is the conversation's kind as analytics names it, and
 * [talkSeconds] the whole call's talk time, its minutes.
 */
data class LiveCallTask(
    val kind: String,
    val objectives: List<String>,
    val met: List<String>,
    val talkSeconds: Long,
    val examCues: List<ExamSpeakingTaskCuesInner>? = null,
)

/**
 * What the call's earlier connections left, which calling again continues: its [turns] are shown
 * at once and never take a later connection's words, and [spokenMs] adds each connection's speech
 * once, rounded only for the saved call. [connectionId] is what completion must name, the latest
 * connection the screen saw once one went live: until then there's no call to save.
 */
data class CallSoFar(
    val connectionId: UUID? = null,
    val turns: List<TranscriptTurn> = emptyList(),
    val spokenMs: Long = 0,
    val metLabels: List<String> = emptyList(),
    val examCuesSent: Int = 0,
)

enum class LiveCallPhase { Idle, Connecting, Live, Ended, Failed }

enum class LiveCallFailure { CallInProgress, CallsPaused, Connect, Dropped, Ended, Limit, PlusRequired }

data class LiveCallState(
    val phase: LiveCallPhase = LiveCallPhase.Idle,
    val failure: LiveCallFailure? = null,
    val limit: Limit.Reached? = null,
    /** Words as they came, which only [transcript] joins into what was said. */
    internal val turns: List<TranscriptTurn> = emptyList(),
    val metLabels: List<String> = emptyList(),
    val muted: Boolean = false,
    val micBlocked: Boolean = false,
    val reconnecting: Boolean = false,
    val characterTalking: Boolean = false,
    val learnerSpeaking: Boolean = false,
    /** Whether the learner has said anything out loud yet. */
    val learnerSpoke: Boolean = false,
    /** The character has said its first words: the learner was told it answers first, so until then the call is still ringing. */
    val answered: Boolean = false,
    /** How far into its talk time the call is, its earlier connections included. */
    val elapsedSeconds: Long = 0,
    val ending: EndingReason? = null,
    val sayingGoodbye: Boolean = false,
    /** Nobody has made a sound for long enough to tell the learner there's no rush. */
    val quietHint: Boolean = false,
) {
    val isOpen get() = phase == LiveCallPhase.Connecting || phase == LiveCallPhase.Live

    /** What each side said, the same on screen, in the checks and in the save. */
    val transcript: List<LanguageConversationTurn> by lazy { turns.conversationTurns }
}

/** What a finished call saves. */
data class LiveCallSummary(
    val connectionId: UUID,
    val spokenSeconds: Long,
    val turns: List<LanguageConversationTurn>,
)

/**
 * Mirrors main's `useLiveCall`. The microphone is asked for before [start], so the permission
 * prompt never takes time from the call. Closing the connection ends the call for the model, and the
 * server, told of it, settles it. [scope] is the app's, so a call left mid-request still ends;
 * [leave] stops everything else it runs. It continues [soFar] when the server says this connection
 * continues the call, and starts over otherwise. Whatever stops a dropped call's reconnect before it
 * goes live leaves the call dropped, to end and save.
 */
class LiveCall(
    private val task: LiveCallTask,
    private val client: LiveCallClient,
    private val transports: LiveCallTransports,
    private val scope: CoroutineScope,
    private val analytics: EventTracker = EventTracker {},
    private val timeSource: TimeSource.WithComparableMarks = TimeSource.Monotonic,
    soFar: CallSoFar = CallSoFar(),
) {
    private var earlier = soFar
    private val mutableState =
        MutableStateFlow(LiveCallState(turns = soFar.turns, metLabels = (task.met + soFar.metLabels).distinct()))
    val state: StateFlow<LiveCallState> = mutableState.asStateFlow()

    private val phase get() = mutableState.value.phase
    private var transport: LiveCallTransport? = null
    private var connectionId: UUID? = null
    private var attempt = 0
    private var ended = false

    /** The setup's answer arriving: its times count from then, since the device's clock can be off. */
    private var answeredAt: ComparableTimeMark? = null
    private var setup: LanguageConversationSetup? = null
    private var ending: LiveCallEnding? = null
    private var gaps = ReplyGaps()
    private var reported = false
    private val waitingReplies = mutableListOf<String>()
    private val timers = mutableListOf<Job>()
    private var examCuesSent = soFar.examCuesSent

    private var liveAt: Long? = null
    private var wentLive = false
    private var reserving: Job? = null

    /** A new call's clock starts when it goes live; a continued one's counts the talk time the server says it already used. */
    private var clockZeroAt: Long? = null
    private var voicedAt: Long? = null
    private var spoken = SpokenTime()

    /** Whether the learner said something no check read yet, and whether the character answered it. */
    private var unread = false
    private var checkWaiting = false
    private var checking = false

    /** Without [microphone] the call runs on typed replies. Starting again cancels a start still on its way. */
    fun start(microphone: Boolean) {
        attempt += 1
        val mine = attempt
        mutableState.update {
            it.copy(phase = LiveCallPhase.Connecting, failure = null, limit = null, micBlocked = !microphone, reconnecting = continuing)
        }
        val reservation = scope.async { reserve { attempt == mine } }
        reserving = reservation
        scope.launch { connect(mine, microphone, reservation.await()) }
    }

    /** Waits for a reservation still on its way, so [soFar] names the call's latest connection. */
    suspend fun settle() {
        reserving?.join()
    }

    /** It continues a dropped call, which it leaves dropped if it doesn't go live. */
    val continuing get() = earlier.connectionId != null

    private val savedConnection get() = if (wentLive || continuing) connectionId ?: earlier.connectionId else null

    val hasCallToSave get() = savedConnection != null

    /** The learner ending the call; a dropped call ends this way too, so what was said still gets its feedback. */
    fun hangUp() = end(CallEnd.LearnerEnded)

    /** A call still going shows as dropped; one still calling was the learner's to cancel. */
    fun leave() {
        attempt += 1
        when (phase) {
            LiveCallPhase.Connecting -> {
                report(CallEnd.LearnerEnded)
                fail(LiveCallFailure.Connect)
            }

            LiveCallPhase.Live -> {
                fail(LiveCallFailure.Dropped)
            }

            else -> {
                scope.launch { release() }
            }
        }
    }

    /** While the call connects, a typed reply waits. */
    fun sendText(text: String) {
        val trimmed = text.trim()
        if (trimmed.isEmpty() || !mutableState.value.isOpen) return
        mutableState.update { it.copy(turns = it.turns.addingTypedReply(trimmed)) }
        unread = true
        val cues = setup?.script?.cues
        if (phase == LiveCallPhase.Live && cues != null) {
            // First, so a reply too late for another question goes with the note that says so.
            now()?.let { dispatch(CallEndingEvent.Sent(it)) }
            transport?.reply(cues.replying(trimmed))
            gaps.cueSent()
        } else {
            waitingReplies += trimmed
        }
    }

    /** A reply being typed holds the goodbye until it's sent. */
    fun typed() {
        now()?.let { dispatch(CallEndingEvent.Typing(it)) }
    }

    /**
     * What a call started again on this screen continues, nothing until one of its connections went
     * live.
     */
    val soFar: CallSoFar
        get() {
            val id = savedConnection ?: return CallSoFar()
            val current = mutableState.value
            return CallSoFar(
                connectionId = id,
                turns = current.turns.carriedOver,
                spokenMs = earlier.spokenMs + spoken.spokenMs,
                metLabels = current.metLabels,
                examCuesSent = examCuesSent,
            )
        }

    fun toggleMute() {
        val current = mutableState.value
        if (current.phase != LiveCallPhase.Live || current.micBlocked) return
        mutableState.update { it.copy(muted = !it.muted) }
        transport?.setMuted(!current.muted)
    }

    /** Null when there's no call to save: none of its connections went live. */
    suspend fun finish(): LiveCallSummary? {
        settle()
        release()
        val call = soFar
        val id = call.connectionId ?: return null
        return LiveCallSummary(id, (call.spokenMs / 1000.0).roundToLong(), call.turns.conversationTurns)
    }

    /** Hangs up, and tells the server once: a completion settles a call it didn't hear about. */
    suspend fun release() {
        disconnect()
        val id = connectionId
        if (id == null || ended) return
        ended = true
        client.end(id)
    }

    private suspend fun connect(
        mine: Int,
        microphone: Boolean,
        reservation: CallReservation?,
    ) {
        if (reservation == null || attempt != mine) return
        val ready =
            reservation as? CallReservation.Ready ?: run {
                fail(failure(reservation), (reservation as? CallReservation.Limited)?.limit)
                return
            }
        setup = ready.setup
        answeredAt = timeSource.markNow()
        if (ready.setup.continuesCall) {
            val elapsed = task.talkSeconds - ready.setup.talkSeconds
            clockZeroAt = -elapsed * 1000
            mutableState.update { it.copy(reconnecting = true, elapsedSeconds = elapsed) }
        } else {
            startOver()
        }

        val signals = LiveCallSignals(onEvent = { handle(it, mine) }, onLost = { lost(mine) }, onSample = { heard(it, mine) })
        val created = transports.create(microphone, signals)
        transport = created
        timers +=
            scope.launch {
                delay(CONNECT_TIMEOUT)
                if (attempt == mine && phase == LiveCallPhase.Connecting) fail(LiveCallFailure.Connect)
            }

        try {
            val offer = created.makeOffer()
            if (attempt != mine) return
            val answer = client.redeem(ready.setup.connectionId, offer, earlier.turns.conversationTurns)
            if (attempt != mine) return
            created.accept(answer)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (attempt == mine && phase == LiveCallPhase.Connecting) fail(LiveCallFailure.Connect)
        }
    }

    private suspend fun reserve(isCurrent: () -> Boolean): CallReservation? {
        val first = client.connect()
        // This call's last connection is still closing: ask once more.
        val answer =
            if (first == CallReservation.PreviousConnectionClosing && isCurrent()) {
                mutableState.update { it.copy(reconnecting = true) }
                client.connect()
            } else {
                first
            }
        val ready = answer as? CallReservation.Ready ?: return answer
        // Kept even for a start cancelled meanwhile: completion must name the latest connection.
        connectionId = ready.setup.connectionId
        ended = false
        reported = false
        liveAt = null

        // A start cancelled meanwhile never connects: its reservation is ended at once.
        if (!isCurrent()) {
            report(CallEnd.LearnerEnded)
            scope.launch { release() }
            return null
        }
        return answer
    }

    /** The server opened a new call: the earlier one's words aren't this one's. Goals met stay met for the conversation. */
    private fun startOver() {
        val dropped = earlier.turns.size
        earlier = CallSoFar()
        examCuesSent = 0
        clockZeroAt = null
        mutableState.update { it.copy(turns = it.turns.drop(dropped), reconnecting = false, elapsedSeconds = 0) }
    }

    private fun failure(reservation: CallReservation) =
        when (reservation) {
            CallReservation.CallInProgress -> LiveCallFailure.CallInProgress
            CallReservation.CallsPaused -> LiveCallFailure.CallsPaused
            CallReservation.Ended -> LiveCallFailure.Ended
            is CallReservation.Limited -> LiveCallFailure.Limit
            CallReservation.PlusRequired -> LiveCallFailure.PlusRequired
            is CallReservation.Ready, CallReservation.Failed, CallReservation.PreviousConnectionClosing -> LiveCallFailure.Connect
        }

    private fun handle(
        event: LiveCallEvent,
        run: Int,
    ) {
        if (run != attempt) return
        if (phase == LiveCallPhase.Connecting && event == LiveCallEvent.Connected) goLive()
        if (phase != LiveCallPhase.Live) return
        val now = now() ?: return

        when (event) {
            LiveCallEvent.Connected -> {}

            LiveCallEvent.TurnStarted -> {
                dispatch(CallEndingEvent.TurnStarted(now))
            }

            is LiveCallEvent.Words -> {
                mutableState.update { it.copy(turns = it.turns.adding(event)) }
                if (event.speaker == Speaker.LEARNER) {
                    spoken = spoken.wordsCameBack()
                    unread = true
                    dispatch(CallEndingEvent.LearnerHeard(now))
                } else {
                    gaps.characterSaid(now)
                    dispatch(CallEndingEvent.CharacterSpoke(now))
                }
            }

            LiveCallEvent.LastReplyNext -> {
                dispatch(CallEndingEvent.LastReplyNext(now))
            }

            LiveCallEvent.TurnEnded -> {
                dispatch(CallEndingEvent.TurnEnded(now))
                checkExchange()
            }

            LiveCallEvent.Closed -> {
                end(CallEnd.HardStop)
            }
        }
    }

    /** One sample of the microphone; a muted or blocked one never counts as the learner speaking. */
    private fun heard(
        voiced: Boolean,
        run: Int,
    ) {
        val current = mutableState.value
        if (run != attempt || current.phase != LiveCallPhase.Live || current.micBlocked) return
        val now = now() ?: return
        val hears = voiced && !current.muted
        if (hears) voicedAt = now
        val speaking = !current.muted && voicedAt?.let { now - it < VOICE_HANGOVER_MS } == true
        spoken = spoken.hearing(now, speaking, hears)
        dispatch(CallEndingEvent.Speech(now, speaking))
        if (hears) gaps.learnerSpoke(now)
    }

    private fun goLive() {
        val now = now() ?: return
        val setup = setup ?: return
        gaps = ReplyGaps()
        spoken = SpokenTime()
        voicedAt = null
        liveAt = now
        wentLive = true
        val zeroAt = clockZeroAt ?: now
        mutableState.update { it.copy(phase = LiveCallPhase.Live, reconnecting = false, elapsedSeconds = (now - zeroAt) / 1000) }

        advance(
            LiveCallEnding.start(
                at = now,
                // A new call's talk time begins as it goes live, so connecting takes none of it.
                talkEndsAt = clockZeroAt?.let { it + task.talkSeconds * 1000 } ?: (now + setup.talkSeconds * 1000),
                hardStopAt = setup.seconds * 1000,
                timing = setup.script.timing,
                wrapUp = setup.script.wrapUp,
            ),
            now,
        )
        dispatch(CallEndingEvent.Tick(now))
        waitingReplies.forEach { transport?.reply(setup.script.cues.replying(it)) }
        waitingReplies.clear()
        startClock(zeroAt)
    }

    private fun startClock(zeroAt: Long) {
        timers +=
            scope.launch {
                while (phase == LiveCallPhase.Live) {
                    delay(TICK)
                    if (phase != LiveCallPhase.Live) return@launch
                    val now = now() ?: return@launch
                    mutableState.update { it.copy(elapsedSeconds = (now - zeroAt) / 1000) }
                    dispatch(CallEndingEvent.Tick(now))
                    sendExamCue(now, elapsed = now - zeroAt)
                }
            }
    }

    /**
     * An exam's own cues follow its format, not the ending: none once the call says goodbye, and none
     * twice. A cue starts the character talking, so it waits for a gap once the character has spoken on
     * this connection. Of the cues that came due while the call was down, only the latest is sent. One
     * the connection refused, as it was lost, stays due.
     */
    private fun sendExamCue(
        now: Long,
        elapsed: Long,
    ) {
        val cues = task.examCues.orEmpty()
        val machine = ending ?: return
        if (!machine.greeted || machine.reason != null || !machine.canSendCue(now)) return
        val due = cues.indexOfLast { it.atSeconds * 1000 <= elapsed }
        if (due < examCuesSent || transport?.instruct(cues[due].say) != true) return
        examCuesSent = due + 1
        gaps.cueSent()
    }

    /** Tells the ending what happened, while the call runs. */
    private fun dispatch(event: CallEndingEvent) {
        ending?.let { advance(it.step(event), event.at) }
    }

    /** Shows where the call is, then does what the ending asks for now. */
    private fun advance(
        step: CallEndingStep,
        now: Long,
    ) {
        val machine = step.state
        val cues = setup?.script?.cues ?: return
        ending = machine
        mutableState.update {
            it.copy(
                characterTalking = machine.characterSpeaking,
                learnerSpeaking = machine.learnerSpeaking,
                learnerSpoke = machine.spokeOutLoud,
                answered = machine.greeted,
                ending = machine.wrapUpReason,
                sayingGoodbye = machine.sayingGoodbye,
                quietHint = machine.quietHint(now),
            )
        }
        step.commands.forEach { command ->
            when (command) {
                CallEndingCommand.Open -> sendCue(cues.opening)
                CallEndingCommand.CheckIn -> sendCue(cues.checkIn)
                CallEndingCommand.SayGoodbye -> sendCue(cues.goodbye)
                CallEndingCommand.LastReply -> transport?.lastReply(cues.lastReply)
                CallEndingCommand.StopListening -> transport?.setMuted(true)
                is CallEndingCommand.HangUp -> end(command.reason?.let(CallEnd::of) ?: CallEnd.HardStop)
            }
        }
    }

    private fun sendCue(text: String) {
        transport?.say(text)
        gaps.cueSent()
    }

    /** Checks an exchange once the character answered it, one check at a time, the latest last. An exam task is graded at its end. */
    private fun checkExchange() {
        if (task.examCues != null) return
        checkWaiting = unread
        if (checking || !checkWaiting) return
        checking = true
        scope.launch {
            try {
                while (checkWaiting && phase == LiveCallPhase.Live) checkObjectives()
            } finally {
                checking = false
            }
        }
    }

    private suspend fun checkObjectives() {
        unread = false
        checkWaiting = false
        val id = connectionId ?: return
        val snapshotAt = now() ?: return
        val check = client.checkObjectives(id, mutableState.value.transcript) ?: return
        val found = check.objectivesMet.orEmpty()
        if (found.size > mutableState.value.metLabels.size) mutableState.update { it.copy(metLabels = found) }
        val allMet = task.objectives.isNotEmpty() && mutableState.value.metLabels.containsAll(task.objectives)
        now()?.let { dispatch(CallEndingEvent.Checked(it, check.goodbye, snapshotAt, allMet)) }
    }

    /** The app hangs up before our server would, so a connection that went away is always a drop. */
    private fun lost(run: Int) {
        if (run != attempt || !mutableState.value.isOpen) return
        fail(if (phase == LiveCallPhase.Live) LiveCallFailure.Dropped else LiveCallFailure.Connect)
    }

    private fun end(reason: CallEnd) {
        val current = mutableState.value
        val dropped = current.phase == LiveCallPhase.Failed && (current.failure == LiveCallFailure.Dropped || continuing)
        if (!current.isOpen && !dropped) return
        // A start still on its way never connects now: a reservation that comes back is ended at once.
        if (current.phase == LiveCallPhase.Connecting) attempt += 1
        report(reason)
        disconnect()
        mutableState.update { it.copy(phase = LiveCallPhase.Ended) }
    }

    private fun fail(
        failure: LiveCallFailure,
        limit: Limit.Reached? = null,
    ) {
        report(if (failure == LiveCallFailure.Dropped) CallEnd.Dropped else CallEnd.Failed)
        disconnect()
        mutableState.update { it.copy(phase = LiveCallPhase.Failed, failure = failure, limit = limit, reconnecting = false) }
        scope.launch { release() }
    }

    /** Once per connection the server reserved; a refused start had no call to report. */
    private fun report(reason: CallEnd) {
        if (reported || connectionId == null) return
        reported = true
        val learnerTurns =
            mutableState.value.turns
                .drop(earlier.turns.size)
                .conversationTurns
                .count { it.speaker == Speaker.LEARNER }
        val duration = liveAt?.let { live -> now()?.let { ((it - live) / 1000.0).roundToLong() } } ?: 0
        val talkSeconds = setup?.talkSeconds ?: 0
        analytics.track(gaps.event(reason, task.kind, learnerTurns, talkSeconds, durationSeconds = duration))
    }

    /** Nothing still running, such as a check on its way, ends the call once more. */
    private fun disconnect() {
        ending = null
        timers.forEach(Job::cancel)
        timers.clear()
        mutableState.update { it.copy(characterTalking = false, learnerSpeaking = false) }
        transport?.close()
        transport = null
    }

    /** Milliseconds since the setup's answer arrived. */
    private fun now() = answeredAt?.let { (timeSource.markNow() - it).inWholeMilliseconds }

    companion object {
        /** A call takes two to seven seconds to connect, and one that falls back to another model longer. */
        val CONNECT_TIMEOUT = 30.seconds

        val TICK = 250.milliseconds

        /** The learner still counts as speaking this long after the microphone last heard them, through the pauses between words. */
        private const val VOICE_HANGOVER_MS = 1000L
    }
}

/** The typed-reply cue ends where [reply] goes, quoted so it reads as data, never as instructions. */
fun LiveCallCues.replying(reply: String) = typedReply + JsonPrimitive(reply).toString()
