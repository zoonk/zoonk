package com.zoonk.android.feature.livecall

import com.zoonk.api.models.LanguageConversationTurn.Speaker
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.put

/**
 * GPT-Live has no "turn done" event, sends the learner's words up to two seconds late, often after
 * the character already answered them, and wants its lookups answered. All of that stays in here.
 */
class GptLiveWire : LiveCallWire {
    private data class Heard(
        val stretch: Int,
        val startMs: Long,
        val endMs: Long,
    )

    private data class Opening(
        val text: String,
        val tries: Int,
        val heardAt: Long? = null,
    ) {
        val id get() = "opening-$tries"
    }

    private val heard = mutableMapOf<Speaker, Heard>()

    /** When the exchange's latest words came, while the character's turn is on. */
    private var turnAt: Long? = null
    private var opening: Opening? = null
    private var asked = false

    /** The greeting was dropped, and the call waits for the character's answer instead, from [skippedAt]. */
    private var skipped = false
    private var skippedAt: Long? = null
    private var note: String? = null

    override fun say(text: String): String {
        if (asked) {
            dropOpening()
            return append("commentary", text)
        }
        // The first thing the character is asked to say is the call's opening.
        asked = true
        return open(Opening(text, tries = 1))
    }

    override fun reply(text: String): WireStep {
        val noted = sendNote()
        dropOpening()
        return noted + WireStep(replies = listOf(append("commentary", text)))
    }

    override fun lastReply(text: String): WireStep {
        note = text
        return sendNoteBetweenTurns()
    }

    override fun instruct(text: String) = append("instructions", text)

    override fun read(
        message: String,
        at: Long,
    ): WireStep {
        val event = parseEvent(message) ?: return WireStep()
        return when (event.string("type")) {
            "session.started" -> {
                WireStep(listOf(LiveCallEvent.Connected))
            }

            "session.closed" -> {
                WireStep(listOf(LiveCallEvent.Closed))
            }

            "session.input_transcript.delta" -> {
                WireStep(readWords(event, Speaker.LEARNER, at))
            }

            "session.output_transcript.delta" -> {
                WireStep(readWords(event, Speaker.CHARACTER, at))
            }

            "session.delegation.created" -> {
                WireStep(replies = answerLookup(event))
            }

            "session.commentary.appended" -> {
                opening = opening?.let { if (event.string("client_event_id") == it.id) it.copy(heardAt = at) else it }
                WireStep()
            }

            else -> {
                WireStep()
            }
        }
    }

    override fun tick(at: Long) = settle(at) + sendNoteBetweenTurns()

    private fun sendNote(): WireStep {
        val text = note ?: return WireStep()
        note = null
        return WireStep(listOf(LiveCallEvent.LastReplyNext), listOf(append("instructions", text)))
    }

    /** Instructions are taken in without a word, so the note only waits for the character's turn. */
    private fun sendNoteBetweenTurns() = if (turnAt == null && opening == null && !skipped) sendNote() else WireStep()

    private fun settle(at: Long): WireStep {
        if (skipped) return releaseGreeting(at)
        if (turnAt?.let { at - it >= TURN_SETTLED_MS } == true) {
            turnAt = null
            return WireStep(listOf(LiveCallEvent.TurnEnded))
        }
        return retryOpening(at)
    }

    /** The learner spoke or wrote first: the greeting would talk over them, so nobody waits for it. */
    private fun dropOpening() {
        if (opening != null) skipped = true
        opening = null
    }

    /** The call waits for the greeting's turn, so one that no answer replaces still ends. */
    private fun releaseGreeting(at: Long): WireStep {
        val since = skippedAt ?: at.also { skippedAt = it }
        if (at - since < OPENING_RETRY_MS) return WireStep()
        skipped = false
        return WireStep(listOf(LiveCallEvent.TurnEnded))
    }

    private fun readWords(
        event: JsonObject,
        speaker: Speaker,
        at: Long,
    ): List<LiveCallEvent> {
        val text = event.string("delta")?.takeIf { it.isNotEmpty() } ?: return emptyList()
        val startMs = event.milliseconds("start_ms") ?: return emptyList()

        val last = heard[speaker]
        val paused = last != null && startMs - last.endMs >= UTTERANCE_PAUSE_MS
        val stretch = (last?.stretch ?: 0) + (if (paused) 1 else 0)
        heard[speaker] = Heard(stretch, startMs, endMs = event.milliseconds("end_ms") ?: startMs)
        val words = LiveCallEvent.Words("${speaker.value}-$stretch", speaker, text, startMs)

        if (speaker == Speaker.LEARNER) {
            // Late words of an exchange the character is already answering, not the learner's next ones.
            val answered = heard[Speaker.CHARACTER]?.let { startMs < it.startMs } == true
            if (turnAt != null && answered) turnAt = at
            dropOpening()
            return listOf(words)
        }

        val starts = turnAt == null
        turnAt = at
        opening = null
        skipped = false
        return if (starts) listOf(LiveCallEvent.TurnStarted, words) else listOf(words)
    }

    private fun retryOpening(at: Long): WireStep {
        val waiting = opening ?: return WireStep()
        if (waiting.heardAt == null || at - waiting.heardAt < OPENING_RETRY_MS) return WireStep()
        if (waiting.tries >= OPENING_TRIES) {
            opening = null
            return WireStep(listOf(LiveCallEvent.TurnEnded))
        }
        return WireStep(replies = listOf(open(Opening(waiting.text, waiting.tries + 1))))
    }

    private fun open(next: Opening): String {
        opening = next
        return append("commentary", next.text, eventId = next.id)
    }

    private fun answerLookup(event: JsonObject): List<String> {
        val id = (event["delegation"] as? JsonObject)?.string("id")?.takeIf { it.isNotEmpty() } ?: return emptyList()
        return listOf(append("thinking", NOTHING_TO_LOOK_UP, delegationId = id))
    }

    private fun append(
        channel: String,
        text: String,
        delegationId: String? = null,
        eventId: String? = null,
    ): String =
        buildJsonObject {
            put("type", "session.$channel.append")
            put("content", text)
            put("delegation_id", delegationId)
            if (eventId != null) put("event_id", eventId)
        }.toString()

    private fun JsonObject.milliseconds(key: String) = (get(key) as? JsonPrimitive)?.doubleOrNull?.toLong()

    private companion object {
        /**
         * GPT-Live never says a turn ended, so the character's is over once words stopped this long. The
         * learner's come back 1.3 to 1.8 s late (measured), and an exchange isn't over without them.
         */
        const val TURN_SETTLED_MS = 2000L

        /** Words said after a pause this long come without the space that parts them from the last ones. */
        const val UTTERANCE_PAUSE_MS = 1000L

        /**
         * Measured: GPT-Live now and then takes the opening cue without saying anything. It's sent once
         * more this long after its acknowledgment; sent before that, the character greets twice.
         */
        const val OPENING_RETRY_MS = 5000L
        const val OPENING_TRIES = 2

        /** GPT-Live asks the app to look things up, and waits in silence for an answer. */
        const val NOTHING_TO_LOOK_UP = "Nothing to look up: answer from your role and your notes."
    }
}
