package com.zoonk.schools.paper

/** The mark, in shares of a card's side. */
const val CARD_MARK = 0.82

/** How much of a card's side is cut off its corner to the left of the A, so a hand can tell the sides apart. */
const val CARD_CUT = 0.1

/** What's black on a card with its A up, each box in shares of its side. */
fun cardInk(number: Int): List<Box> {
    val pattern = CARD_PATTERNS[number - 1]
    val cell = CARD_MARK / MARK_CELLS
    val edge = (1 - CARD_MARK) / 2
    val cells = 0 until MARK_CELLS
    return cells.flatMap { row ->
        cells.filter { isInk(pattern, it - 1, row - 1) }.map { Box(edge + it * cell, edge + row * cell, cell, cell) }
    }
}

private fun isInk(
    pattern: Int,
    column: Int,
    row: Int,
) = column !in 0 until INNER_CELLS || row !in 0 until INNER_CELLS || isBlack(pattern, column, row)
