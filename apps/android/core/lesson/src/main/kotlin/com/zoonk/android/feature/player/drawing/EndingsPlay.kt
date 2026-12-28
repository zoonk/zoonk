package com.zoonk.android.feature.player.drawing

import androidx.compose.runtime.Immutable
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** Main's `BoardProgress`: how far a board of endings is, as the lesson keeps it with the learner's place on every platform. */
@Immutable
@Serializable
data class BoardProgress(
    /** What the lesson counts: the group tapped first for each item. */
    val firstTaps: Map<String, String>,
    /** How many items are on their own ending. */
    val landed: Int,
    /** The groups tapped for the item asked now, none of them its own, in order. */
    val tried: List<String>,
) {
    companion object {
        /** The work's name in the learner's place. */
        const val KEY = "board"

        val NothingTapped = BoardProgress(emptyMap(), landed = 0, tried = emptyList())

        fun read(kept: String?): BoardProgress =
            kept?.let { runCatching { Json.decodeFromString<BoardProgress>(it) }.getOrNull() } ?: NothingTapped
    }

    /** Left right after the last tap, before its answer was kept: only that tap is asked again. */
    fun reopened(asks: Int): BoardProgress = if (landed < asks) this else copy(landed = asks - 1, tried = emptyList())
}

/** The board of the lesson's endings: one item at a time, until each is on its own. */
@Immutable
data class EndingsPlay(
    /** Each item's own group, in the order they're asked. */
    private val homes: List<Pair<String, String>>,
    val made: BoardProgress,
) {
    val landed get() = made.landed.coerceIn(0, homes.size)
    val missed get() = made.tried
    val isDone get() = landed == homes.size

    fun landedOn(group: String): List<Int> = (0 until landed).filter { homes[it].second == group }

    /** Null where a tap says nothing: the board is done, or this one was tried for this item. */
    fun tap(group: String): EndingsPlay? {
        val (id, home) = homes.getOrNull(landed) ?: return null
        if (group in missed) return null
        val firstTaps = if (id in made.firstTaps) made.firstTaps else made.firstTaps + (id to group)
        return copy(
            made =
                if (group == home) {
                    BoardProgress(firstTaps, landed + 1, emptyList())
                } else {
                    BoardProgress(firstTaps, landed, missed + group)
                },
        )
    }

    companion object {
        /** A board that's done, whatever was tapped on the way there. */
        fun done(homes: List<Pair<String, String>>) = EndingsPlay(homes, BoardProgress(homes.toMap(), homes.size, emptyList()))
    }
}
