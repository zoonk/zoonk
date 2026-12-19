package com.zoonk.android.feature.livecall

import com.zoonk.android.feature.livecall.LiveServerEvent.Transcript
import com.zoonk.api.models.LanguageConversationTurn
import com.zoonk.api.models.LanguageConversationTurn.Speaker

/** Mirrors main's `live-call-transcript.ts`. A typed reply has no timeline. */
data class TranscriptTurn(
    val speaker: Speaker,
    val text: String,
    val fragments: List<Transcript> = emptyList(),
) {
    val startMs = fragments.firstOrNull()?.startMs
    val endMs = fragments.maxOfOrNull { it.endMs }
}

/** The longest turn and the most turns the API takes (core's `turn-limits`). */
private const val MAX_TURN_LENGTH = 2000
private const val MAX_TURNS = 300

/** A pause this long between two fragments starts a new sentence. */
private const val UTTERANCE_PAUSE_MS = 1000

fun List<TranscriptTurn>.adding(fragment: Transcript): List<TranscriptTurn> {
    val latest = lastOrNull()?.fragments?.lastOrNull()
    if (latest == null || latest.startMs <= fragment.startMs) return appendFragment(fragment)

    val boundary = indexOfLast { it.fragments.isEmpty() || it.fragments.last().startMs <= fragment.startMs } + 1
    val pending = drop(boundary).flatMap { it.fragments } + fragment
    return pending.sortedBy { it.startMs }.fold(take(boundary)) { turns, part -> turns.appendFragment(part) }
}

/**
 * Fragments carry their own spaces, so they're appended as received, except the first of words said
 * after a pause, which comes without one.
 */
private fun List<TranscriptTurn>.appendFragment(fragment: Transcript): List<TranscriptTurn> {
    val last = lastOrNull()
    if (last != null && last.speaker == fragment.speaker && last.startMs != null) {
        val paused = last.endMs != null && fragment.startMs - last.endMs >= UTTERANCE_PAUSE_MS
        val spaced = last.text.lastOrNull()?.isWhitespace() == true || fragment.delta.firstOrNull()?.isWhitespace() == true
        val text = last.text + (if (paused && !spaced) " " else "") + fragment.delta
        return dropLast(1) + last.copy(text = text, fragments = last.fragments + fragment)
    }
    return this + TranscriptTurn(fragment.speaker, fragment.delta, listOf(fragment))
}

fun List<TranscriptTurn>.addingTypedReply(text: String) = this + TranscriptTurn(Speaker.LEARNER, text)

val List<TranscriptTurn>.spokenMs: Double
    get() =
        filter { it.speaker == Speaker.LEARNER }
            .sumOf { turn -> if (turn.startMs != null && turn.endMs != null) turn.endMs - turn.startMs else 0.0 }

val List<TranscriptTurn>.conversationTurns: List<LanguageConversationTurn>
    get() =
        mapNotNull { turn ->
            turn.text
                .trim()
                .take(MAX_TURN_LENGTH)
                .takeIf { it.isNotEmpty() }
                ?.let { LanguageConversationTurn(turn.speaker, it) }
        }.takeLast(MAX_TURNS)
