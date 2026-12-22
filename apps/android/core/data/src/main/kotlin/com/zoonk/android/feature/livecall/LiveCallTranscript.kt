package com.zoonk.android.feature.livecall

import com.zoonk.api.models.LanguageConversationTurn
import com.zoonk.api.models.LanguageConversationTurn.Speaker

/**
 * Mirrors main's `live-call-transcript.ts`: words as they came, which [conversationTurns] joins into
 * turns. [transcriptId] is the stretch of speech they belong to, null for a typed reply or an earlier
 * connection's turn. [startMs] is their place on the call's timeline, when they may come late.
 */
data class TranscriptTurn(
    val speaker: Speaker,
    val text: String,
    val transcriptId: String? = null,
    val startMs: Long? = null,
)

/** The longest turn and the most turns the API takes (core's `turn-limits`). */
private const val MAX_TURN_LENGTH = 2000
private const val MAX_TURNS = 300

/** Late words go before what was said after them, but never past a typed reply. */
fun List<TranscriptTurn>.adding(words: LiveCallEvent.Words): List<TranscriptTurn> {
    val before = words.startMs?.let { startMs -> indexOfLast { it.startMs == null || it.startMs <= startMs } + 1 } ?: size
    return take(before) + TranscriptTurn(words.speaker, words.text, words.transcriptId, words.startMs) + drop(before)
}

fun List<TranscriptTurn>.addingTypedReply(text: String) = this + TranscriptTurn(Speaker.LEARNER, text)

/** The turns the call's next connection carries on from, which its words never join or go before. */
val List<TranscriptTurn>.carriedOver get() = joined().map { TranscriptTurn(it.speaker, it.text) }

val List<TranscriptTurn>.conversationTurns: List<LanguageConversationTurn>
    get() =
        joined()
            .mapNotNull { turn ->
                turn.text
                    .trim()
                    .take(MAX_TURN_LENGTH)
                    .takeIf { it.isNotEmpty() }
                    ?.let { LanguageConversationTurn(turn.speaker, it) }
            }.takeLast(MAX_TURNS)

/** Whatever a speaker said before the other one spoke is one turn; a typed reply stands alone. */
private fun List<TranscriptTurn>.joined(): List<TranscriptTurn> =
    fold(mutableListOf()) { joined, turn ->
        val last = joined.lastOrNull()
        if (last?.speaker != turn.speaker || last.transcriptId == null || turn.transcriptId == null) {
            joined += turn
        } else {
            joined[joined.lastIndex] = turn.copy(text = last.text + joint(last, turn) + turn.text)
        }
        joined
    }

/** Words of one stretch carry their own spaces; a new stretch from the same speaker may not. */
private fun joint(
    last: TranscriptTurn,
    next: TranscriptTurn,
): String {
    val spaced = last.text.lastOrNull()?.isWhitespace() == true || next.text.firstOrNull()?.isWhitespace() == true
    return if (last.transcriptId == next.transcriptId || spaced) "" else " "
}
