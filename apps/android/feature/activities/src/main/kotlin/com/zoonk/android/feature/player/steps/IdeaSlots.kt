package com.zoonk.android.feature.player.steps

/** The title is at row 0, with column -1 on the start side, 0 in the middle and 1 on the end side. */
internal data class IdeaSlot(
    val column: Int,
    val row: Int,
)

/** The strip and the full map share each idea's position, clockwise from the end corner. */
internal fun ideaSlots(count: Int): List<IdeaSlot> =
    when {
        count <= 0 -> {
            emptyList()
        }

        count == 1 -> {
            listOf(IdeaSlot(0, 1))
        }

        count == 2 -> {
            listOf(IdeaSlot(-1, 1), IdeaSlot(1, 1))
        }

        else -> {
            val rows = listOf(-1) + (1 until count / 2)
            buildList {
                rows.forEach { add(IdeaSlot(1, it)) }
                if (count % 2 == 1) add(IdeaSlot(0, count / 2))
                rows.asReversed().forEach { add(IdeaSlot(-1, it)) }
            }
        }
    }

/** The rows the slots span, the center's row included. */
internal fun slotRows(slots: List<IdeaSlot>): IntRange =
    minOf(0, slots.minOfOrNull { it.row } ?: 0)..maxOf(0, slots.maxOfOrNull { it.row } ?: 0)
