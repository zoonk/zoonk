package com.zoonk.schools.paper

/** A mark is a black square frame, one cell thick, around 4 by 4 cells that say its number. */
internal const val INNER_CELLS = 4
internal const val MARK_CELLS = 6

/**
 * 60 patterns of 16 cells, the first cell the highest bit, read left to right and top to bottom. Schools keep printed cards for years,
 * so they never change.
 * copied-on-purpose: Kotlin can't read the TypeScript a card is printed from, and what's printed in schools never changes.
 */
internal val CARD_PATTERNS =
    intArrayOf(
        489,
        603,
        924,
        1127,
        1490,
        1713,
        1834,
        2292,
        2355,
        2735,
        2886,
        3102,
        3461,
        3965,
        4157,
        4518,
        4805,
        5259,
        5452,
        5886,
        6250,
        6623,
        6802,
        6921,
        7249,
        7716,
        8163,
        9091,
        9663,
        10_393,
        10_540,
        11_258,
        11_595,
        11_991,
        12_531,
        12_570,
        13_167,
        14_297,
        15_285,
        15_597,
        15_931,
        16_270,
        16_655,
        17_399,
        20_379,
        21_883,
        22_445,
        23_289,
        23_358,
        23_735,
        24_143,
        25_401,
        26_462,
        28_745,
        29_343,
        31_147,
        32_029,
        37_819,
        40_239,
        40_605,
    )

/** A sheet's corners: top left, top right, bottom right, bottom left. 4 cells from any card. */
internal val CORNER_PATTERNS = intArrayOf(6345, 6997, 17_043, 23_969)

internal fun isBlack(
    pattern: Int,
    column: Int,
    row: Int,
) = (pattern shr (INNER_CELLS * INNER_CELLS - 1 - (row * INNER_CELLS + column))) and 1 == 1

/** The mark with the paper around it, in cells. */
internal const val SPAN = MARK_CELLS + 2
internal val PLACES = IntArray(SPAN * SPAN) { it }
internal val PAPER = PLACES.filter(::isPaper).toIntArray()
internal val FRAME = PLACES.filter(::isFrame).toIntArray()
internal val INSIDE = PLACES.filter { !isPaper(it) && !isFrame(it) }.toIntArray()

/** The mark's 6 cells along its top, right, bottom and left edge, and the paper beside each. */
internal class Side(
    val frame: IntArray,
    val paper: IntArray,
)

internal val SIDES = List(4) { Side(frame = alongSide(it, 1), paper = alongSide(it, 0)) }

private fun depth(at: Int): Int {
    val column = at % SPAN
    val row = at / SPAN
    return minOf(minOf(column, row), minOf(SPAN - 1 - column, SPAN - 1 - row))
}

private fun alongSide(
    side: Int,
    ring: Int,
) = IntArray(MARK_CELLS) { i ->
    val along = i + 1
    val across = if (side == 0 || side == 3) ring else SPAN - 1 - ring
    if (side % 2 == 0) across * SPAN + along else along * SPAN + across
}

internal fun isPaper(at: Int) = depth(at) == 0

internal fun isFrame(at: Int) = depth(at) == 1

private const val SLOPE_DOUBT = 15.0
private const val MIDDLE = (SPAN - 1) / 2.0

/** Light falls unevenly over a card, so ink and paper each get a slope of their own. */
internal class Plane(
    private val base: Double,
    private val perColumn: Double,
    private val perRow: Double,
) {
    /** [column] and [row] count from the middle of the first cell of paper. */
    fun at(
        column: Double,
        row: Double,
    ) = base + perColumn * (column - MIDDLE) + perRow * (row - MIDDLE)
}

internal fun fitPlane(
    places: List<Int>,
    values: DoubleArray,
): Plane {
    val base = places.sumOf { values[it] } / places.size
    var columnTop = 0.0
    var columnBottom = SLOPE_DOUBT
    var rowTop = 0.0
    var rowBottom = SLOPE_DOUBT
    for (at in places) {
        val x = at % SPAN - MIDDLE
        val y = at / SPAN - MIDDLE
        columnTop += x * (values[at] - base)
        columnBottom += x * x
        rowTop += y * (values[at] - base)
        rowBottom += y * y
    }
    return Plane(base, columnTop / columnBottom, rowTop / rowBottom)
}
