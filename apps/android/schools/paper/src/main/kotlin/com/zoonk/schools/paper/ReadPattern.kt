package com.zoonk.schools.paper

private const val TURNS = 4

private val UNIT_SQUARE =
    MARK_CELLS.toDouble().let { listOf(Point(0.0, 0.0), Point(it, 0.0), Point(it, it), Point(0.0, it)) }

/** Each pattern turned four ways. */
internal class PatternBook(
    patterns: IntArray,
) {
    val entries: List<Turned> = patterns.flatMap { pattern -> List(TURNS) { Turned(turned(pattern, it)) } }
}

private fun turned(
    pattern: Int,
    turn: Int,
) = DoubleArray(INNER_CELLS * INNER_CELLS) {
    val column = it % INNER_CELLS
    val row = it / INNER_CELLS
    val last = INNER_CELLS - 1
    val isInk =
        when (turn) {
            1 -> isBlack(pattern, row, last - column)
            2 -> isBlack(pattern, last - column, last - row)
            3 -> isBlack(pattern, last - row, column)
            else -> isBlack(pattern, column, row)
        }
    if (isInk) -1.0 else 1.0
}

/** In rendered rooms 98 of 100 right readings stay under this, and every wrong one is over 0.16. */
private const val MAX_MISMATCH = 0.13

internal fun readPattern(
    book: PatternBook,
    corners: List<Point>,
    image: GrayImage,
): Mark? {
    val matrix = fitHomography(UNIT_SQUARE, corners) ?: return null
    val cells = readCells(image, matrix)
    val found =
        readUnder(book, image, evenLight(cells), matrix)
            ?: readUnder(book, image, lightAcross(cells, isByRow = true), matrix)
            ?: readUnder(book, image, lightAcross(cells, isByRow = false), matrix)
            ?: return null
    val turn = found.entry % TURNS
    return Mark(List(4) { corners[(it + turn) % TURNS] }, found.entry / TURNS, found.sureness)
}

private class Match(
    val entry: Int,
    val sureness: Double,
)

private fun readUnder(
    book: PatternBook,
    image: GrayImage,
    light: Light?,
    matrix: Homography,
): Match? {
    val found = match(book, light?.cells ?: return null) ?: return null
    return found.takeIf { mismatch(image, light, matrix, book.entries[it.entry]) <= MAX_MISMATCH }
}

/** Any two patterns differ in 6 cells, so a perfect reading leads the next best by 12. */
private const val FULL_LEAD = 12

/** One wrong cell leaves a lead of 8 at most. No wrong reading of a hidden card came near this. */
private const val MIN_LEAD = 10.5

private fun match(
    book: PatternBook,
    cells: DoubleArray,
): Match? {
    var best = Double.NEGATIVE_INFINITY
    var second = Double.NEGATIVE_INFINITY
    var entry = 0
    book.entries.forEachIndexed { i, pattern ->
        var score = 0.0
        for (cell in cells.indices) score += pattern.cells[cell] * cells[cell]
        if (score > best) {
            second = best
            best = score
            entry = i
        } else if (score > second) {
            second = score
        }
    }
    return if (best - second < MIN_LEAD) null else Match(entry, minOf((best - second) / FULL_LEAD, 1.0))
}
