package com.zoonk.schools.paper

import kotlin.math.abs
import kotlin.math.hypot

private class Move(
    val x: Double,
    val y: Double,
)

/** Under half a cell, so a part never lands on its neighbor. */
private const val PART_REACH = 0.75
private const val PART_STEP = 0.25
private const val STEP = 0.5
private const val FARTHEST = 2.0

/** A curled page moves the code. One cell off looks just as crisp, and only its checks can tell. */
private val TRIES = movesWithin(FARTHEST, STEP).sortedBy { hypot(it.x, it.y) }
private val NEAR = movesWithin(PART_REACH, PART_STEP)
private val CELLS = List(CODE_COLUMNS * CODE_ROWS) { it }

/** A fold can run through the code, so each quarter of it is lined up again on its own. */
private val PARTS = List(4) { part -> CELLS.filter { partOf(it) == part } }

private class CodeLook(
    val image: GrayImage,
    val box: Box,
    val toPicture: PageMap,
) {
    fun cellAt(
        at: Int,
        move: Move,
        spots: DoubleArray,
    ): Double {
        var sum = 0.0
        for (across in spots) {
            for (down in spots) {
                val (x, y) =
                    toPicture.at(
                        box.x + move.x + (at % CODE_COLUMNS + across) * (box.width / CODE_COLUMNS),
                        box.y + move.y + (at / CODE_COLUMNS + down) * (box.height / CODE_ROWS),
                    )
                sum += image.sampleAt(x, y)
            }
        }
        return sum / (spots.size * spots.size)
    }
}

internal fun readCode(
    image: GrayImage,
    box: Box,
    toPicture: PageMap,
): SheetCode? {
    val look = CodeLook(image, box, toPicture)
    return TRIES.firstNotNullOfOrNull { move ->
        val parts = PARTS.map { bestNear(look, it, move) }
        decodeSheetCode(findInk(CELLS.map { look.cellAt(it, parts[partOf(it)], FULL_LOOK) }))
    }
}

private fun partOf(at: Int): Int {
    val isRight = at % CODE_COLUMNS >= CODE_COLUMNS / 2
    val isLow = at / CODE_COLUMNS >= CODE_ROWS / 2
    return (if (isRight) 1 else 0) + if (isLow) 2 else 0
}

private fun movesWithin(
    reach: Double,
    step: Double,
): List<Move> {
    val steps = Math.round(reach / step).toInt()
    val width = 2 * steps + 1
    return List(width * width) { Move((it % width - steps) * step, (it / width - steps) * step) }
}

private fun bestNear(
    look: CodeLook,
    cells: List<Int>,
    move: Move,
): Move = NEAR.map { Move(move.x + it.x, move.y + it.y) }.maxBy { spreadOf(look, cells, it) }

private val QUICK_LOOK = doubleArrayOf(0.2, 0.8)
private val FULL_LOOK = doubleArrayOf(0.3, 0.5, 0.7)

private fun spreadOf(
    look: CodeLook,
    cells: List<Int>,
    move: Move,
): Double {
    val values = cells.map { look.cellAt(it, move, QUICK_LOOK) }
    val mean = values.sum() / values.size
    return values.sumOf { (it - mean) * (it - mean) }
}

private const val REACH = 3

private fun findInk(cells: List<Double>) =
    BooleanArray(cells.size) { at ->
        val near =
            cells.filterIndexed { other, _ ->
                abs(other % CODE_COLUMNS - at % CODE_COLUMNS) <= REACH && abs(other / CODE_COLUMNS - at / CODE_COLUMNS) <= REACH
            }
        cells[at] < (near.min() + near.max()) / 2
    }
