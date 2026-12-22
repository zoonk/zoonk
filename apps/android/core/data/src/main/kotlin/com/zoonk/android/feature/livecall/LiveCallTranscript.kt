package com.zoonk.android.feature.livecall

import com.zoonk.api.models.LanguageConversationTurn
import com.zoonk.api.models.LanguageConversationTurn.Speaker

/** Mirrors main's `live-call-transcript.ts`: [transcriptId] is null for a typed reply or an earlier connection's words. */
data class TranscriptTurn(
    val speaker: Speaker,
    val text: String,
    val transcriptId: String? = null,
)

/** The longest turn and the most turns the API takes (core's `turn-limits`). */
private const val MAX_TURN_LENGTH = 2000
private const val MAX_TURNS = 300

/** Words of one transcript carry their own spaces; a new one from the same speaker doesn't. */
fun List<TranscriptTurn>.adding(words: LiveCallEvent.Words): List<TranscriptTurn> {
    val last = lastOrNull()
    if (last?.speaker != words.speaker || last.transcriptId == null) {
        return this + TranscriptTurn(words.speaker, words.text, words.transcriptId)
    }
    val joint = if (last.transcriptId == words.transcriptId) "" else " "
    return dropLast(1) + TranscriptTurn(words.speaker, last.text + joint + words.text, words.transcriptId)
}

fun List<TranscriptTurn>.addingTypedReply(text: String) = this + TranscriptTurn(Speaker.LEARNER, text)

val List<TranscriptTurn>.conversationTurns: List<LanguageConversationTurn>
    get() =
        mapNotNull { turn ->
            turn.text
                .trim()
                .take(MAX_TURN_LENGTH)
                .takeIf { it.isNotEmpty() }
                ?.let { LanguageConversationTurn(turn.speaker, it) }
        }.takeLast(MAX_TURNS)
