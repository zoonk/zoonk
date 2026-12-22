package com.zoonk.android.feature.livecall

import com.zoonk.api.models.LanguageConversationTurn.Speaker
import com.zoonk.api.models.LiveCallCues
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

/** What a call hears from Google, the same as main's `live-call-events.ts`. */
sealed interface LiveCallEvent {
    data object Connected : LiveCallEvent

    /** The character's turn: from when it takes the learner's words in until it finished answering. */
    data object TurnStarted : LiveCallEvent

    data object TurnEnded : LiveCallEvent

    /** Words in order: the learner's whole sentence, then the character's as they're said. */
    data class Words(
        val transcriptId: String,
        val speaker: Speaker,
        val text: String,
    ) : LiveCallEvent

    data object Closed : LiveCallEvent
}

/** One call's reader: only a transcript's first event says whose it is. */
class LiveCallEventReader {
    private val speakers = mutableMapOf<String, Speaker>()

    /** One message may hold several events. */
    fun read(message: String): List<LiveCallEvent> {
        val body = runCatching { Json.parseToJsonElement(message) }.getOrNull() as? JsonObject ?: return emptyList()
        val events: List<JsonElement> = body["events"] as? JsonArray ?: listOf(body)
        return events.mapNotNull { event -> (event as? JsonObject)?.let(::readEvent) }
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
        return LiveCallEvent.Words(id, speaker, text)
    }

    private fun JsonObject.string(key: String) = (get(key) as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull
}

/** The message that gives the character [text] as the learner's input, which it always answers aloud. */
fun inputMessage(text: String): String =
    buildJsonObject {
        put("event_type", "input")
        putJsonArray("content") {
            addJsonObject {
                put("type", "text")
                put("text", text)
            }
        }
    }.toString()

/** The typed-reply cue ends where [reply] goes, quoted so it reads as data, never as instructions. */
fun LiveCallCues.replying(reply: String) = typedReply + JsonPrimitive(reply).toString()
