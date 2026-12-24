package com.zoonk.android.feature.livecall

import com.zoonk.api.models.LanguageConversationTurn.Speaker
import com.zoonk.api.models.LiveCallSdpResponse.Protocol
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

/** What a call hears, whichever model is on it, the same as main's `live-call-wire.ts`. */
sealed interface LiveCallEvent {
    data object Connected : LiveCallEvent

    /** The character's turn, until it finished what it had to say. */
    data object TurnStarted : LiveCallEvent

    data object TurnEnded : LiveCallEvent

    /**
     * Some words of one stretch of speech, [transcriptId]. [startMs] places them on the call's
     * timeline when a model can send one side's words after the other's answer; null when they come
     * in order.
     */
    data class Words(
        val transcriptId: String,
        val speaker: Speaker,
        val text: String,
        val startMs: Long?,
    ) : LiveCallEvent

    /** The model has the [LiveCallWire.lastReply] note: what the character says next is its goodbye. */
    data object LastReplyNext : LiveCallEvent

    data object Closed : LiveCallEvent
}

/** What the call hears, and what the model gets. */
data class WireStep(
    val events: List<LiveCallEvent> = emptyList(),
    val replies: List<String> = emptyList(),
) {
    operator fun plus(next: WireStep) = WireStep(events + next.events, replies + next.replies)
}

/**
 * Everything one model's data channel needs, so nothing else in the call depends on which model is
 * on. It depends only on its messages and the clock (`at`, in milliseconds), and is tested on the
 * same timelines on the three platforms.
 */
interface LiveCallWire {
    /** A message that has the character say something now, whatever the learner does. */
    fun say(text: String): String

    /** What the learner typed, which the character answers aloud. */
    fun reply(text: String): WireStep

    /**
     * Makes the character's answer to the learner's next words its last. The note is held until it can
     * only reach that answer: one sent as the character speaks has it ask, then answer itself.
     */
    fun lastReply(text: String): WireStep

    /** An exam's timed instruction, which the examiner acts on in its own words. */
    fun instruct(text: String): String

    fun read(
        message: String,
        at: Long,
    ): WireStep

    fun tick(at: Long): WireStep
}

/** Our server says which model answered the call. */
fun liveCallWire(protocol: Protocol): LiveCallWire =
    when (protocol) {
        Protocol.GEMINI_LIVE -> GeminiLiveWire()
        Protocol.GPT_LIVE -> GptLiveWire()
        Protocol.UNKNOWN_DEFAULT_OPEN_API -> error("A model this version can't speak to took the call")
    }

internal fun parseEvent(message: String) = runCatching { Json.parseToJsonElement(message) }.getOrNull() as? JsonObject

internal fun JsonObject.string(key: String) = (get(key) as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull
