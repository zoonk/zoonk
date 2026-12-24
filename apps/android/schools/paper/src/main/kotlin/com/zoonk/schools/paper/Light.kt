package com.zoonk.schools.paper

private const val MIN_CONTRAST = 20

/** Of the 6 cells along a side: a thumb can cover one of the frame, and two thumbs the paper. */
private const val MIN_FRAME = 5
private const val MIN_PAPER = 4
private const val MIN_BRIGHT_CELLS = 5

/** How much light falls where on a mark. [cells] are its 16 inner ones from -1, ink, to 1, paper. */
internal class Light(
    seen: DoubleArray,
    private val level: (brightness: Double, column: Double, row: Double) -> Double,
) {
    val cells: DoubleArray =
        sharpen(DoubleArray(seen.size) { level(seen[it], (it % SPAN).toDouble(), (it / SPAN).toDouble()) })

    /** The same for any brightness, [column] and [row] cells from the middle of the first paper. */
    fun levelAt(
        brightness: Double,
        column: Double,
        row: Double,
    ) = level(brightness, column, row)
}

internal fun readCells(
    image: GrayImage,
    matrix: Homography,
) = DoubleArray(SPAN * SPAN) { cellBrightness(image, matrix, column = it % SPAN, row = it / SPAN) }

/** Light that's even or fades across the mark. Null when there's no frame around it. */
internal fun evenLight(seen: DoubleArray): Light? {
    val ink = median(FRAME.map { seen[it] })
    val light = brightInside(seen)
    if (light - ink < MIN_CONTRAST) return null
    val limit = ink + (light - ink) / 2

    // Glare can wipe out a whole row, and the frame then seems to start one cell late. The row it would start from shows as ink where
    // that side's paper should be.
    val isWhole =
        SIDES.all { side ->
            side.frame.count { seen[it] < limit } >= MIN_FRAME && side.paper.count { seen[it] > limit } >= MIN_PAPER
        }
    if (!isWhole) return null

    val inkPlane = fitPlane(FRAME.filter { seen[it] < limit }, seen)
    val above = DoubleArray(seen.size) { seen[it] - inkPlane.at((it % SPAN).toDouble(), (it / SPAN).toDouble()) }
    val white = brightInside(above)
    val bright = (INSIDE + PAPER).filter { above[it] > white * 0.65 && above[it] < white * 1.35 }
    if (bright.size < MIN_BRIGHT_CELLS) return null

    val paperPlane = fitPlane(bright, above)
    return Light(seen) { brightness, column, row ->
        2 * (brightness - inkPlane.at(column, row)) / maxOf(paperPlane.at(column, row), 10.0) - 1
    }
}

private const val MIN_STEP_SHARE = 0.5
private const val MAX_FRAME_FAULTS = 1
private const val MAX_PAPER_FAULTS = 2

private class EdgeCell(
    val ink: Double,
    val paper: Double,
    val isPaperFine: Boolean,
)

/**
 * A sunbeam or a projector can end in the middle of a card, so one limit can't tell ink from paper. Paper on both ends of a row, or of
 * a column, then says how much light falls between them.
 */
internal fun lightAcross(
    seen: DoubleArray,
    isByRow: Boolean,
): Light? {
    val sides =
        SIDES.map { side ->
            List(MARK_CELLS) { i ->
                val bright = seen[side.paper[i]]
                val next = maxOf(side.paper.getOrNull(i - 1)?.let { seen[it] } ?: 0.0, side.paper.getOrNull(i + 1)?.let { seen[it] } ?: 0.0)
                EdgeCell(seen[side.frame[i]], bright, bright > next * 0.75)
            }
        }
    val all = sides.flatten()
    val inkShare = median(all.map { it.ink / maxOf(it.paper, 1.0) })
    val isWhole =
        sides.all { side ->
            val faults = side.filterNot { 1 - it.ink / maxOf(it.paper, 1.0) > (1 - inkShare) * MIN_STEP_SHARE }
            val ofFrame = faults.count { it.isPaperFine }
            ofFrame <= MAX_FRAME_FAULTS && faults.size - ofFrame <= MAX_PAPER_FAULTS
        }
    if (!isWhole || median(all.map { it.paper - it.ink }) < MIN_CONTRAST) return null

    val (top, right, bottom, left) = sides.map { side -> DoubleArray(MARK_CELLS) { side[it].paper } }
    val first = if (isByRow) left else top
    val last = if (isByRow) right else bottom
    return Light(seen) { brightness, column, row ->
        val across = if (isByRow) column else row
        val along = if (isByRow) row else column
        val place = (Math.round(along).toInt() - 1).coerceIn(0, MARK_CELLS - 1)
        val share = across / (SPAN - 1)
        val paper = maxOf(first[place] * (1 - share) + last[place] * share, 1.0)
        2 * (brightness / paper - inkShare) / (1 - inkShare) - 1
    }
}

/** Every pattern has at least 6 paper cells, so the middle of the 6 brightest is paper. */
private fun brightInside(levels: DoubleArray): Double {
    val inside = INSIDE.map { levels[it] }.sortedDescending()
    return (inside[2] + inside[3]) / 2
}

private const val SPREAD = 0.2

/** The paper around a mark can be thinner than a cell, so it's read close to the frame. */
private const val PAPER_AWAY = 0.35

private fun cellBrightness(
    image: GrayImage,
    matrix: Homography,
    column: Int,
    row: Int,
): Double {
    val x = paperCenter(column)
    val y = paperCenter(row)
    var sum = 0.0
    for (i in -1..1) {
        for (j in -1..1) {
            val atX = x + j * SPREAD
            val atY = y + i * SPREAD
            sum += image.sampleAt(matrix.mapX(atX, atY), matrix.mapY(atX, atY))
        }
    }
    return sum / 9
}

private fun paperCenter(index: Int) =
    when (index) {
        0 -> -PAPER_AWAY
        SPAN - 1 -> MARK_CELLS + PAPER_AWAY
        else -> index - 0.5
    }

internal fun median(values: List<Double>) = values.sorted()[values.size shr 1]

private const val SHARPEN = 0.25

/** Blur mixes a small cell with the four beside it. This takes part of that back out. */
private fun sharpen(levels: DoubleArray) =
    DoubleArray(INNER_CELLS * INNER_CELLS) {
        val at = (it / INNER_CELLS + 2) * SPAN + it % INNER_CELLS + 2
        val value = levels[at]
        val around = levels[at - 1] + levels[at + 1] + levels[at - SPAN] + levels[at + SPAN]
        (value + SHARPEN * (value - around / 4)).coerceIn(-1.0, 1.0)
    }
