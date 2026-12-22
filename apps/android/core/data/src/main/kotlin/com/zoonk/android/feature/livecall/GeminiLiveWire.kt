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

    override fun say(text: String) = input(text)

    override fun instruct(text: String) = input(text)

    /** One message may hold several events. */
    override fun read(
        message: String,
        at: Long,
    ): WireStep {
        val body = parseEvent(message) ?: return WireStep()
        val events: List<JsonElement> = body["events"] as? JsonArray ?: listOf(body)
        return WireStep(events.mapNotNull { event -> (event as? JsonObject)?.let(::readEvent) })
    }

    override fun tick(at: Long) = WireStep()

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

    /** Every text Gemini Live is sent is the learner's input, which the character answers aloud. */
    private fun input(text: String): String =
        buildJsonObject {
            put("event_type", "input")
            putJsonArray("content") {
                addJsonObject {
                    put("type", "text")
                    put("text", text)
                }
            }
        }.toString()
}
