package com.zoonk.android.feature.livecall

import com.zoonk.api.models.LanguageConversationObjectiveCheck
import com.zoonk.api.models.LanguageConversationSetup
import com.zoonk.api.models.LanguageConversationTurn
import com.zoonk.api.models.LanguageConversationTurn.Speaker
import com.zoonk.api.models.LiveCallCues
import com.zoonk.api.models.LiveCallScript
import com.zoonk.api.models.LiveCallTiming
import kotlinx.coroutines.CompletableDeferred
import java.util.UUID
import kotlin.time.Instant

val CONNECTION: UUID = UUID.fromString("00000000-0000-4000-8000-000000000001")

/** The server's cues for a call, each named by what it asks, and its timings. */
val SCRIPT =
    LiveCallScript(
        cues =
            LiveCallCues(
                checkIn = "Check in",
                goodbye = "Say goodbye",
                opening = "Open the call",
                typedReply = "They typed: ",
            ),
        timing =
            LiveCallTiming(
                answerWaitMs = 8000,
                characterQuietMs = 1500,
                checkInMs = 25_000,
                goodbyeQuietMs = 3000,
                goodbyeRetryMs = 8000,
                quietGoodbyeMs = 50_000,
                quietHintMs = 12_000,
            ),
    )

/** [talkSeconds] of talk, then the hard stop [seconds] after the answer; [continuesCall] when the call dropped and was called again. */
fun setup(
    talkSeconds: Long = 300,
    seconds: Long = talkSeconds + 45,
    continuesCall: Boolean = false,
    connectionId: UUID = CONNECTION,
    script: LiveCallScript = SCRIPT,
) = LanguageConversationSetup(
    connectionId = connectionId,
    continuesCall = continuesCall,
    deadlineAt = Instant.parse("2026-10-29T12:05:00Z"),
    script = script,
    seconds = seconds,
    sessionUrl = "",
    talkSeconds = talkSeconds,
)

fun learnerSays(
    text: String,
    transcriptId: String = "learner",
) = LiveCallEvent.Words(transcriptId, Speaker.LEARNER, text)

fun characterSays(
    text: String,
    transcriptId: String = "character",
) = LiveCallEvent.Words(transcriptId, Speaker.CHARACTER, text)

class FakeTransport(
    val microphone: Boolean,
    private val signals: LiveCallSignals,
) : LiveCallTransport {
    fun onEvent(event: LiveCallEvent) = signals.onEvent(event)

    fun onLost() = signals.onLost()

    /** One sample of the learner's microphone. */
    fun sample(voiced: Boolean = true) = signals.onSample(voiced)

    val sent = mutableListOf<String>()
    var answer: String? = null
    var muted = false
        private set
    var closed = false

    /** The channel closing with a lost connection: it takes nothing. */
    var refusing = false

    override suspend fun makeOffer(): String = "offer"

    override suspend fun accept(answer: String) {
        this.answer = answer
    }

    override fun sendText(text: String): Boolean {
        if (refusing) return false
        sent += text
        return true
    }

    override fun setMuted(muted: Boolean) {
        this.muted = muted
    }

    override fun close() {
        closed = true
    }
}

class FakeCallClient : LiveCallClient {
    var reservations = ArrayDeque<CallReservation>(listOf(CallReservation.Ready(setup())))
    var connects = 0
        private set
    val redeemed = mutableListOf<Pair<UUID, String>>()
    val offeredTurns = mutableListOf<List<LanguageConversationTurn>>()
    val ended = mutableListOf<UUID>()
    val checks = mutableListOf<List<LanguageConversationTurn>>()
    val checkedConnections = mutableListOf<UUID>()
    var check: (
        List<LanguageConversationTurn>,
    ) -> LanguageConversationObjectiveCheck? = {
        LanguageConversationObjectiveCheck(goodbye = false)
    }

    /** Holds the reservation with that number (from 1) until completed. */
    val connectGates = mutableMapOf<Int, CompletableDeferred<Unit>>()

    /** Holds every objective check until completed. */
    var checkGate: CompletableDeferred<Unit>? = null

    override suspend fun connect(): CallReservation {
        connects += 1
        connectGates[connects]?.await()
        return reservations.removeFirstOrNull() ?: CallReservation.Failed
    }

    override suspend fun redeem(
        connectionId: UUID,
        offer: String,
        turns: List<LanguageConversationTurn>,
    ): String {
        redeemed += connectionId to offer
        offeredTurns += turns
        return "answer"
    }

    override suspend fun end(connectionId: UUID) {
        ended += connectionId
    }

    override suspend fun checkObjectives(
        connectionId: UUID,
        turns: List<LanguageConversationTurn>,
    ): LanguageConversationObjectiveCheck? {
        checkedConnections += connectionId
        checks += turns
        checkGate?.await()
        return check(turns)
    }
}
