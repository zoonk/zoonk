package com.zoonk.android.feature.livecall

import com.zoonk.api.models.LanguageConversationTurn.Speaker
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

/** Google says when each of the character's turns starts and ends, and sends words in order. */
class GeminiLiveWire : LiveCallWire {
    /** Who each transcript belongs to: only its first event says. */
    private val speakers = mutableMapOf<String, Speaker>()
    private var learnerSpeaking = false
    private var note: String? = null

    override fun say(text: String) = input(listOf(text))

    override fun reply(text: String) = sendWithNote(text)

    override fun lastReply(text: String): WireStep {
        note = text
        return if (learnerSpeaking) sendWithNote() else WireStep()
    }

    override fun instruct(text: String) = input(listOf(text))

    /** One message may hold several events. */
    override fun read(
        message: String,
        at: Long,
    ): WireStep {
        val body = parseEvent(message) ?: return WireStep()
        val events: List<JsonElement> = body["events"] as? JsonArray ?: listOf(body)
        return events.filterIsInstance<JsonObject>().fold(WireStep()) { all, event -> all + step(event) }
    }

    override fun tick(at: Long) = WireStep()

    private fun step(event: JsonObject): WireStep {
        val heard = WireStep(listOfNotNull(readEvent(event)))
        when (event.string("event_type")) {
            "output.transcript.start" -> learnerSpeaking = event.string("source") == "user"

            // Their words are in, so the character is answering them.
            "output.transcript.stop" -> learnerSpeaking = false
        }
        return if (learnerSpeaking) heard + sendWithNote() else heard
    }

    /** The note goes as part of what the learner is saying, or of what they typed. */
    private fun sendWithNote(vararg typed: String): WireStep {
        val taken = listOfNotNull(note)
        note = null
        val texts = taken + typed
        return WireStep(
            events = taken.map { LiveCallEvent.LastReplyNext },
            replies = if (texts.isEmpty()) emptyList() else listOf(input(texts)),
        )
    }

    private fun readEvent(event: JsonObject): LiveCallEvent? =
        when (event.string("event_type")) {
            "interaction.connected" -> {
                LiveCallEvent.Connected
            }

            "interaction.completed", "interaction.cancelled" -> {
                LiveCallEvent.Closed
            }

            "interaction.status_update" -> {
                when (event.string("status")) {
                    "in_progress" -> LiveCallEvent.TurnStarted
                    "idle" -> LiveCallEvent.TurnEnded
                    else -> null
                }
            }

            "output.transcript.start" -> {
                event.string("transcript_id")?.let {
                    speakers[it] = if (event.string("source") == "user") Speaker.LEARNER else Speaker.CHARACTER
                }
                null
            }

            "output.transcript.delta" -> {
                readWords(event)
            }

            else -> {
                null
            }
        }

    private fun readWords(event: JsonObject): LiveCallEvent.Words? {
        if (event.string("transcription_type") == "interim") return null
        val id = event.string("transcript_id") ?: return null
        val speaker = speakers[id] ?: return null
        val text = event.string("text")?.takeIf { it.isNotEmpty() } ?: return null
        return LiveCallEvent.Words(id, speaker, text, startMs = null)
    }

    /**
     * Every text Gemini Live is sent is the learner's input, which the character answers aloud. Measured:
     * one sent while the learner speaks joins what they're saying, and gets one answer with it.
     */
    private fun input(texts: List<String>): String =
        buildJsonObject {
            put("event_type", "input")
            putJsonArray("content") {
                texts.forEach {
                    addJsonObject {
                        put("type", "text")
                        put("text", it)
                    }
                }
            }
        }.toString()
}
