package com.zoonk.android.feature.player.steps

/**
 * Where a lesson-map idea sits around the map's center, as main places it: [column] -1 on the start
 * side, 0 in the middle and 1 on the end side, and [row] counted from the center's row, 0. Ideas fill
 * the slots in reading order, so TalkBack reads them in their numbers' order.
 */
data class IdeaSlot(
    val column: Int,
    val row: Int,
    /** Across both columns. */
    val isWide: Boolean = false,
)

/**
 * With three or more ideas the first two sit above the center, the rest below in pairs, and a last
 * idea without a pair is centered. The strip's drawing and the end mind map both
 * place ideas this way, so an idea keeps its place from the first screen to the last.
 */
fun ideaSlots(count: Int): List<IdeaSlot> {
    val above = if (count > IDEAS_ABOVE_CENTER) IDEAS_ABOVE_CENTER else 0
    val below = count - above

    return List(count) { index ->
        val at = index - above
        when {
            index < above -> IdeaSlot(if (index == 0) -1 else 1, -1)
            at == below - 1 && below % 2 == 1 -> IdeaSlot(0, 1 + at / 2)
            else -> IdeaSlot(if (at % 2 == 0) -1 else 1, 1 + at / 2)
        }
    }
}

/** A drawn lesson's map: what comes before its cases sits above the center, in pairs, and the cases and what follows below, each across. */
internal fun slotsAroundCases(
    count: Int,
    casesAt: Int,
): List<IdeaSlot> {
    val rowsAbove = (casesAt + 1) / 2
    return List(count) { index ->
        when {
            index >= casesAt -> IdeaSlot(0, index - casesAt + 1, isWide = true)
            index == casesAt - 1 && casesAt % 2 == 1 -> IdeaSlot(0, -1, isWide = true)
            else -> IdeaSlot(if (index % 2 == 0) -1 else 1, index / 2 - rowsAbove)
        }
    }
}

/** The rows the slots span, the center's row included. */
fun slotRows(slots: List<IdeaSlot>): IntRange = minOf(0, slots.minOfOrNull { it.row } ?: 0)..maxOf(0, slots.maxOfOrNull { it.row } ?: 0)

private const val IDEAS_ABOVE_CENTER = 2
