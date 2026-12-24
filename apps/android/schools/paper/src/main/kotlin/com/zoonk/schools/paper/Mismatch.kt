package com.zoonk.schools.paper

import kotlin.math.abs
import kotlin.math.exp

private const val LOOKS_PER_CELL = 3
private const val LOOKS = MARK_CELLS * LOOKS_PER_CELL
private const val EDGE = 1.0 / LOOKS_PER_CELL

/** Not at the very edge, where a bright window behind the card glows over it. */
private val LOOK_PLACES =
    List(LOOKS * LOOKS) { Point((it % LOOKS + 0.5) / LOOKS_PER_CELL, (it / LOOKS + 0.5) / LOOKS_PER_CELL) }
        .filter { (x, y) -> minOf(x, y) > EDGE && maxOf(x, y) < MARK_CELLS - EDGE }

private val BLURS = doubleArrayOf(0.12, 0.25, 0.4)

/** One pattern turned one way, as +1 for paper and -1 for ink, and what it looks like in a more and more blurred picture. */
internal class Turned(
    val cells: DoubleArray,
) {
    val looks: List<DoubleArray> by lazy { BLURS.map { drawBlurred(cells, it) } }
}

/**
 * How far the picture is from what this pattern would look like here, from 0. A card half behind another can show a whole frame that's
 * too short, and read as another card: its cells then end where the pattern's don't.
 */
internal fun mismatch(
    image: GrayImage,
    light: Light,
    matrix: Homography,
    pattern: Turned,
): Double {
    val seen =
        DoubleArray(LOOK_PLACES.size) {
            val (x, y) = LOOK_PLACES[it]
            light.levelAt(image.sampleAt(matrix.mapX(x, y), matrix.mapY(x, y)), x + 0.5, y + 0.5).coerceIn(-1.0, 1.0)
        }
    return pattern.looks.minOf { expected ->
        var sum = 0.0
        for (i in seen.indices) sum += abs(seen[i] - expected[i])
        sum / 2 / seen.size
    }
}

private fun drawBlurred(
    pattern: DoubleArray,
    blur: Double,
): DoubleArray {
    fun reach(x: Double) =
        DoubleArray(SPAN) {
            val from = if (it == 0) -10 else it - 1
            val to = if (it == SPAN - 1) 20 else it
            edge((to - x) / blur) - edge((from - x) / blur)
        }

    val levels =
        DoubleArray(PLACES.size) {
            when {
                isPaper(it) -> 1.0
                isFrame(it) -> -1.0
                else -> pattern[(it / SPAN - 2) * INNER_CELLS + it % SPAN - 2]
            }
        }
    return DoubleArray(LOOK_PLACES.size) { look ->
        val across = reach(LOOK_PLACES[look].x)
        val down = reach(LOOK_PLACES[look].y)
        var sum = 0.0
        for (place in levels.indices) sum += levels[place] * across[place % SPAN] * down[place / SPAN]
        sum
    }
}

/** How much of a blurred edge has passed by here: a close stand-in for the Gaussian integral. */
private fun edge(at: Double) = 1 / (1 + exp(-1.7 * at))
