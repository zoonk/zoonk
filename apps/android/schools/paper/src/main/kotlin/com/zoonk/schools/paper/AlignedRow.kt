package com.zoonk.schools.paper

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

internal class AlignedRow(
    val column: Long,
    /** Circles stand where none was printed, so the row could be its neighbor. */
    val isLost: Boolean,
    val spots: List<Spot>,
)

private class Shift(
    val clarity: Double,
    val x: Double,
    val y: Double,
)

private const val FARTHEST = 3.0
private val STARTS = doubleArrayOf(0.0, -2 * FARTHEST, 2 * FARTHEST)
private const val MAX_CHANGE = 2.0
private const val FIRST_STEP = 0.5
private const val FINE_STEP = 0.12
private const val FINE_STEPS = 5
private const val OWN_STEP = 0.35
private const val OWN_STEPS = 4
private const val ANGLES = 12

private val CIRCLE = List(ANGLES) { Point(cos(2 * PI * it / ANGLES), sin(2 * PI * it / ANGLES)) }

/** Folds move bubbles too, so each row is found by its own printed circles. */
internal fun alignRows(
    image: GrayImage,
    rows: List<BubbleRow>,
    toPicture: PageMap,
): List<AlignedRow> {
    val spots = rows.map { row -> row.bubbles.map { spotAt(toPicture, it.x, it.y) } }
    val shifts = arrayOfNulls<Shift>(rows.size)
    for (column in rows.map(::columnOf).distinct()) {
        val places = rows.indices.filter { columnOf(rows[it]) == column }
        alignColumn(image, places.map { spots[it] }).forEachIndexed { at, shift -> shifts[places[at]] = shift }
    }
    val found = shifts.map { it!! }
    val lost = findLostColumns(image, rows, found, toPicture)
    return rows.mapIndexed { i, row ->
        AlignedRow(columnOf(row), columnOf(row) in lost, alignBubbles(image, spots[i], found[i]))
    }
}

/**
 * Paper bends little from one row to the next, so each row's search starts where the row above was found. A fold can move a whole
 * column by a row, so the first row tries three places, and the column goes where the most printed circles line up.
 */
private fun alignColumn(
    image: GrayImage,
    rows: List<List<Spot>>,
): List<Shift> =
    STARTS
        .map { startDown ->
            val shifts = mutableListOf<Shift>()
            for (row in rows) {
                val around = shifts.lastOrNull() ?: Shift(0.0, 0.0, startDown)
                val steps = Math.round((if (shifts.isEmpty()) FARTHEST else MAX_CHANGE) / FIRST_STEP).toInt()
                val rough = bestShift(image, row, around, FIRST_STEP, steps)
                shifts += bestShift(image, row, rough, FINE_STEP, FINE_STEPS)
            }
            shifts
        }.reduce { best, other -> if (other.sumOf { it.clarity } > best.sumOf { it.clarity }) other else best }

/**
 * A fold can bend one row in the middle. The bubble that shows best holds the row's place, and each one beside it starts from the one
 * before.
 */
private fun alignBubbles(
    image: GrayImage,
    row: List<Spot>,
    around: Shift,
): List<Spot> {
    fun alignOne(
        spot: Spot,
        start: Shift,
    ): Shift {
        val rough = bestShift(image, listOf(spot), start, OWN_STEP, OWN_STEPS)
        return bestShift(image, listOf(spot), rough, FINE_STEP, 2)
    }

    val own = row.map { alignOne(it, around) }.toMutableList()
    var clearest = 0
    own.forEachIndexed { i, shift -> if (shift.clarity > own[clearest].clarity) clearest = i }
    for (i in clearest + 1 until row.size) own[i] = clearer(own[i], alignOne(row[i], own[i - 1]))
    for (i in clearest - 1 downTo 0) own[i] = clearer(own[i], alignOne(row[i], own[i + 1]))
    return row.mapIndexed { i, spot ->
        Spot(spot.across, spot.down, Point(spot.inX(own[i].x, own[i].y), spot.inY(own[i].x, own[i].y)))
    }
}

private fun clearer(
    one: Shift,
    other: Shift,
) = if (other.clarity > one.clarity) other else one

private fun columnOf(row: BubbleRow): Long = Math.round(row.bubbles[0].x)

/**
 * A column read one row or one choice off still looks right, except at its ends: a printed circle is left over where the page has none.
 */
private fun findLostColumns(
    image: GrayImage,
    rows: List<BubbleRow>,
    shifts: List<Shift>,
    toPicture: PageMap,
): Set<Long> {
    val printed = rows.flatMap { it.bubbles }
    return rows
        .filterIndexed { i, row ->
            val left = row.bubbles.first()
            val right = row.bubbles.last()
            val beside = listOf(Point(left.x - BUBBLE_STEP, left.y), Point(right.x + BUBBLE_STEP, right.y))
            val over = row.bubbles.flatMap { (x, y) -> listOf(Point(x, y - ROW), Point(x, y + ROW)) }
            (beside + over)
                .filter { (x, y) -> printed.none { hypot(it.x - x, it.y - y) < 2 * BUBBLE_RADIUS } }
                .any { (x, y) -> isCircle(image, shifts[i], spotAt(toPicture, x, y)) }
        }.map(::columnOf)
        .toSet()
}

private const val CIRCLE_REACH = 0.8
private const val MIN_CIRCLE_SIDES = 11
private const val MIN_CIRCLE_STEP = 12

private fun isCircle(
    image: GrayImage,
    shift: Shift,
    spot: Spot,
): Boolean {
    for (i in -2..2) {
        for (j in -2..2) {
            val x = shift.x + j / 2.0 * CIRCLE_REACH
            val y = shift.y + i / 2.0 * CIRCLE_REACH
            if (CIRCLE.count { stepAt(image, spot, it, x, y) > MIN_CIRCLE_STEP } >= MIN_CIRCLE_SIDES) return true
        }
    }
    return false
}

private fun bestShift(
    image: GrayImage,
    row: List<Spot>,
    around: Shift,
    step: Double,
    steps: Int,
): Shift {
    var best = Shift(Double.NEGATIVE_INFINITY, around.x, around.y)
    for (i in -steps..steps) {
        for (j in -steps..steps) {
            val x = around.x + j * step
            val y = around.y + i * step
            var clarity = 0.0
            for (spot in row) for (side in CIRCLE) clarity += stepAt(image, spot, side, x, y)
            if (clarity > best.clarity) best = Shift(clarity, x, y)
        }
    }
    return best
}

private const val JUST_OUTSIDE = BUBBLE_RADIUS + 0.7

private fun stepAt(
    image: GrayImage,
    spot: Spot,
    side: Point,
    x: Double,
    y: Double,
): Double {
    val onX = x + side.x * BUBBLE_RADIUS
    val onY = y + side.y * BUBBLE_RADIUS
    val offX = x + side.x * JUST_OUTSIDE
    val offY = y + side.y * JUST_OUTSIDE
    return image.sampleAt(spot.inX(offX, offY), spot.inY(offX, offY)) - image.sampleAt(spot.inX(onX, onY), spot.inY(onX, onY))
}
