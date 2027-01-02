package com.zoonk.schools.paper

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.hypot

private const val MAX_SAMPLES = 16
private const val MIN_SHARE = 0.3

/** Of 4, for sides that are straight edges from end to end. */
private const val MIN_TOTAL_SHARE = 3
private const val EDGE_SHARE = 0.4
private const val MIN_STEP = 10.0

private class Line(
    val share: Double,
    val x: Double,
    val y: Double,
    val dx: Double,
    val dy: Double,
)

/**
 * Moves a rough square onto the black frame's outer edge. Each side is the line most of its edge points agree on, so the ones a finger
 * covers don't pull it.
 */
internal fun fitSquare(
    image: GrayImage,
    square: List<Point>,
): List<Point>? {
    val contrast = contrastInside(image, square) ?: return null
    val rough = fitOnce(image, contrast, reach = 0.13, square) ?: return null
    return fitOnce(image, contrast, reach = 0.07, rough)
}

private const val OUTSIDE = 0.055
private const val INSIDE_EDGE = 0.083
private const val LOOKS_PER_SIDE = 5

/** Every pattern has 6 to 10 paper cells. A rough square can miss a few. */
private const val MIN_BRIGHT = 4
private const val MAX_BRIGHT = 14
private const val MIN_LOOKS = 13
private const val MIN_LOOK_STEP = 10

/**
 * How much brighter paper is than ink here. Null when the square isn't mostly darker just inside its edge than outside, which ends most
 * guesses.
 */
private fun contrastInside(
    image: GrayImage,
    square: List<Point>,
): Double? {
    val (topLeft, topRight, bottomRight, bottomLeft) = square

    fun brightness(
        across: Double,
        down: Double,
    ): Double {
        val topX = topLeft.x + (topRight.x - topLeft.x) * across
        val topY = topLeft.y + (topRight.y - topLeft.y) * across
        val bottomX = bottomLeft.x + (bottomRight.x - bottomLeft.x) * across
        val bottomY = bottomLeft.y + (bottomRight.y - bottomLeft.y) * across
        return image.sampleAt(topX + (bottomX - topX) * down, topY + (bottomY - topY) * down)
    }

    var looks = 0
    var ink = 0.0
    for (i in 0 until LOOKS_PER_SIDE) {
        val along = (i + 0.5) / LOOKS_PER_SIDE
        val top = brightness(along, INSIDE_EDGE)
        val bottom = brightness(along, 1 - INSIDE_EDGE)
        val left = brightness(INSIDE_EDGE, along)
        val right = brightness(1 - INSIDE_EDGE, along)
        ink += top + bottom + left + right
        if (brightness(along, -OUTSIDE) - top >= MIN_LOOK_STEP) looks++
        if (brightness(along, 1 + OUTSIDE) - bottom >= MIN_LOOK_STEP) looks++
        if (brightness(-OUTSIDE, along) - left >= MIN_LOOK_STEP) looks++
        if (brightness(1 + OUTSIDE, along) - right >= MIN_LOOK_STEP) looks++
    }
    if (looks < MIN_LOOKS) return null

    val usualInk = ink / (4 * LOOKS_PER_SIDE)
    var bright = 0
    var sum = 0.0
    for (at in 0 until INNER_CELLS * INNER_CELLS) {
        val value = brightness((at % INNER_CELLS + 1.5) / MARK_CELLS, (at / INNER_CELLS + 1.5) / MARK_CELLS)
        if (value > usualInk + MIN_LOOK_STEP) {
            bright++
            sum += value
        }
    }
    return if (bright < MIN_BRIGHT || bright > MAX_BRIGHT) null else sum / bright - usualInk
}

private fun fitOnce(
    image: GrayImage,
    contrast: Double,
    reach: Double,
    square: List<Point>,
): List<Point>? {
    val lines = square.indices.map { fitSide(image, contrast, reach, square[it], square[(it + 1) % 4]) }
    if (lines.sumOf { it.share } < MIN_TOTAL_SHARE) return null
    val corners = lines.indices.map { meet(lines[(it + 3) % 4], lines[it]) ?: return null }
    return corners.takeIf(::isSquarish)
}

private fun fitSide(
    image: GrayImage,
    contrast: Double,
    reach: Double,
    start: Point,
    end: Point,
): Line {
    val side = distance(start, end)
    val dx = (end.x - start.x) / side
    val dy = (end.y - start.y) / side
    val samples = Math.round(side / 1.5).toInt().coerceIn(8, MAX_SAMPLES)
    val range = maxOf(2.0, side * reach)
    val alongs = DoubleArray(samples)
    val offsets = DoubleArray(samples)
    var found = 0

    for (i in 0 until samples) {
        val along = side * (0.06 + 0.88 * (i + 0.5) / samples)
        // Clockwise with y down, outside is to the left of the direction of travel.
        val offset = findEdge(image, contrast, nx = dy, ny = -dx, range, start.x + dx * along, start.y + dy * along)
        if (!offset.isNaN()) {
            alongs[found] = along
            offsets[found] = offset
            found++
        }
    }

    val line = agree(alongs, offsets, found, tolerance = maxOf(0.6, side * 0.012))
    if (line == null || line.count < samples * MIN_SHARE) return Line(0.0, start.x, start.y, dx, dy)
    val slope = hypot(1.0, line.slope)
    return Line(
        share = line.count.toDouble() / samples,
        x = start.x + dy * line.base,
        y = start.y - dx * line.base,
        dx = (dx + dy * line.slope) / slope,
        dy = (dy - dx * line.slope) / slope,
    )
}

/** NaN where there's none. */
private fun findEdge(
    image: GrayImage,
    contrast: Double,
    nx: Double,
    ny: Double,
    range: Double,
    x: Double,
    y: Double,
): Double {
    val stride = maxOf(0.5, range / 12)
    val steps = ceil(range / stride).toInt()
    val gap = maxOf(1, Math.round(1 / stride).toInt())
    val values =
        DoubleArray(2 * (steps + gap) + 1) {
            val i = it - steps - gap
            image.sampleAt(x + nx * i * stride, y + ny * i * stride)
        }
    val rises = DoubleArray(2 * steps + 1) { values[it + 2 * gap] - values[it] }

    // Past the thin paper edge, a bright window can be a far steeper rise than ink to paper is.
    val steepest = minOf(rises.max(), contrast)
    val enough = maxOf(steepest * EDGE_SHARE, MIN_STEP)
    val bestAt =
        rises.indices.firstOrNull { i ->
            val step = rises[i]
            step >= enough && step >= rises.getOrElse(i - 1) { 0.0 } && step >= rises.getOrElse(i + 1) { 0.0 }
        } ?: return Double.NaN

    val best = rises[bestAt]
    val before = rises.getOrElse(bestAt - 1) { best }
    val after = rises.getOrElse(bestAt + 1) { best }
    val bend = before - 2 * best + after
    val shift = if (bend < 0) 0.5 * (before - after) / bend else 0.0
    return (bestAt - steps + shift) * stride
}

private class Agreed(
    val base: Double,
    val count: Int,
    val slope: Double,
)

private fun agree(
    alongs: DoubleArray,
    offsets: DoubleArray,
    size: Int,
    tolerance: Double,
): Agreed? {
    var best = Agreed(0.0, 0, 0.0)
    for (i in 0 until size) {
        for (j in i + 2 until size) {
            val slope = (offsets[j] - offsets[i]) / (alongs[j] - alongs[i])
            if (abs(slope) >= 0.35) continue
            val base = offsets[i] - slope * alongs[i]
            var count = 0
            for (at in 0 until size) if (abs(offsets[at] - base - slope * alongs[at]) < tolerance) count++
            if (count > best.count) best = Agreed(base, count, slope)
        }
    }
    return if (best.count < 3) null else leastSquares(alongs, offsets, size, best, tolerance)
}

private fun leastSquares(
    alongs: DoubleArray,
    offsets: DoubleArray,
    size: Int,
    best: Agreed,
    tolerance: Double,
): Agreed {
    var sumX = 0.0
    var sumY = 0.0
    var sumXx = 0.0
    var sumXy = 0.0
    for (i in 0 until size) {
        val x = alongs[i]
        val y = offsets[i]
        if (abs(y - best.base - best.slope * x) < tolerance) {
            sumX += x
            sumY += y
            sumXx += x * x
            sumXy += x * y
        }
    }
    val spread = best.count * sumXx - sumX * sumX
    if (spread < 1e-6) return best
    val slope = (best.count * sumXy - sumX * sumY) / spread
    return Agreed((sumY - slope * sumX) / best.count, best.count, slope)
}

private fun meet(
    a: Line,
    b: Line,
): Point? {
    val cross = a.dx * b.dy - a.dy * b.dx
    if (abs(cross) < 0.4) return null
    val along = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / cross
    return Point(a.x + a.dx * along, a.y + a.dy * along)
}

private fun isSquarish(corners: List<Point>): Boolean {
    val sides = corners.indices.map { distance(corners[it], corners[(it + 1) % 4]) }
    return sides.min() > 8 && sides.max() < 3 * sides.min()
}
