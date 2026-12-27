package com.zoonk.android.feature.player.drawing

import androidx.compose.runtime.Immutable

/** The board of the lesson's endings after [taps], each the id of the group tapped: one item at a time, until each is on its own. */
@Immutable
data class EndingsPlay(
    /** Each item's own group, in the order they're asked. */
    private val homes: List<Pair<String, String>>,
    val taps: List<String>,
) {
    /** How many are on their own ending. */
    val landed: Int

    /** The groups tapped for the item asked now that aren't its own, in order. */
    val missed: List<String>

    /** What the lesson counts: where each item was tapped first. */
    val firstTaps: Map<String, String>

    init {
        var item = 0
        val wrong = mutableListOf<String>()
        val first = LinkedHashMap<String, String>()
        taps.forEach { group ->
            val (id, home) = homes.getOrNull(item) ?: return@forEach
            first.putIfAbsent(id, group)
            if (group == home) {
                item += 1
                wrong.clear()
            } else {
                wrong += group
            }
        }
        landed = item
        missed = wrong
        firstTaps = first
    }

    val isDone get() = landed == homes.size

    fun landedOn(group: String): List<Int> = (0 until landed).filter { homes[it].second == group }

    /** Null where a tap says nothing: the board is done, or this one was tried for this item. */
    fun tap(group: String): EndingsPlay? = if (isDone || group in missed) null else copy(taps = taps + group)

    companion object {
        /** A board that's done, whatever was tapped on the way there. */
        fun done(homes: List<Pair<String, String>>) = EndingsPlay(homes, homes.map { it.second })
    }
}
